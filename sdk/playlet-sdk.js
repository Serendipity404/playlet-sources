// Playlet Source API v1 SDK — injected by the Playlet runtime before module code.

function SourceError(code, message) {
  var e = new Error(message || code || '站源错误');
  e.name = 'SourceError';
  e.code = code || 'upstream_changed';
  return e;
}
var __playlet_definition = null;
var __playlet_loaded = false;
function defineSource(def) {
  if (!def || typeof def !== 'object') throw new Error('defineSource 需要一个对象');
  __playlet_definition = def;
  __playlet_loaded = true;
}
var __raw_http_request = http.request;
var __raw_allow_host = host.allowHost;
http.request = function (req) {
  var r = __raw_http_request(req || {});
  if (r && r.error) throw new SourceError(r.code || 'network_error', r.error);
  return r;
};
host.allowHost = function (h) {
  var err = __raw_allow_host(String(h || ''));
  if (err) throw new SourceError('forbidden_host', String(err));
};
function request(opts) {
  opts = opts || {};
  var headers = opts.headers || {};
  if (!headers['User-Agent'] && !headers['user-agent']) headers['User-Agent'] = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
  if (!headers['Accept'] && !headers['accept']) headers['Accept'] = '*/*';
  return http.request({
    method: opts.method || 'GET', url: opts.url, headers: headers, body: opts.body || '',
    timeoutMs: opts.timeoutMs || 20000, responseType: opts.responseType || 'text'
  });
}
function getText(url, headers, opts) {
  var r = request({ url: url, headers: headers || {}, timeoutMs: opts && opts.timeoutMs });
  if (r.status < 200 || r.status >= 400) {
    throw SourceError(r.status === 403 || r.status === 429 ? 'rate_limited' : 'upstream_changed', '站点返回 HTTP ' + r.status);
  }
  return r.body || '';
}
function getJSON(url, headers, opts) {
  var text = getText(url, headers, opts);
  try { return JSON.parse(text); } catch (e) { throw SourceError('parse_error', '站点返回的不是有效 JSON'); }
}
function postForm(url, form, headers) {
  headers = headers || {};
  headers['Content-Type'] = 'application/x-www-form-urlencoded';
  var parts = [];
  for (var k in form) if (Object.prototype.hasOwnProperty.call(form, k)) {
    parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(form[k] == null ? '' : String(form[k])));
  }
  var r = request({ method: 'POST', url: url, headers: headers, body: parts.join('&') });
  if (r.status < 200 || r.status >= 400) throw SourceError('upstream_changed', '站点返回 HTTP ' + r.status);
  return r.body || '';
}
var __entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', middot: '·', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', times: '×', copy: '©' };
function decodeEntities(s) {
  return String(s == null ? '' : s).replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, function (m, e) {
    if (e.charAt(0) === '#') {
      var n = e.charAt(1) === 'x' || e.charAt(1) === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return isNaN(n) || n < 0 || n > 0x10ffff ? m : String.fromCodePoint(n);
    }
    return __entities[e.toLowerCase()] != null ? __entities[e.toLowerCase()] : m;
  });
}
function stripTags(s) {
  return decodeEntities(String(s == null ? '' : s).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}
function cleanText(s) { return stripTags(s); }
function attr(tag, name) {
  var m = new RegExp(name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i').exec(tag || '');
  return m ? decodeEntities(m[1] || m[2] || m[3] || '') : '';
}
function joinURL(base, href) {
  href = decodeEntities(String(href || '').trim());
  if (!href) return '';
  if (/^https?:\/\//i.test(href)) return href;
  if (href.indexOf('//') === 0) {
    var bm = /^(https?:)\/\//i.exec(base || '');
    return (bm ? bm[1] : 'https:') + href;
  }
  var b = /^(https?:\/\/[^\/?#]+)([^?#]*)/i.exec(base || '');
  if (!b) return href;
  if (href.charAt(0) === '/') return b[1] + href;
  var dir = b[2].replace(/[^\/]*$/, '');
  var parts = (dir + href).split('/');
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    if (parts[i] === '..') out.pop();
    else if (parts[i] !== '.' && parts[i] !== '') out.push(parts[i]);
  }
  return b[1] + '/' + out.join('/');
}
function absoluteURL(base, href) { return joinURL(base, href); }
function firstMatch(text, re) {
  var m = new RegExp(re.source || re, (re.flags || '').replace('g', '')).exec(text || '');
  return m ? (m[1] != null ? m[1] : m[0]) : '';
}
function matchAll(text, re) {
  var out = [], m, r = new RegExp(re.source || re, (re.flags || '').indexOf('g') >= 0 ? re.flags : (re.flags || '') + 'g');
  while ((m = r.exec(text || '')) !== null) {
    out.push(m);
    if (m.index === r.lastIndex) r.lastIndex++;
  }
  return out;
}
function toInt(v, fallback) { var n = parseInt(v, 10); return isNaN(n) ? (fallback || 0) : n; }
function trimText(s) { return String(s == null ? '' : s).replace(/^\s+|\s+$/g, ''); }
function dedupe(list, keyFn) {
  var seen = {}, out = [];
  for (var i = 0; i < list.length; i++) {
    var k = keyFn ? keyFn(list[i]) : list[i];
    if (seen[k]) continue;
    seen[k] = true; out.push(list[i]);
  }
  return out;
}
function pageOf(req, fallbackTotal) {
  var p = req && req.page ? toInt(req.page, 1) : 1;
  return { page: p < 1 ? 1 : p, totalPages: fallbackTotal || 0 };
}


function __playlet_invoke(action, paramsJson) {
  try {
    if (!__playlet_definition) throw new SourceError('invalid_module', '站源未定义');
    var fn = __playlet_definition[action];
    if (typeof fn !== 'function') {
      throw new SourceError('unsupported', '站源不支持操作: ' + action);
    }
    var params = paramsJson ? JSON.parse(paramsJson) : {};
    var result = fn(params);
    if (result && typeof result.then === 'function') {
      throw new SourceError('unsupported', '站源回调必须同步返回结果');
    }
    return JSON.stringify({ ok: true, data: result === undefined ? null : result });
  } catch (e) {
    return JSON.stringify({
      ok: false,
      code: (e && e.code) || 'upstream_changed',
      error: String((e && e.message) || e)
    });
  }
}
