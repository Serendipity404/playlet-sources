var HGO_FRONTEND = 'https://d2pypzndaqisk.cloudfront.net';
var HGO_FRONTEND_HOST = 'd2pypzndaqisk.cloudfront.net';
var HGO_DEFAULT_API = 'https://dr6skssi3nxbk.cloudfront.net';
var HGO_API_CANDIDATES = [
  'https://dr6skssi3nxbk.cloudfront.net',
  'https://d18ka9rqpfd3lo.cloudfront.net',
  'https://d37n0wjehmw08f.cloudfront.net',
  'https://d31pgsjbfnn8fq.cloudfront.net',
  'https://d3g495gr5mf1dy.cloudfront.net'
];
var HGO_CDN = 'https://sjljsla.lkkwip.cn';
var HGO_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6 Mobile/15E148 Safari/604.1';
var HGO_SESSION_KEY = 'hg-old:session';
var HGO_PROTOCOL_MAX_AGE_MS = 86400000;
var HGO_PAGE_SIZE = 30;
var HGO_SEARCH_PAGE_SIZE = 20;
var HGO_MAX_SEARCH_TABS = 8;
var HGO_MAX_SEARCH_PAGES = 5;
var HGO_API_TIMEOUT_MS = 6000;
var HGO_FRONTEND_TIMEOUT_MS = 10000;
var HGO_XUA_BASE = 'BuildID=com.abc.Butterfly;SysType=ios;DevID=00000000000000000000000000000;Ver=1.0.0;DevType=iPhone;DeviceBrand=APPLE;DeviceModel=iPhone;SystemName=iOS;SystemVersion=18.7;Terminal=1;IsH5=1;Sid=00000000000000000000000000000000';

var hgoLastBase = '';
var hgoAesSbox = null;
var hgoAesInvSbox = null;
var HGO_AES_RCON = [0, 0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];
var HGO_SHA_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
];

function hgoNow() {
  if (typeof host !== 'undefined' && host && typeof host.now === 'function') {
    try { return host.now(); } catch (e) {}
  }
  return Date.now();
}

function hgoTrim(value) {
  return String(value == null ? '' : value).replace(/^\s+|\s+$/g, '');
}

function hgoIsDict(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hgoUtf8Bytes(str) {
  var out = [];
  str = String(str == null ? '' : str);
  for (var i = 0; i < str.length; i++) {
    var c = str.charCodeAt(i);
    if (c >= 0xD800 && c <= 0xDBFF && i + 1 < str.length) {
      var d = str.charCodeAt(i + 1);
      if (d >= 0xDC00 && d <= 0xDFFF) {
        c = 0x10000 + ((c - 0xD800) << 10) + (d - 0xDC00);
        i++;
      }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) {
      out.push(0xC0 | (c >> 6), 0x80 | (c & 0x3F));
    } else if (c < 0x10000) {
      out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 0x3F), 0x80 | (c & 0x3F));
    } else {
      out.push(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 0x3F), 0x80 | ((c >> 6) & 0x3F), 0x80 | (c & 0x3F));
    }
  }
  return out;
}

function hgoBytesToUtf8(bytes) {
  var out = '';
  var i = 0;
  while (i < bytes.length) {
    var c = bytes[i++];
    if (c < 0x80) {
      out += String.fromCharCode(c);
    } else if (c >= 0xC2 && c < 0xE0) {
      var c2 = bytes[i++];
      out += String.fromCharCode(((c & 0x1F) << 6) | (c2 & 0x3F));
    } else if (c >= 0xE0 && c < 0xF0) {
      var c3 = bytes[i++];
      var c4 = bytes[i++];
      out += String.fromCharCode(((c & 0x0F) << 12) | ((c3 & 0x3F) << 6) | (c4 & 0x3F));
    } else {
      var c5 = bytes[i++];
      var c6 = bytes[i++];
      var c7 = bytes[i++];
      var cp = ((c & 0x07) << 18) | ((c5 & 0x3F) << 12) | ((c6 & 0x3F) << 6) | (c7 & 0x3F);
      cp -= 0x10000;
      out += String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 0x3FF));
    }
  }
  return out;
}

var HGO_B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function hgoBase64Encode(bytes) {
  var out = '';
  var i;
  for (i = 0; i + 2 < bytes.length; i += 3) {
    var n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += HGO_B64_CHARS.charAt((n >> 18) & 63) + HGO_B64_CHARS.charAt((n >> 12) & 63) + HGO_B64_CHARS.charAt((n >> 6) & 63) + HGO_B64_CHARS.charAt(n & 63);
  }
  var rem = bytes.length - i;
  if (rem === 1) {
    var a = bytes[i] << 16;
    out += HGO_B64_CHARS.charAt((a >> 18) & 63) + HGO_B64_CHARS.charAt((a >> 12) & 63) + '==';
  } else if (rem === 2) {
    var b = (bytes[i] << 16) | (bytes[i + 1] << 8);
    out += HGO_B64_CHARS.charAt((b >> 18) & 63) + HGO_B64_CHARS.charAt((b >> 12) & 63) + HGO_B64_CHARS.charAt((b >> 6) & 63) + '=';
  }
  return out;
}

function hgoBase64Decode(str) {
  var s = String(str == null ? '' : str).replace(/[\s\r\n\t]/g, '').replace(/=+$/, '');
  var out = [];
  var buf = 0;
  var bits = 0;
  for (var i = 0; i < s.length; i++) {
    var v = HGO_B64_CHARS.indexOf(s.charAt(i));
    if (v < 0) continue;
    buf = (buf << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buf >> bits) & 255);
    }
  }
  return out;
}

function hgoSha256(bytes) {
  var len = bytes.length;
  var padded = bytes.slice(0);
  padded.push(0x80);
  while (padded.length % 64 !== 56) padded.push(0);
  var hi = Math.floor(len / 536870912);
  var lo = (len * 8) >>> 0;
  padded.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255);
  padded.push((lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
  var h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  var h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  var w = new Array(64);
  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
  for (var off = 0; off < padded.length; off += 64) {
    var i;
    for (i = 0; i < 16; i++) {
      w[i] = ((padded[off + i * 4] << 24) | (padded[off + i * 4 + 1] << 16) | (padded[off + i * 4 + 2] << 8) | padded[off + i * 4 + 3]) >>> 0;
    }
    for (i = 16; i < 64; i++) {
      var s0 = (rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)) >>> 0;
      var s1 = (rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)) >>> 0;
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    var a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (i = 0; i < 64; i++) {
      var S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
      var ch = ((e & f) ^ (~e & g)) >>> 0;
      var temp1 = (h + S1 + ch + HGO_SHA_K[i] + w[i]) >>> 0;
      var S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
      var maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      var temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }
  var out = [];
  var hs = [h0, h1, h2, h3, h4, h5, h6, h7];
  for (var j = 0; j < 8; j++) {
    out.push((hs[j] >>> 24) & 255, (hs[j] >>> 16) & 255, (hs[j] >>> 8) & 255, hs[j] & 255);
  }
  return out;
}

function hgoGfMul(a, b) {
  var p = 0;
  for (var i = 0; i < 8; i++) {
    if (b & 1) p ^= a;
    var hi = a & 0x80;
    a = (a << 1) & 0xff;
    if (hi) a ^= 0x1b;
    b >>= 1;
  }
  return p & 0xff;
}

function hgoGfInv(a) {
  if (a === 0) return 0;
  var r = 1;
  var b = 254;
  while (b > 0) {
    if (b & 1) r = hgoGfMul(r, a);
    a = hgoGfMul(a, a);
    b >>= 1;
  }
  return r;
}

function hgoRotl8(x, n) {
  return ((x << n) | (x >>> (8 - n))) & 0xff;
}

function hgoInitAesTables() {
  if (hgoAesSbox) return;
  hgoAesSbox = new Array(256);
  hgoAesInvSbox = new Array(256);
  for (var i = 0; i < 256; i++) {
    var inv = hgoGfInv(i);
    var s = inv ^ hgoRotl8(inv, 1) ^ hgoRotl8(inv, 2) ^ hgoRotl8(inv, 3) ^ hgoRotl8(inv, 4) ^ 0x63;
    hgoAesSbox[i] = s;
    hgoAesInvSbox[s] = i;
  }
}

function hgoAesExpandKey(key) {
  hgoInitAesTables();
  var nk = key.length / 4;
  var nr = nk + 6;
  var w = new Array(4 * (nr + 1));
  var i;
  for (i = 0; i < nk; i++) {
    w[i] = ((key[i * 4] << 24) | (key[i * 4 + 1] << 16) | (key[i * 4 + 2] << 8) | key[i * 4 + 3]) >>> 0;
  }
  for (i = nk; i < 4 * (nr + 1); i++) {
    var t = w[i - 1];
    if (i % nk === 0) {
      t = ((t << 8) | (t >>> 24)) >>> 0;
      t = ((hgoAesSbox[(t >>> 24) & 255] << 24) | (hgoAesSbox[(t >>> 16) & 255] << 16) | (hgoAesSbox[(t >>> 8) & 255] << 8) | hgoAesSbox[t & 255]) >>> 0;
      t = (t ^ (HGO_AES_RCON[i / nk] << 24)) >>> 0;
    } else if (nk > 6 && i % nk === 4) {
      t = ((hgoAesSbox[(t >>> 24) & 255] << 24) | (hgoAesSbox[(t >>> 16) & 255] << 16) | (hgoAesSbox[(t >>> 8) & 255] << 8) | hgoAesSbox[t & 255]) >>> 0;
    }
    w[i] = (w[i - nk] ^ t) >>> 0;
  }
  return { w: w, nr: nr };
}

function hgoAesAddKey(state, w, round) {
  for (var i = 0; i < 4; i++) {
    var word = w[round * 4 + i];
    state[i * 4] ^= (word >>> 24) & 255;
    state[i * 4 + 1] ^= (word >>> 16) & 255;
    state[i * 4 + 2] ^= (word >>> 8) & 255;
    state[i * 4 + 3] ^= word & 255;
  }
}

function hgoAesEncryptBlock(block, exp) {
  var s = block.slice(0);
  var r, c, i;
  hgoAesAddKey(s, exp.w, 0);
  for (r = 1; r <= exp.nr; r++) {
    for (i = 0; i < 16; i++) s[i] = hgoAesSbox[s[i]];
    var shifted = new Array(16);
    for (c = 0; c < 4; c++) {
      for (i = 0; i < 4; i++) shifted[c * 4 + i] = s[((c + i) % 4) * 4 + i];
    }
    s = shifted;
    if (r < exp.nr) {
      for (c = 0; c < 4; c++) {
        var a0 = s[c * 4], a1 = s[c * 4 + 1], a2 = s[c * 4 + 2], a3 = s[c * 4 + 3];
        s[c * 4] = hgoGfMul(a0, 2) ^ hgoGfMul(a1, 3) ^ a2 ^ a3;
        s[c * 4 + 1] = a0 ^ hgoGfMul(a1, 2) ^ hgoGfMul(a2, 3) ^ a3;
        s[c * 4 + 2] = a0 ^ a1 ^ hgoGfMul(a2, 2) ^ hgoGfMul(a3, 3);
        s[c * 4 + 3] = hgoGfMul(a0, 3) ^ a1 ^ a2 ^ hgoGfMul(a3, 2);
      }
    }
    hgoAesAddKey(s, exp.w, r);
  }
  return s;
}

function hgoAesDecryptBlock(block, exp) {
  var s = block.slice(0);
  var r, c, i;
  hgoAesAddKey(s, exp.w, exp.nr);
  for (r = exp.nr - 1; r >= 0; r--) {
    var shifted = new Array(16);
    for (c = 0; c < 4; c++) {
      for (i = 0; i < 4; i++) shifted[((c + i) % 4) * 4 + i] = s[c * 4 + i];
    }
    s = shifted;
    for (i = 0; i < 16; i++) s[i] = hgoAesInvSbox[s[i]];
    hgoAesAddKey(s, exp.w, r);
    if (r > 0) {
      for (c = 0; c < 4; c++) {
        var a0 = s[c * 4], a1 = s[c * 4 + 1], a2 = s[c * 4 + 2], a3 = s[c * 4 + 3];
        s[c * 4] = hgoGfMul(a0, 14) ^ hgoGfMul(a1, 11) ^ hgoGfMul(a2, 13) ^ hgoGfMul(a3, 9);
        s[c * 4 + 1] = hgoGfMul(a0, 9) ^ hgoGfMul(a1, 14) ^ hgoGfMul(a2, 11) ^ hgoGfMul(a3, 13);
        s[c * 4 + 2] = hgoGfMul(a0, 13) ^ hgoGfMul(a1, 9) ^ hgoGfMul(a2, 14) ^ hgoGfMul(a3, 11);
        s[c * 4 + 3] = hgoGfMul(a0, 11) ^ hgoGfMul(a1, 13) ^ hgoGfMul(a2, 9) ^ hgoGfMul(a3, 14);
      }
    }
  }
  return s;
}

function hgoPkcs7Pad(bytes) {
  var pad = 16 - (bytes.length % 16);
  var out = bytes.slice(0);
  for (var i = 0; i < pad; i++) out.push(pad);
  return out;
}

function hgoPkcs7Unpad(bytes) {
  if (!bytes.length || bytes.length % 16 !== 0) return bytes;
  var pad = bytes[bytes.length - 1];
  if (pad < 1 || pad > 16 || pad > bytes.length) return bytes;
  for (var i = bytes.length - pad; i < bytes.length; i++) {
    if (bytes[i] !== pad) return bytes;
  }
  return bytes.slice(0, bytes.length - pad);
}

function hgoAesCbcEncrypt(key, iv, plain) {
  var exp = hgoAesExpandKey(key);
  var padded = hgoPkcs7Pad(plain);
  var prev = iv.slice(0);
  var out = [];
  for (var off = 0; off < padded.length; off += 16) {
    var block = new Array(16);
    for (var i = 0; i < 16; i++) block[i] = padded[off + i] ^ prev[i];
    var enc = hgoAesEncryptBlock(block, exp);
    for (var j = 0; j < 16; j++) {
      out.push(enc[j]);
      prev[j] = enc[j];
    }
  }
  return out;
}

function hgoAesCbcDecrypt(key, iv, cipher) {
  var exp = hgoAesExpandKey(key);
  var prev = iv.slice(0);
  var out = [];
  for (var off = 0; off < cipher.length; off += 16) {
    var block = cipher.slice(off, off + 16);
    var dec = hgoAesDecryptBlock(block, exp);
    for (var i = 0; i < 16; i++) out.push(dec[i] ^ prev[i]);
    prev = block;
  }
  return hgoPkcs7Unpad(out);
}

function hgoEncryptParams(params, access) {
  var plain = JSON.stringify(params);
  var result = '';
  if (typeof crypto !== 'undefined' && crypto && typeof crypto.aesEncrypt === 'function') {
    try { result = crypto.aesEncrypt(access.paramKey, access.paramIV, plain, 'cbc'); } catch (e) { result = ''; }
  }
  if (typeof result !== 'string' || result === '') {
    result = hgoBase64Encode(hgoAesCbcEncrypt(hgoUtf8Bytes(access.paramKey), hgoUtf8Bytes(access.paramIV), hgoUtf8Bytes(plain)));
  }
  return result;
}

function hgoDecryptResponse(data, interfaceKey) {
  var packed = hgoBase64Decode(String(data == null ? '' : data));
  if (packed.length <= 12) throw SourceError('parse_error', '黄果接口加密数据过短');
  var combined = hgoUtf8Bytes(interfaceKey).concat(packed.slice(0, 12));
  var half = combined.length >> 1;
  var salt = hgoSha256(combined).slice(8, 24);
  var first = hgoSha256(salt.concat(combined.slice(0, half)));
  var second = hgoSha256(combined.slice(half).concat(salt));
  var key = first.slice(0, 8).concat(second.slice(8, 24), first.slice(24, 32));
  var iv = second.slice(0, 4).concat(first.slice(12, 20), second.slice(28, 32));
  var sealed = packed.slice(12);
  if (sealed.length === 0 || sealed.length % 16 !== 0) throw SourceError('parse_error', '黄果接口加密数据长度异常');
  var plain = null;
  if (typeof crypto !== 'undefined' && crypto && typeof crypto.aesDecrypt === 'function') {
    try { plain = crypto.aesDecrypt(key, iv, hgoBase64Encode(sealed), 'cbc'); } catch (e2) { plain = null; }
  }
  if (typeof plain !== 'string' || plain === '') plain = hgoBytesToUtf8(hgoAesCbcDecrypt(key, iv, sealed));
  return plain;
}

function hgoHashEnabled(value) {
  if (value === undefined || value === null) return false;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    var normalized = hgoTrim(value.toLowerCase());
    return normalized !== '' && normalized !== 'false' && normalized !== '0' && normalized !== 'null';
  }
  return true;
}

function hgoCodeText(value) {
  return value === undefined || value === null ? '' : String(value);
}

function hgoValidToken(token) {
  return typeof token === 'string' && token.length > 0 && hgoUtf8Bytes(token).length <= 4096 && !/[\r\n\t ]/.test(token);
}

function hgoValidProtocol(protocol) {
  if (!protocol || typeof protocol !== 'object') return false;
  var ik = protocol.interfaceKey;
  var pk = protocol.paramKey;
  var iv = protocol.paramIV;
  if (typeof ik !== 'string' || typeof pk !== 'string' || typeof iv !== 'string') return false;
  var ikLen = hgoUtf8Bytes(ik).length;
  return ikLen > 0 && ikLen <= 512 && hgoUtf8Bytes(pk).length === 16 && hgoUtf8Bytes(iv).length === 16;
}

function hgoEmptySession() {
  return {
    version: 1,
    deviceId: '',
    token: '',
    protocol: { interfaceKey: '', paramKey: '', paramIV: '' },
    updatedAt: 0,
    apiHosts: []
  };
}

function hgoLoadSession() {
  var raw = null;
  try { raw = cache.get(HGO_SESSION_KEY); } catch (e) { return hgoEmptySession(); }
  if (!raw) return hgoEmptySession();
  if (String(raw).length > 16384) return hgoEmptySession();
  var state;
  try { state = JSON.parse(String(raw)); } catch (e2) { return hgoEmptySession(); }
  if (!hgoIsDict(state)) return hgoEmptySession();
  var protocol = hgoIsDict(state.protocol) ? state.protocol : {};
  var deviceId = typeof state.deviceId === 'string' && /^[A-Fa-f0-9]{16}[0-9]{13}$/.test(state.deviceId) ? state.deviceId : '';
  var token = hgoValidToken(state.token) ? state.token : '';
  var updatedAt = typeof state.updatedAt === 'number' && isFinite(state.updatedAt) ? state.updatedAt : 0;
  var hosts = [];
  if (Array.isArray(state.apiHosts)) {
    for (var i = 0; i < state.apiHosts.length && hosts.length < 16; i++) {
      var base = hgoNormalizeBase(state.apiHosts[i]);
      if (base && hosts.indexOf(base) < 0) hosts.push(base);
    }
  }
  return {
    version: 1,
    deviceId: deviceId,
    token: token,
    protocol: {
      interfaceKey: typeof protocol.interfaceKey === 'string' ? protocol.interfaceKey : '',
      paramKey: typeof protocol.paramKey === 'string' ? protocol.paramKey : '',
      paramIV: typeof protocol.paramIV === 'string' ? protocol.paramIV : ''
    },
    updatedAt: updatedAt,
    apiHosts: hosts
  };
}

function hgoSaveSession(state) {
  try { cache.set(HGO_SESSION_KEY, JSON.stringify(state)); } catch (e) {}
}

function hgoHostOfURL(url) {
  var m = /^https?:\/\/([^\/?#]+)/i.exec(String(url || ''));
  if (!m) return '';
  var authority = m[1];
  if (authority.indexOf('@') >= 0) return '';
  var colon = authority.lastIndexOf(':');
  if (colon > 0 && authority.indexOf(']') < 0) {
    var port = authority.slice(colon + 1);
    if (/^[0-9]+$/.test(port)) authority = authority.slice(0, colon);
  }
  return authority.toLowerCase();
}

function hgoNormalizeBase(value) {
  if (typeof value !== 'string') return '';
  var text = hgoTrim(value);
  if (text === '') return '';
  if (text.indexOf('//') === 0) text = 'https:' + text;
  if (/^http:\/\//i.test(text)) text = 'https://' + text.slice(7);
  if (!/^https:\/\/[a-z0-9][a-z0-9.-]*$/i.test(text)) return '';
  return text.toLowerCase();
}

function hgoAllowHost(base) {
  var hostname = hgoHostOfURL(base);
  if (!hostname || hostname === HGO_FRONTEND_HOST) return;
  if (typeof host !== 'undefined' && host && typeof host.allowHost === 'function') {
    try { host.allowHost(hostname); } catch (e) {}
  }
}

function hgoExtractCloudfrontHosts(script) {
  var out = [];
  var seen = {};
  var re = /\b([a-z0-9][a-z0-9-]*\.cloudfront\.net)\b/gi;
  var m;
  while ((m = re.exec(script)) !== null) {
    var name = m[1].toLowerCase();
    if (name === HGO_FRONTEND_HOST || seen[name]) continue;
    if (!/^[a-z0-9][a-z0-9-]*\.cloudfront\.net$/.test(name)) continue;
    seen[name] = true;
    out.push('https://' + name);
  }
  return out;
}

function hgoFetchFrontendText(url) {
  var res;
  try {
    res = http.request({
      method: 'GET',
      url: url,
      headers: {
        'User-Agent': HGO_UA,
        'Accept': 'text/html,application/javascript,*/*',
        'Referer': HGO_FRONTEND + '/'
      },
      timeoutMs: HGO_FRONTEND_TIMEOUT_MS
    });
  } catch (e) {
    if (e && e.code === 'forbidden_host') throw e;
    throw SourceError('network_error', '黄果官网请求失败: ' + String(e && e.message ? e.message : e));
  }
  if (res.status === 429) throw SourceError('rate_limited', '黄果官网请求过于频繁，请稍后再试');
  if (res.status === 403) throw SourceError('blocked', '黄果官网访问受限，请稍后再试');
  if (res.status < 200 || res.status >= 400) throw SourceError('upstream_changed', '黄果官网返回 HTTP ' + res.status);
  return String(res.body || '');
}

function hgoFetchFrontendScript() {
  var page = hgoFetchFrontendText(HGO_FRONTEND + '/');
  var pattern = /<script\b[^>]*\bsrc=["']([^"']+)["']/gi;
  var match;
  while ((match = pattern.exec(page)) !== null) {
    var src = match[1];
    if (src.indexOf('/main-') < 0 || !/\.js$/i.test(src)) continue;
    var assetURL = joinURL(HGO_FRONTEND + '/', src);
    if (/^http:\/\//i.test(assetURL)) assetURL = 'https://' + assetURL.slice(7);
    if (hgoHostOfURL(assetURL) !== HGO_FRONTEND_HOST) continue;
    var script = hgoFetchFrontendText(assetURL);
    return { script: script, url: assetURL, hosts: hgoExtractCloudfrontHosts(script) };
  }
  throw SourceError('upstream_changed', '黄果官网未提供可识别的接口脚本');
}

function hgoProtocolField(script, name) {
  var pattern = "[\"']" + name + "[\"'][\\t\\n\\f\\r ]*[:,][\\t\\n\\f\\r ]*[\"']([^\"'\\\\\\r\\n]+)[\"']";
  var m = new RegExp(pattern).exec(script);
  return m ? m[1] : '';
}

function hgoParseProtocol(script) {
  var protocol = {
    interfaceKey: hgoProtocolField(script, 'interfaceKey'),
    paramKey: hgoProtocolField(script, 'parameterKey'),
    paramIV: hgoProtocolField(script, 'parameterIv')
  };
  if (!hgoValidProtocol(protocol)) throw SourceError('upstream_changed', '黄果官网协议已变化，无法识别接口参数');
  return protocol;
}

function hgoGenerateDeviceId() {
  var hex = '';
  if (typeof crypto !== 'undefined' && crypto && typeof crypto.randomHex === 'function') {
    try { hex = String(crypto.randomHex(8)).toLowerCase(); } catch (e) { hex = ''; }
  }
  if (!/^[a-f0-9]{16}$/.test(hex)) {
    hex = '';
    while (hex.length < 16) hex += Math.floor(Math.random() * 16).toString(16);
  }
  return hex.toUpperCase() + String(hgoNow());
}

function hgoXUserAgent(access) {
  if (!access || !access.deviceId) return HGO_XUA_BASE;
  return HGO_XUA_BASE.replace('DevID=00000000000000000000000000000', 'DevID=' + access.deviceId);
}

function hgoApiHeaders(access) {
  var headers = {
    'Accept': 'application/json',
    'User-Agent': HGO_UA,
    'Origin': HGO_FRONTEND,
    'Referer': HGO_FRONTEND + '/',
    'temp': 'test',
    'X-User-Agent': hgoXUserAgent(access)
  };
  if (access && access.token) headers['Authorization'] = access.token;
  return headers;
}

function hgoCandidateBases() {
  var state = hgoLoadSession();
  var all = HGO_API_CANDIDATES.concat(Array.isArray(state.apiHosts) ? state.apiHosts : []);
  var out = [];
  var seen = {};
  for (var i = 0; i < all.length; i++) {
    var base = hgoNormalizeBase(all[i]);
    if (!base || seen[base]) continue;
    seen[base] = true;
    out.push(base);
  }
  return out;
}

function hgoApiError(code, message) {
  var err = SourceError('upstream_changed', message);
  err.apiCode = code;
  return err;
}

function hgoParseEnvelopeData(envelope, access) {
  var data = envelope.data;
  if (hgoHashEnabled(envelope.hash)) {
    if (typeof data !== 'string' || hgoTrim(data) === '') throw SourceError('parse_error', '黄果接口未返回加密数据');
    var plain;
    try { plain = hgoDecryptResponse(data, access.interfaceKey); } catch (e) {
      if (e && e.code) throw e;
      throw SourceError('parse_error', '黄果接口数据解密失败');
    }
    try { return JSON.parse(plain); } catch (e2) { throw SourceError('parse_error', '黄果接口数据解析失败'); }
  }
  if (typeof data === 'string') {
    var text = hgoTrim(data);
    if (text === '') return null;
    try { return JSON.parse(text); } catch (e3) { return text; }
  }
  return data === undefined ? null : data;
}

function hgoRequestAtBase(base, method, path, params, access) {
  var url = base + path;
  var body = '';
  var headers = hgoApiHeaders(access);
  if (params !== null && params !== undefined) {
    var encrypted = hgoEncryptParams(params, access);
    if (method === 'POST') {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify({ data: encrypted });
    } else {
      url += (url.indexOf('?') >= 0 ? '&' : '?') + 'data=' + encodeURIComponent(encrypted);
    }
  }
  return http.request({ method: method, url: url, headers: headers, body: body, timeoutMs: HGO_API_TIMEOUT_MS });
}

function hgoLegacyRequest(method, path, params, access) {
  var bases = hgoCandidateBases();
  var lastError = null;
  var attempts = 0;
  for (var i = 0; i < bases.length && attempts < 3; i++) {
    var base = bases[i];
    attempts++;
    hgoAllowHost(base);
    var res;
    try {
      res = hgoRequestAtBase(base, method, path, params, access);
    } catch (e) {
      if (e && e.code === 'forbidden_host') throw e;
      lastError = e && e.code ? e : SourceError('network_error', '黄果接口请求失败: ' + String(e && e.message ? e.message : e));
      continue;
    }
    if (res.status === 429) throw SourceError('rate_limited', '黄果接口请求过于频繁，请稍后再试');
    if (res.status === 403) throw SourceError('blocked', '黄果接口访问受限，请稍后再试');
    if (res.status >= 500 || res.status === 0) {
      lastError = SourceError('upstream_changed', '黄果接口返回 HTTP ' + res.status);
      continue;
    }
    if (res.status === 404) throw SourceError('upstream_changed', '黄果接口不存在（HTTP 404）');
    if (res.status < 200 || res.status >= 400) {
      lastError = SourceError('network_error', '黄果接口返回 HTTP ' + res.status);
      continue;
    }
    var text = String(res.body || '');
    var envelope;
    try { envelope = JSON.parse(text); } catch (e2) {
      lastError = SourceError('parse_error', '黄果接口返回的不是有效 JSON');
      continue;
    }
    if (!hgoIsDict(envelope)) {
      lastError = SourceError('parse_error', '黄果接口响应格式异常');
      continue;
    }
    var code = hgoCodeText(envelope.code);
    if (code !== '' && code !== '200' && code !== '0') {
      var msg = hgoTrim(cleanText(String(envelope.msg != null ? envelope.msg : (envelope.message != null ? envelope.message : '请求失败')))).slice(0, 200);
      if (code === '5005') {
        var authErr = SourceError('auth_required', '黄果访客会话已失效，请稍后重试');
        authErr.apiCode = code;
        throw authErr;
      }
      if (/频繁|frequently|too frequent|too many/i.test(msg) || code === '4007') {
        throw SourceError('rate_limited', '黄果接口请求过于频繁: ' + msg);
      }
      throw hgoApiError(code, '黄果接口错误 ' + code + ': ' + msg);
    }
    var parsed = hgoParseEnvelopeData(envelope, access);
    hgoLastBase = base;
    return parsed;
  }
  if (lastError) throw lastError;
  throw SourceError('network_error', '黄果接口请求失败');
}

function hgoGetAccess() {
  var state = hgoLoadSession();
  var changed = false;
  if (!hgoValidProtocol(state.protocol) || hgoNow() - state.updatedAt > HGO_PROTOCOL_MAX_AGE_MS) {
    var fetched = hgoFetchFrontendScript();
    state.protocol = hgoParseProtocol(fetched.script);
    state.updatedAt = hgoNow();
    state.apiHosts = fetched.hosts || [];
    changed = true;
  }
  if (!state.deviceId) {
    state.deviceId = hgoGenerateDeviceId();
    changed = true;
  }
  if (changed) hgoSaveSession(state);
  var access = {
    interfaceKey: state.protocol.interfaceKey,
    paramKey: state.protocol.paramKey,
    paramIV: state.protocol.paramIV,
    deviceId: state.deviceId,
    token: state.token,
    anonymous: true
  };
  if (!access.token) {
    var login;
    try {
      login = hgoLegacyRequest('POST', '/api/app/mine/login/h5', {
        devID: access.deviceId,
        isAppStore: false,
        sysType: 'ios'
      }, access);
    } catch (e) {
      if (e && e.code) throw e;
      throw SourceError('upstream_changed', '黄果访客登录失败: ' + String(e && e.message ? e.message : e));
    }
    var token = hgoIsDict(login) && typeof login.token === 'string' ? login.token : '';
    if (!hgoValidToken(token)) throw SourceError('parse_error', '黄果访客登录未返回有效令牌');
    access.token = token;
    state.token = token;
    hgoSaveSession(state);
  }
  return access;
}

function hgoInvalidateToken(access) {
  if (!access || !access.anonymous) return;
  var state = hgoLoadSession();
  state.token = '';
  hgoSaveSession(state);
}

function hgoApiCall(method, path, params) {
  var access = hgoGetAccess();
  try {
    return hgoLegacyRequest(method, path, params, access);
  } catch (e) {
    if (e && e.apiCode === '5005') {
      hgoInvalidateToken(access);
      var fresh = hgoGetAccess();
      return hgoLegacyRequest(method, path, params, fresh);
    }
    throw e;
  }
}

function hgoStringField(value) {
  if (typeof value === 'string') return hgoTrim(value);
  if (typeof value === 'number' && isFinite(value)) return String(value);
  return '';
}

function hgoFirstNonEmpty() {
  for (var i = 0; i < arguments.length; i++) {
    var text = hgoStringField(arguments[i]);
    if (text !== '') return text;
  }
  return '';
}

function hgoMapString(record, keys) {
  if (!hgoIsDict(record)) return '';
  var list = Array.isArray(keys) ? keys : Array.prototype.slice.call(arguments, 1);
  for (var i = 0; i < list.length; i++) {
    var key = list[i];
    if (!Object.prototype.hasOwnProperty.call(record, key)) continue;
    var value = record[key];
    if (typeof value === 'string') {
      var text = hgoTrim(value);
      if (text !== '') return text;
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      return String(value);
    }
  }
  return '';
}

function hgoMapStringList(record, key) {
  var result = [];
  function add(raw) {
    var text = hgoTrim(raw);
    if (text !== '' && result.indexOf(text) < 0) result.push(text);
  }
  if (!hgoIsDict(record)) return null;
  var value = record[key];
  if (typeof value === 'string') {
    var parts = value.split(/[,，、\/]/);
    for (var i = 0; i < parts.length; i++) add(parts[i]);
  } else if (Array.isArray(value)) {
    for (var j = 0; j < value.length; j++) {
      var item = value[j];
      if (hgoIsDict(item)) {
        var name = hgoMapString(item, ['name', 'title', 'label', 'tag']);
        if (name !== '') add(name);
      } else if (item !== null && item !== undefined) {
        add(String(item));
      }
    }
  }
  return result.length ? result : null;
}

function hgoTags(record) {
  var named = hgoMapStringList(record, 'tagNames');
  if (named && named.length) return named;
  var tags = hgoMapStringList(record, 'tags') || [];
  var filtered = [];
  for (var i = 0; i < tags.length; i++) {
    if (!/^[0-9a-f]{24}$/i.test(tags[i])) filtered.push(tags[i]);
  }
  return filtered.length ? filtered : null;
}

function hgoPositiveInt(value) {
  if (typeof value === 'number' && isFinite(value) && value > 0) return Math.floor(value);
  if (typeof value === 'string') {
    var n = parseInt(hgoTrim(value), 10);
    if (!isNaN(n) && n > 0) return n;
  }
  return 0;
}

function hgoEpisodeTotal(record) {
  if (!hgoIsDict(record)) return 0;
  var keys = ['totalEpisode', 'total_episode', 'episodeCount', 'episode_count', 'chapterCount', 'chapter_count', 'total', 'episodeTotal', 'episodes'];
  for (var i = 0; i < keys.length; i++) {
    var value = record[keys[i]];
    if (Array.isArray(value)) {
      if (value.length > 0) return value.length;
      continue;
    }
    var n = hgoPositiveInt(value);
    if (n > 0) return n;
  }
  return 0;
}

function hgoQueryParam(text, name) {
  var q = String(text || '');
  var idx = q.indexOf('?');
  if (idx < 0) return '';
  var parts = q.slice(idx + 1).split('&');
  for (var i = 0; i < parts.length; i++) {
    var eq = parts[i].indexOf('=');
    var key = eq >= 0 ? parts[i].slice(0, eq) : parts[i];
    if (key !== name) continue;
    var raw = eq >= 0 ? parts[i].slice(eq + 1) : '';
    try { return decodeURIComponent(raw.replace(/\+/g, ' ')); } catch (e) { return raw; }
  }
  return '';
}

function hgoCoverPath(value) {
  if (typeof value === 'string') {
    var text = hgoTrim(value);
    if (text === '') return '';
    if (text.indexOf('//') === 0) return 'https:' + text;
    if (text.indexOf('/api/ui/image') >= 0) {
      var raw = hgoQueryParam(text, 'url');
      if (raw !== '') return raw;
    }
    if (/^https?:\/\//i.test(text)) return text;
    if (/^[a-z][a-z0-9+.-]*:/i.test(text)) return '';
    return text.replace(/^\/+/, '');
  }
  if (Array.isArray(value)) {
    for (var i = 0; i < value.length; i++) {
      var found = hgoCoverPath(value[i]);
      if (found !== '') return found;
    }
    return '';
  }
  if (hgoIsDict(value)) {
    var keys = ['url', 'src', 'path', 'cover', 'coverUrl', 'cover_url', 'image', 'pic', 'poster'];
    for (var j = 0; j < keys.length; j++) {
      var got = hgoCoverPath(value[keys[j]]);
      if (got !== '') return got;
    }
  }
  return '';
}

function hgoCoverURL(value) {
  var address = hgoTrim(hgoCoverPath(value));
  if (address === '') return '';
  if (address.indexOf('//') === 0) address = 'https:' + address;
  if (/^https?:\/\//i.test(address)) {
    if (/\s/.test(address)) return '';
    var m = /^https?:\/\/([^\/?#]+)/i.exec(address);
    if (!m || m[1].indexOf('@') >= 0) return '';
    return address;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(address)) return '';
  if (address.indexOf('..') >= 0 || address.indexOf('://') >= 0) return '';
  address = address.replace(/^\/+/, '');
  if (address.indexOf('upload/') === 0 || address.indexOf('upload_01/') === 0) return 'https://pic.zdmhyg.cn/' + address;
  return 'https://zzzznnn.lkkwip.cn/' + address;
}

var HGO_COVER_KEYS = ['coverUrl', 'cover_url', 'cover', 'imageUrl', 'image_url', 'image', 'img', 'pic', 'picture', 'poster', 'thumb', 'thumbnail'];

function hgoFirstCover(record, keys) {
  if (!hgoIsDict(record)) return '';
  var list = keys || HGO_COVER_KEYS;
  for (var i = 0; i < list.length; i++) {
    var url = hgoCoverURL(record[list[i]]);
    if (url !== '') return url;
  }
  return '';
}

function hgoEscapeComponent(value) {
  return encodeURIComponent(String(value)).replace(/[!'()*]/g, function (ch) {
    return '%' + ch.charCodeAt(0).toString(16).toUpperCase();
  });
}

function hgoPathEscape(value) {
  return hgoEscapeComponent(value).replace(/%(24|26|2B|3A|3D|40)/g, function (seq, code) {
    return String.fromCharCode(parseInt(code, 16));
  });
}

function hgoQueryEscape(value) {
  return hgoEscapeComponent(value).replace(/%20/g, '+');
}

function hgoValidCategoryId(id) {
  if (typeof id !== 'string' || id === '' || hgoTrim(id) !== id) return false;
  if (hgoUtf8Bytes(id).length > 128 || /[|/\\\u0000\r\n]/.test(id)) return false;
  return true;
}

function hgoParseTabs(raw) {
  var list = Array.isArray(raw) ? raw : (hgoIsDict(raw) && Array.isArray(raw.list) ? raw.list : []);
  var out = [];
  for (var i = 0; i < list.length; i++) {
    if (!hgoIsDict(list[i])) continue;
    var id = hgoStringField(list[i].id);
    var name = hgoStringField(list[i].name);
    if (!hgoValidCategoryId(id) || name === '') continue;
    out.push({ id: id, name: name });
  }
  return out;
}

function hgoFetchTabs() {
  var tabs = hgoParseTabs(hgoApiCall('GET', '/api/app/playlet-tab/all', null));
  if (!tabs.length) throw SourceError('parse_error', '黄果旧 API 未返回可用分类');
  return tabs;
}

function hgoCatalogDrama(item, tab) {
  if (!hgoIsDict(item)) return null;
  var id = hgoStringField(item.id);
  if (id === '') return null;
  var title = hgoFirstNonEmpty(item.title, item.name, item.videoName, item.playletName, item.dramaName);
  var drama = { dramaId: id, title: (title || ('剧集 ' + id)).slice(0, 200) };
  var cover = hgoFirstCover(item, HGO_COVER_KEYS);
  if (cover !== '') drama.cover = cover;
  var desc = hgoMapString(item, ['desc', 'description', 'summary', 'intro', 'introduction', 'blurb', 'content']);
  if (desc !== '') drama.description = desc.slice(0, 2000);
  var categoryName = hgoFirstNonEmpty(
    hgoMapString(item, ['categoryName', 'category_name', 'typeName', 'type_name', 'sortName', 'sort_name', 'category']),
    tab && tab.name ? tab.name : ''
  );
  if (categoryName !== '') drama.categoryName = categoryName.slice(0, 100);
  if (tab && tab.id) drama.category = tab.id;
  var tags = hgoTags(item);
  if (tags) drama.tags = tags;
  var badge = hgoFirstNonEmpty(item.remark, item.badge, item.updateRemark);
  if (badge !== '') drama.badge = badge.slice(0, 100);
  var episodes = hgoEpisodeTotal(item);
  if (episodes > 0) drama.episodes = episodes;
  return drama;
}

function hgoDetailDrama(fields, sourceID) {
  var title = hgoFirstNonEmpty(fields.title, fields.name, fields.videoName, fields.playletName, fields.dramaName);
  var drama = { dramaId: sourceID, title: (title || ('剧集 ' + sourceID)).slice(0, 200) };
  var cover = hgoFirstCover(fields, HGO_COVER_KEYS);
  if (cover !== '') drama.cover = cover;
  var desc = hgoMapString(fields, ['desc', 'description', 'summary', 'intro', 'introduction', 'blurb', 'content']);
  if (desc !== '') drama.description = desc.slice(0, 2000);
  var categoryName = hgoMapString(fields, ['categoryName', 'category_name', 'typeName', 'type_name', 'sortName', 'sort_name', 'category']);
  if (categoryName !== '') drama.categoryName = categoryName.slice(0, 100);
  var categoryId = hgoMapString(fields, ['tabId', 'tab_id', 'channelId', 'channel_id', 'categoryId', 'category_id']);
  if (hgoValidCategoryId(categoryId)) drama.category = categoryId;
  var tags = hgoTags(fields);
  if (tags) drama.tags = tags;
  var badge = hgoFirstNonEmpty(fields.remark, fields.badge, fields.updateRemark);
  if (badge !== '') drama.badge = badge.slice(0, 100);
  var episodes = hgoEpisodeTotal(fields);
  if (episodes > 0) drama.episodes = episodes;
  return drama;
}

function hgoEpisodeFromText(text) {
  var m = /(?:第[\t\n\f\r ]*0*(\d+)[\t\n\f\r ]*(?:集|话|期)|(?:更新至|共|全)[\t\n\f\r ]*0*(\d+)[\t\n\f\r ]*(?:集|话|期)|(?:episode|ep)[\t\n\f\r ]*#?[\t\n\f\r ]*0*(\d+))/i.exec(String(text == null ? '' : text));
  if (m) {
    for (var i = 1; i < m.length; i++) {
      if (m[i]) {
        var n = parseInt(m[i], 10);
        if (!isNaN(n) && n > 0) return n;
      }
    }
  }
  var pure = hgoTrim(String(text == null ? '' : text));
  if (/^0*\d+$/.test(pure)) {
    var p = parseInt(pure, 10);
    if (!isNaN(p) && p > 0) return p;
  }
  return 0;
}

function hgoEpisodeNumber(chapter, fallback) {
  var value = chapter.currentEpisode;
  if (typeof value === 'number' && isFinite(value) && value > 0 && Math.floor(value) === value) return value;
  if (typeof value === 'string') {
    var parsed = hgoEpisodeFromText(value);
    if (parsed > 0) return parsed;
  }
  var fromTitle = hgoEpisodeFromText(hgoFirstNonEmpty(chapter.title, chapter.name));
  if (fromTitle > 0) return fromTitle;
  return fallback;
}

function hgoVideoUrlFromChapter(chapter) {
  return hgoFirstNonEmpty(chapter.videoUrl, chapter.video_url, chapter.playUrl, chapter.url);
}

function hgoMapChapters(rawChapters, sourceID) {
  var seen = {};
  var entries = [];
  for (var i = 0; i < rawChapters.length; i++) {
    var raw = rawChapters[i];
    if (!hgoIsDict(raw)) continue;
    var key = hgoFirstNonEmpty(raw.id, raw.videoUrl, raw.video_url, raw.playUrl) || ('idx_' + i);
    if (seen[key]) continue;
    seen[key] = true;
    var part = hgoStringField(raw.id) || String(entries.length + 1);
    var number = hgoEpisodeNumber(raw, entries.length + 1);
    var title = hgoFirstNonEmpty(raw.title, raw.name) || ('第' + number + '集');
    var chapter = {
      id: sourceID + ':' + part,
      title: title.slice(0, 128),
      number: number
    };
    var videoUrl = hgoVideoUrlFromChapter(raw);
    if (videoUrl !== '') chapter.videoUrl = videoUrl;
    entries.push({ chapter: chapter, number: number, position: i });
  }
  entries.sort(function (left, right) {
    if (left.number !== right.number) return left.number - right.number;
    if (left.chapter.id !== right.chapter.id) return left.chapter.id < right.chapter.id ? -1 : 1;
    return left.position - right.position;
  });
  var out = [];
  for (var j = 0; j < entries.length; j++) out.push(entries[j].chapter);
  return out;
}

function hgoPageNumber(params) {
  var p = toInt(params && params.page != null ? params.page : 1, 1);
  return p < 1 ? 1 : p;
}

function hgoListItems(data) {
  if (hgoIsDict(data) && Array.isArray(data.list)) return data.list;
  return [];
}

function hgoList(params) {
  var page = hgoPageNumber(params);
  var category = params && params.category != null ? hgoTrim(String(params.category)) : '';
  if (category !== '' && !hgoValidCategoryId(category)) throw SourceError('not_found', '此分类已调整，请刷新分类列表');
  var tabs = hgoFetchTabs();
  if (category !== '') {
    var exists = false;
    for (var t = 0; t < tabs.length; t++) {
      if (tabs[t].id === category) { exists = true; break; }
    }
    if (!exists) throw SourceError('not_found', '此分类已调整，请刷新分类列表');
  }
  var seen = {};
  var items = [];
  var failures = [];
  var lastError = null;
  var hasMore = false;
  var attempted = 0;
  for (var i = 0; i < tabs.length; i++) {
    var tab = tabs[i];
    if (category !== '' && tab.id !== category) continue;
    attempted++;
    try {
      var data = hgoApiCall('GET', '/api/app/playlet/home/tab/' + hgoPathEscape(tab.id), {
        pageNumber: String(page),
        pageSize: String(HGO_PAGE_SIZE),
        tabSortType: '1'
      });
      var listItems = hgoListItems(data);
      if (listItems.length >= HGO_PAGE_SIZE || (hgoIsDict(data) && data.hasNext === true)) hasMore = true;
      for (var j = 0; j < listItems.length; j++) {
        var mapped = hgoCatalogDrama(listItems[j], tab);
        if (!mapped || seen[mapped.dramaId]) continue;
        seen[mapped.dramaId] = true;
        items.push(mapped);
      }
    } catch (e) {
      if (category !== '') throw e;
      failures.push(tab.name + ': ' + String(e && e.message ? e.message : e));
      lastError = e;
      hasMore = true;
    }
  }
  if (category === '' && items.length === 0 && failures.length > 0 && failures.length === attempted && lastError) throw lastError;
  var result = {
    items: items,
    page: page,
    totalPages: hasMore ? page + 1 : page,
    hasMore: hasMore
  };
  if (failures.length > 0) result.warning = failures.join('；').slice(0, 500);
  return result;
}

function hgoMatchesQuery(drama, tokens) {
  var haystack = [drama.title, drama.description || '', (drama.tags || []).join(' '), drama.categoryName || ''].join(' ').toLowerCase();
  for (var i = 0; i < tokens.length; i++) {
    if (haystack.indexOf(tokens[i]) < 0) return false;
  }
  return tokens.length > 0;
}

function hgoSearch(params) {
  var query = params && params.query != null ? hgoTrim(String(params.query)) : '';
  var page = hgoPageNumber(params);
  if (query === '') return { items: [], page: 1, totalPages: 1, hasMore: false };
  var lower = query.toLowerCase();
  var parts = lower.split(/\s+/);
  var tokens = [];
  for (var k = 0; k < parts.length; k++) if (parts[k] !== '') tokens.push(parts[k]);
  if (!tokens.length) return { items: [], page: 1, totalPages: 1, hasMore: false };
  if (page > HGO_MAX_SEARCH_PAGES) return { items: [], page: page, totalPages: page, hasMore: false };
  var tabs = hgoFetchTabs();
  var maxTabs = Math.min(tabs.length, HGO_MAX_SEARCH_TABS);
  var matched = [];
  var seen = {};
  var failures = [];
  var lastError = null;
  var anyTabHasMore = false;
  var anySuccess = false;
  for (var i = 0; i < maxTabs; i++) {
    var tab = tabs[i];
    for (var p = 1; p <= page; p++) {
      var data;
      try {
        data = hgoApiCall('GET', '/api/app/playlet/home/tab/' + hgoPathEscape(tab.id), {
          pageNumber: String(p),
          pageSize: String(HGO_PAGE_SIZE),
          tabSortType: '1'
        });
        anySuccess = true;
      } catch (e) {
        failures.push(tab.name + ': ' + String(e && e.message ? e.message : e));
        lastError = e;
        if (page === 1) anyTabHasMore = true;
        break;
      }
      var listItems = hgoListItems(data);
      var hasNext = hgoIsDict(data) ? data.hasNext : undefined;
      if (listItems.length >= HGO_PAGE_SIZE || hasNext === true) anyTabHasMore = true;
      for (var j = 0; j < listItems.length; j++) {
        var mapped = hgoCatalogDrama(listItems[j], tab);
        if (!mapped || seen[mapped.dramaId]) continue;
        if (!hgoMatchesQuery(mapped, tokens)) continue;
        seen[mapped.dramaId] = true;
        matched.push(mapped);
      }
      if (hasNext === false || listItems.length < HGO_PAGE_SIZE) break;
    }
  }
  if (!anySuccess && failures.length > 0 && lastError) throw lastError;
  var start = (page - 1) * HGO_SEARCH_PAGE_SIZE;
  var pageItems = matched.slice(start, start + HGO_SEARCH_PAGE_SIZE);
  var hasMore = matched.length > start + HGO_SEARCH_PAGE_SIZE || (anyTabHasMore && pageItems.length === HGO_SEARCH_PAGE_SIZE);
  var result = {
    items: pageItems,
    page: page,
    totalPages: hasMore ? page + 1 : page,
    hasMore: hasMore
  };
  if (failures.length > 0) result.warning = failures.join('；').slice(0, 500);
  return result;
}

function hgoDetail(params) {
  var sourceID = hgoTrim(String(params && params.id != null ? params.id : ''));
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(sourceID)) throw SourceError('not_found', '无效的黄果剧集 ID');
  var raw = hgoApiCall('GET', '/api/app/playlet/detail/' + hgoPathEscape(sourceID), null);
  var fields = hgoIsDict(raw) ? raw : {};
  var returnedId = hgoStringField(fields.id);
  if (returnedId !== '' && returnedId !== sourceID && returnedId !== 'huangguo-old:' + sourceID) {
    throw SourceError('upstream_changed', '黄果详情与请求剧集不符');
  }
  var rawChapters = Array.isArray(fields.chapters) ? fields.chapters : [];
  if (!rawChapters.length) {
    var listed = hgoApiCall('GET', '/api/app/playlet-chapter/list/' + hgoPathEscape(sourceID), null);
    if (!Array.isArray(listed)) throw SourceError('parse_error', '黄果分集列表格式异常');
    rawChapters = listed;
  }
  var chapters = hgoMapChapters(rawChapters, sourceID);
  if (!chapters.length) throw SourceError('parse_error', '黄果未返回可用分集');
  var drama = hgoDetailDrama(fields, sourceID);
  if (!drama.episodes || drama.episodes < chapters.length) drama.episodes = chapters.length;
  return { drama: drama, chapters: chapters };
}

function hgoLookupVideoUrl(dramaId, chapter) {
  var listed = hgoApiCall('GET', '/api/app/playlet-chapter/list/' + hgoPathEscape(dramaId), null);
  if (!Array.isArray(listed)) throw SourceError('parse_error', '黄果分集列表格式异常');
  var wantedId = hgoStringField(chapter.id);
  var prefix = dramaId + ':';
  var rawWanted = wantedId.indexOf(prefix) === 0 ? wantedId.slice(prefix.length) : wantedId;
  var wantedNum = hgoPositiveInt(chapter.number);
  var i;
  if (rawWanted !== '') {
    for (i = 0; i < listed.length; i++) {
      if (!hgoIsDict(listed[i])) continue;
      var rid = hgoStringField(listed[i].id);
      if (rid === rawWanted || (dramaId + ':' + rid) === wantedId) {
        var exact = hgoVideoUrlFromChapter(listed[i]);
        if (exact !== '') return exact;
      }
    }
  }
  if (wantedNum > 0) {
    for (i = 0; i < listed.length; i++) {
      if (!hgoIsDict(listed[i])) continue;
      if (hgoEpisodeNumber(listed[i], i + 1) === wantedNum) {
        var byNum = hgoVideoUrlFromChapter(listed[i]);
        if (byNum !== '') return byNum;
      }
    }
  }
  return '';
}

function hgoResolve(params) {
  var drama = hgoIsDict(params && params.drama) ? params.drama : {};
  var chapter = hgoIsDict(params && params.chapter) ? params.chapter : {};
  var videoUrl = hgoVideoUrlFromChapter(chapter);
  var dramaId = hgoStringField(drama.dramaId);
  if (videoUrl === '' && dramaId !== '' && /^[A-Za-z0-9_-]{1,100}$/.test(dramaId)) {
    videoUrl = hgoLookupVideoUrl(dramaId, chapter);
  }
  if (videoUrl === '') throw SourceError('not_found', '此分集没有可用的播放地址');
  var headers = {
    'User-Agent': HGO_UA,
    'Referer': HGO_FRONTEND + '/'
  };
  if (/^https?:\/\//i.test(videoUrl)) {
    if (/\s/.test(videoUrl)) throw SourceError('upstream_changed', '黄果播放地址格式异常');
    var m = /^https?:\/\/([^\/?#]+)/i.exec(videoUrl);
    if (!m || m[1].indexOf('@') >= 0) throw SourceError('upstream_changed', '黄果播放地址格式异常');
    var result = { url: videoUrl, headers: headers };
    if (/\.m3u8(?:[?#]|$)/i.test(videoUrl)) result.format = 'hls';
    else if (/\.mp4(?:[?#]|$)/i.test(videoUrl)) result.format = 'mp4';
    return result;
  }
  var access = hgoGetAccess();
  var base = hgoLastBase || HGO_DEFAULT_API;
  var path = videoUrl.replace(/^\/+|\/+$/g, '');
  if (path === '') throw SourceError('not_found', '此分集没有可用的播放地址');
  var mediaUrl = base + '/api/app/vid/h5/m3u8/' + hgoPathEscape(path) + '?c=' + hgoQueryEscape(HGO_CDN) + '&token=' + hgoQueryEscape(access.token);
  return { url: mediaUrl, headers: headers, format: 'hls' };
}

defineSource({
  categories: function () {
    return hgoFetchTabs();
  },
  list: hgoList,
  search: hgoSearch,
  detail: hgoDetail,
  resolve: hgoResolve
});
