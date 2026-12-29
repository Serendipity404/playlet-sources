// Playlet source module test harness.
// Usage:
//   node tests/harness.mjs <module-dir> [fixture.json] [--live [--metadata-only] [--use-env-proxy]]
// Loads sdk/playlet-sdk.js + module main.js in a vm context with Playlet's
// synchronous host bridge. Without --live every request must match a fixture
// rule. --live follows a current listing entry through detail and resolve.
// --metadata-only stops before resolve. --use-env-proxy lets live curls use
// HTTP(S)_PROXY instead of bypassing local proxies.
import { readFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import nodeCrypto from 'node:crypto';
import { types as utilTypes } from 'node:util';

const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const live = args.includes('--live');
const metadataOnly = args.includes('--metadata-only');
const useEnvProxy = args.includes('--use-env-proxy');
const positional = args.filter(a => a !== '--live' && a !== '--metadata-only' && a !== '--use-env-proxy');
const moduleDir = resolve(positional[0]);
const fixturePath = positional[1] ? resolve(positional[1]) : join(root, 'tests', 'fixtures', moduleDir.split('/').slice(-1)[0] + '.json');

const manifest = JSON.parse(readFileSync(join(moduleDir, 'manifest.json'), 'utf8'));
const sdk = readFileSync(join(root, 'sdk', 'playlet-sdk.js'), 'utf8');
const script = readFileSync(join(moduleDir, 'main.js'), 'utf8');

function hostAllowed(host) {
  host = String(host || '').toLowerCase().replace(/\.$/, '');
  return (manifest.hosts || []).some(pattern => {
    pattern = pattern.toLowerCase();
    if (pattern.startsWith('*.')) return host === pattern.slice(2) || host.endsWith('.' + pattern.slice(2));
    return host === pattern;
  });
}

const cookieJar = new Map();
const cache = new Map();
let fixtures = [];
if (existsSync(fixturePath)) {
  const f = JSON.parse(readFileSync(fixturePath, 'utf8'));
  fixtures = f.requests || f;
  if (f.cookies && typeof f.cookies === 'object') {
    for (const [k, v] of Object.entries(f.cookies)) cookieJar.set(k, v);
  }
}

function fixtureRequest(req) {
  const method = (req.method || 'GET').toUpperCase();
  const url = String(req.url || '');
  for (const rule of fixtures) {
    const methodOk = !rule.method || rule.method.toUpperCase() === method;
    let match = false;
    if (rule.url) match = rule.url === url;
    else if (rule.match) match = new RegExp(rule.match, rule.flags || '').test(url);
    if (methodOk && match) {
      if (rule.error) return { code: rule.code || 'network_error', error: rule.error };
      return { status: rule.status || 200, headers: rule.headers || {}, body: typeof rule.body === 'string' ? rule.body : JSON.stringify(rule.body ?? ''), url };
    }
  }
  return null;
}

function curlRequest(req) {
  const method = (req.method || 'GET').toUpperCase();
  const cmd = ['-sS', ...(useEnvProxy ? [] : ['--noproxy', '*']), '--max-time', '20', '-X', method, '-w', '\n__PLAYLET_STATUS__%{http_code}'];
  for (const [k, v] of Object.entries(req.headers || {})) cmd.push('-H', `${k}: ${v}`);
  let input = null;
  if (req.body !== undefined && req.body !== null) {
    let body = req.body;
    if (body instanceof Uint8Array || ArrayBuffer.isView(body)) body = Buffer.from(body.buffer, body.byteOffset, body.byteLength);
    else if (utilTypes.isArrayBuffer(body) || utilTypes.isAnyArrayBuffer(body)) body = Buffer.from(new Uint8Array(body));
    else if (Array.isArray(body)) body = Buffer.from(body);
    else if (typeof body !== 'string' && !Buffer.isBuffer(body)) body = JSON.stringify(body);
    input = Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');
    cmd.push('--data-binary', '@-');
  }
  cmd.push(req.url);
  const p = spawnSync('curl', cmd, { maxBuffer: 16 * 1024 * 1024, input });
  if (p.error) return { code: 'network_error', error: p.error.message };
  const stdout = p.stdout || Buffer.alloc(0);
  const marker = Buffer.from('\n__PLAYLET_STATUS__');
  const idx = stdout.lastIndexOf(marker);
  if (idx < 0) return { code: 'network_error', error: 'curl failed' };
  const status = parseInt(stdout.subarray(idx + marker.length).toString('utf8'), 10) || 0;
  const raw = stdout.subarray(0, idx);
  const body = String(req.responseType || '').toLowerCase() === 'base64' ? raw.toString('base64') : raw.toString('utf8');
  return { status, headers: {}, body, url: req.url };
}

function hostRequest(req) {
  const url = String(req.url || '');
  let u;
  try { u = new URL(url); } catch { return { code: 'invalid_request', error: '无效的请求地址' }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { code: 'invalid_request', error: '无效的请求地址' };
  if (!hostAllowed(u.hostname)) return { code: 'forbidden_host', error: '请求主机不在站源白名单内' };
  if (live) return curlRequest(req);
  const r = fixtureRequest(req);
  if (!r) return { code: 'network_error', error: 'fixture missing for ' + (req.method || 'GET') + ' ' + url };
  return r;
}

function bytesArg(ctx, i) {
  const a = ctx.__args[i];
  if (a == null) return Buffer.alloc(0);
  if (Buffer.isBuffer(a)) return a;
  if (Array.isArray(a)) return Buffer.from(a);
  return Buffer.from(String(a), 'utf8');
}

function makeCrypto() {
  const hexBuf = s => Buffer.from(String(s || ''), 'hex');
  const digestHex = (alg, hex) => nodeCrypto.createHash(alg).update(hexBuf(hex)).digest('hex');
  const out = {
    md5: s => nodeCrypto.createHash('md5').update(String(s)).digest('hex'),
    sha1: s => nodeCrypto.createHash('sha1').update(String(s)).digest('hex'),
    sha256: s => nodeCrypto.createHash('sha256').update(String(s)).digest('hex'),
    md5Hex: hex => digestHex('md5', hex),
    sha256Hex: hex => digestHex('sha256', hex),
    sha512Hex: hex => digestHex('sha512', hex),
    sm3Hex: hex => digestHex('sm3', hex),
    hexToUtf8: hex => hexBuf(hex).toString('utf8'),
    utf8ToHex: text => Buffer.from(String(text || ''), 'utf8').toString('hex'),
    base64ToHex: b64 => Buffer.from(String(b64 || ''), 'base64').toString('hex'),
    hexToBase64: hex => hexBuf(hex).toString('base64'),
    aesCbcEncryptRawHex: (key, iv, data) => {
      const k = hexBuf(key), v = hexBuf(iv), d = hexBuf(data);
      if (k.length !== 16 || v.length !== 16 || !d.length || d.length % 16 !== 0) return '';
      const c = nodeCrypto.createCipheriv('aes-128-cbc', k, v);
      c.setAutoPadding(false);
      return Buffer.concat([c.update(d), c.final()]).toString('hex');
    },
    aesCbcDecryptRawHex: (key, iv, data) => {
      const k = hexBuf(key), v = hexBuf(iv), d = hexBuf(data);
      if (k.length !== 16 || v.length !== 16 || !d.length || d.length % 16 !== 0) return '';
      const c = nodeCrypto.createDecipheriv('aes-128-cbc', k, v);
      c.setAutoPadding(false);
      return Buffer.concat([c.update(d), c.final()]).toString('hex');
    },
    hmac: (alg, key, msg) => nodeCrypto.createHmac(String(alg || 'sha256').toLowerCase(), bytesArg(makeCrypto, 1)).update(bytesArg(makeCrypto, 2)).digest('hex'),
    base64Encode: v => (Buffer.isBuffer(v) ? v : Buffer.from(String(v), 'utf8')).toString('base64'),
    base64Decode: s => Buffer.from(String(s), 'base64').toString('utf8'),
    base64UrlEncode: v => (Buffer.isBuffer(v) ? v : Buffer.from(String(v), 'utf8')).toString('base64url'),
    base64UrlDecode: s => Buffer.from(String(s), 'base64url').toString('utf8'),
    aesEncrypt: () => { throw new Error('aesEncrypt not available in node harness'); },
    aesDecrypt: () => { throw new Error('aesDecrypt not available in node harness'); },
    rsaEncrypt: () => { throw new Error('rsaEncrypt not available in node harness'); },
    randomHex: n => nodeCrypto.randomBytes(n || 16).toString('hex'),
    uuid: () => nodeCrypto.randomUUID(),
  };
  return out;
}

const sandbox = {
  console: { log() {}, warn() {}, error() {} },
  TextEncoder, TextDecoder, Buffer,
  URL: undefined, // goja has no URL; keep modules pure ES5 helpers
  http: { request: req => hostRequest(req || {}) },
  crypto: null,
  cookie: {
    get: h => cookieJar.get(String(h || '').toLowerCase()) ?? '',
    set: (h, v) => { cookieJar.set(String(h || '').toLowerCase(), String(v)); },
    clear: h => { cookieJar.delete(String(h || '').toLowerCase()); },
  },
  cache: {
    get: k => { const e = cache.get(String(k)); if (!e) return null; if (e.expires && Date.now() > e.expires) { cache.delete(String(k)); return null; } return e.value; },
    set: (k, v, ttl) => { cache.set(String(k), { value: String(v), expires: ttl > 0 ? Date.now() + ttl * 1000 : 0 }); },
    delete: k => { cache.delete(String(k)); },
  },
  text: { decode: s => String(s), encodeUTF8: s => String(s) },
  host: {
    allowHost: h => {
      if (!(manifest.capabilities || []).includes('dynamicHosts')) return '站源未声明 dynamicHosts 能力';
      return null;
    },
    now: () => Date.now(),
    log() {},
  },
};
sandbox.crypto = makeCrypto();
const context = vm.createContext(sandbox);
vm.runInContext(sdk + '\n' + script, context, { filename: moduleDir + '/main.js' });
const call = (action, params = {}) => {
  const raw = vm.runInContext('__playlet_invoke', context)(action, JSON.stringify(params));
  return JSON.parse(raw);
};
const definition = vm.runInContext('__playlet_definition', context);
const exported = ['categories', 'list', 'rankings', 'search', 'detail', 'resolve', 'danmaku', 'account', 'login', 'logout']
  .filter(name => definition && typeof definition[name] === 'function');

let failures = 0;
function check(name, fn) {
  try { fn(); console.log('  ✓', name); }
  catch (e) { failures++; console.log('  ✗', name, '-', e.message); }
}

console.log(`module ${manifest.id} v${manifest.version} (${exported.join(', ')})${live ? ' [live]' : ''}`);
const fixture = existsSync(fixturePath) ? JSON.parse(readFileSync(fixturePath, 'utf8')) : null;
if (!live) {
  for (const action of ['categories', 'list', 'search', 'detail', 'resolve', ...(fixture?.tests || []).map(t => t.action)]) {
    if (!exported.includes(action) && action !== 'categories' && action !== 'list' && action !== 'search' && action !== 'detail' && action !== 'resolve') continue;
    if (fixture?.tests?.some(t => t.action === action)) continue;
  }
  for (const t of fixture?.tests || []) {
    check(t.name || `${t.action}`, () => {
      if (!exported.includes(t.action)) throw new Error(`missing callback ${t.action}`);
      const res = call(t.action, t.params || {});
      if (t.expectError) {
        if (res.ok) throw new Error('expected error, got ok');
        if (t.expectCode && res.code !== t.expectCode) throw new Error(`expected error code ${t.expectCode}, got ${res.code}`);
        return;
      }
      if (!res.ok) throw new Error(`error ${res.code}: ${res.error}`);
      if (t.assert) {
        const fn = new Function('data', `"use strict"; ${t.assert}`);
        fn(res.data);
      }
    });
  }
  if (!(fixture?.tests || []).length) {
    check('categories callback', () => {
      const res = call('categories', {});
      if (!res.ok) throw new Error(res.error);
      const data = res.data;
      const items = Array.isArray(data) ? data : (data?.items || data?.categories || []);
      if (!items.length) throw new Error('no categories');
    });
  }
} else {
  // Summarize stages without logging titles, media URLs, credentials or request headers.
  function audit(action, params, summarize) {
    if (!exported.includes(action)) return;
    const res = call(action, params);
    if (res.ok) {
      console.log('  ✓', action, summarize(res.data));
      return res.data;
    }
    failures++;
    const status = /\bHTTP ([1-5]\d\d)\b/.exec(res.error || '');
    console.log('  ✗', action, res.code || 'unknown', status ? `HTTP ${status[1]}` : '');
  }
  const itemsOf = data => Array.isArray(data) ? data : data?.items || data?.categories || [];
  const count = data => `items=${itemsOf(data).length}`;
  if (exported.includes('rankings')) {
    const boards = audit('rankings', {}, data => `boards=${data.boards?.length ?? 0}`)?.boards ?? [];
    for (const [index, board] of boards.entries()) {
      const ranks = data => `board=${board.id} items=${itemsOf(data).length} firstRank=${data.items?.[0]?.rank ?? 0}`;
      const first = audit('rankings', { board: board.id, page: 1 }, ranks);
      if (index === 0 && first?.hasMore) audit('rankings', { board: board.id, page: 2 }, ranks);
    }
  }
  const categories = itemsOf(audit('categories', {}, count));
  const category = categories[0]?.id ?? '';
  const catalog = audit('list', { page: 1, category: String(category) }, count);
  const sample = itemsOf(catalog).find(row => row.dramaId || row.id);
  if (sample) {
    if (sample.title) {
      const query = Array.from(String(sample.title)).slice(0, 8).join('');
      audit('search', { query, page: 1 }, count);
    }
    const detail = audit('detail', { id: String(sample.dramaId || sample.id) }, data => `episodes=${data.chapters?.length ?? 0}`);
    if (!metadataOnly && detail?.chapters?.length) {
      audit('resolve', { drama: detail.drama, chapter: detail.chapters[0] }, data => {
        const routes = data.routes?.length ? data.routes : (data.url ? [data] : []);
        return `routes=${routes.length} formats=${routes.map(route => route.format || 'unknown').join(',')}`;
      });
    }
  } else {
    console.log('  — search/detail/resolve skipped: no current listing entry');
  }
}
process.exit(failures ? 1 : 0);
