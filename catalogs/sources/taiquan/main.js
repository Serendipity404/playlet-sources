var TQ_API_HOSTS = ["qbfbf.zshtys888.com", "rgxbm.xiaoxiangkj.com"];
var TQ_APP_ID = "317142890720681984";
var TQ_SIGN_SECRET = "df102b5f0aec55a5a6a4914312b86b59";
var TQ_MASTER_SECRET = "d36d10a9dd9a08cfcb44bd218cfcc0e9";
var TQ_CAPS = ["v2ts"];
var TQ_DEVICE_COOKIE = "taiquan.device";
var TQ_AD_SLOT_CODE = "player_pre_roll";
var TQ_AD_SLOT_ID = "1418522685259468";
var TQ_ID_LIST = [0x19, 0x3b, 0x75, 0x82, 0x9a, 0xe4];
var TQ_ALGO_KEYS = { 0xe4: 8, 0x19: 16, 0x82: 0, 0x9a: 16, 0x3b: 44, 0x75: 16 };
var TQ_MASK_DOMAIN = "wire-code-mask";
var TQ_INTEGRITY_DOMAIN = "payload-integrity";
var TQ_B64_ALPHABET = "ghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/abcdef";
var TQ_B64_STD_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

var TQ_ROUTES = {
  "home.recommend": "/api/v1/app/client/home/recommend",
  "search.videos": "/api/v1/app/client/video/search",
  "video.detail": "/api/v1/app/client/video/detail",
  "resolve.episodes": "/api/v1/app/client/resolve/episodes",
  "resolve.qualities": "/api/v1/app/client/resolve/qualities",
  "resolve.exchange": "/api/v1/app/client/resolve/exchange",
  "ad.getSignature": "/api/v1/app/client/ad/getSignature",
  "ad.getConfig": "/api/v1/app/client/ad/getConfig",
  "ad.claimReward": "/api/v1/app/client/ad/claimReward"
};

var TQ_CATEGORIES = [
  { id: "99", name: "推荐" },
  { id: "317200575545815040", name: "电影" },
  { id: "317200576606973952", name: "泰剧" },
  { id: "317200577131261952", name: "韩剧" },
  { id: "317200577512943628", name: "日剧" },
  { id: "317200577877848077", name: "美剧" },
  { id: "317200578452467712", name: "英剧" },
  { id: "317200578754457601", name: "华语" },
  { id: "325812097356431360", name: "短剧" }
];

var TQ_BF_TABLE_B64 = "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";

var TQ_SHA_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
];

function tqTrim(value) {
  return String(value == null ? "" : value).replace(/^\s+|\s+$/g, "");
}

function tqStr(value) {
  if (typeof value === "string") return tqTrim(value);
  if (typeof value === "number" && isFinite(value)) return String(value);
  return "";
}

function tqCut(value, limit) {
  var text = tqTrim(value);
  if (text.length <= limit) return text;
  if (limit <= 3) return text.slice(0, limit);
  return text.slice(0, limit - 3) + "...";
}

function tqIsRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function tqInt(value, fallback) {
  var text = tqTrim(value);
  if (text.length > 20 || !/^[+-]?\d+$/.test(text)) return fallback;
  var number = parseInt(text, 10);
  return isFinite(number) ? number : fallback;
}

function tqPositiveInt(value) {
  var number = tqInt(value, 0);
  return number > 0 ? number : 0;
}

function tqValidId(value) {
  return /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

function tqHttpUrl(value) {
  var raw = tqTrim(value);
  if (raw.indexOf("//") === 0) raw = "https:" + raw;
  if (/\s/.test(raw)) return "";
  if (!/^https?:\/\//i.test(raw)) return "";
  if (/^https?:\/\/[^\/?#]*@/.test(raw)) return "";
  if (!/^https?:\/\/[^\/?#]+/i.test(raw)) return "";
  return raw;
}

function tqUrlPath(value) {
  var path = String(value).replace(/^https?:\/\/[^\/?#]+/i, "").split(/[?#]/)[0];
  return path === "" ? "/" : path;
}

function tqHex(bytes) {
  var out = "";
  var alphabet = "0123456789abcdef";
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i] & 255;
    out += alphabet.charAt(b >> 4) + alphabet.charAt(b & 15);
  }
  return out;
}

function tqToBytes(value) {
  if (value instanceof Uint8Array) return value;
  if (Array.isArray(value)) return new Uint8Array(value);
  return tqUtf8Encode(String(value == null ? "" : value));
}

function tqUtf8Encode(value) {
  var text = String(value == null ? "" : value);
  var out = [];
  for (var i = 0; i < text.length; i++) {
    var code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      var next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        i++;
      }
    }
    if (code < 0x80) {
      out.push(code);
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 63));
    } else if (code < 0x10000) {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
    } else {
      out.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 63), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
    }
  }
  return new Uint8Array(out);
}

function tqUtf8Decode(bytes) {
  var out = [];
  var i = 0;
  var n = bytes.length;
  while (i < n) {
    var b = bytes[i++];
    if (b < 0x80) {
      out.push(String.fromCharCode(b));
    } else if (b >= 0xc0 && b < 0xe0 && i < n) {
      var c2 = ((b & 0x1f) << 6) | (bytes[i++] & 63);
      out.push(String.fromCharCode(c2));
    } else if (b >= 0xe0 && b < 0xf0 && i + 1 < n) {
      var c3 = ((b & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
      out.push(String.fromCharCode(c3));
    } else if (b >= 0xf0 && b < 0xf8 && i + 2 < n) {
      var cp = ((b & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
      cp -= 0x10000;
      out.push(String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023)));
    } else {
      out.push("\ufffd");
    }
  }
  return out.join("");
}

function tqConcat(parts) {
  var total = 0;
  var i;
  for (i = 0; i < parts.length; i++) total += parts[i].length;
  var out = new Uint8Array(total);
  var offset = 0;
  for (i = 0; i < parts.length; i++) {
    out.set(parts[i], offset);
    offset += parts[i].length;
  }
  return out;
}

function tqSlice(bytes, start, end) {
  var out = new Uint8Array(end - start);
  for (var i = start; i < end; i++) out[i - start] = bytes[i];
  return out;
}

function tqRor32(value, bits) {
  return ((value >>> bits) | (value << (32 - bits))) >>> 0;
}

function tqRol8(value, bits) {
  var v = value & 255;
  return ((v << bits) | (v >>> (8 - bits))) & 255;
}

function tqSha256(data) {
  var bytes = tqToBytes(data);
  var len = bytes.length;
  var paddedLen = ((len + 9 + 63) >> 6) << 6;
  var buf = new Uint8Array(paddedLen);
  buf.set(bytes, 0);
  buf[len] = 0x80;
  var bitsHi = Math.floor(len / 0x20000000) >>> 0;
  var bitsLo = (len << 3) >>> 0;
  buf[paddedLen - 8] = (bitsHi >>> 24) & 255;
  buf[paddedLen - 7] = (bitsHi >>> 16) & 255;
  buf[paddedLen - 6] = (bitsHi >>> 8) & 255;
  buf[paddedLen - 5] = bitsHi & 255;
  buf[paddedLen - 4] = (bitsLo >>> 24) & 255;
  buf[paddedLen - 3] = (bitsLo >>> 16) & 255;
  buf[paddedLen - 2] = (bitsLo >>> 8) & 255;
  buf[paddedLen - 1] = bitsLo & 255;

  var h0 = 0x6a09e667;
  var h1 = 0xbb67ae85;
  var h2 = 0x3c6ef372;
  var h3 = 0xa54ff53a;
  var h4 = 0x510e527f;
  var h5 = 0x9b05688c;
  var h6 = 0x1f83d9ab;
  var h7 = 0x5be0cd19;
  var w = new Array(64);
  for (var offset = 0; offset < paddedLen; offset += 64) {
    var i;
    for (i = 0; i < 16; i++) {
      w[i] = ((buf[offset + i * 4] << 24) | (buf[offset + i * 4 + 1] << 16) | (buf[offset + i * 4 + 2] << 8) | buf[offset + i * 4 + 3]) >>> 0;
    }
    for (i = 16; i < 64; i++) {
      var s0 = (tqRor32(w[i - 15], 7) ^ tqRor32(w[i - 15], 18) ^ (w[i - 15] >>> 3)) >>> 0;
      var s1 = (tqRor32(w[i - 2], 17) ^ tqRor32(w[i - 2], 19) ^ (w[i - 2] >>> 10)) >>> 0;
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    var a = h0;
    var b = h1;
    var c = h2;
    var d = h3;
    var e = h4;
    var f = h5;
    var g = h6;
    var h = h7;
    for (i = 0; i < 64; i++) {
      var s1r = (tqRor32(e, 6) ^ tqRor32(e, 11) ^ tqRor32(e, 25)) >>> 0;
      var ch = ((e & f) ^ (~e & g)) >>> 0;
      var temp1 = (h + s1r + ch + TQ_SHA_K[i] + w[i]) >>> 0;
      var s0r = (tqRor32(a, 2) ^ tqRor32(a, 13) ^ tqRor32(a, 22)) >>> 0;
      var maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      var temp2 = (s0r + maj) >>> 0;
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
  var out = new Uint8Array(32);
  var words = [h0, h1, h2, h3, h4, h5, h6, h7];
  for (var k = 0; k < 8; k++) {
    out[k * 4] = (words[k] >>> 24) & 255;
    out[k * 4 + 1] = (words[k] >>> 16) & 255;
    out[k * 4 + 2] = (words[k] >>> 8) & 255;
    out[k * 4 + 3] = words[k] & 255;
  }
  return out;
}

function tqHmacSha256(key, data) {
  var keyBytes = tqToBytes(key);
  if (keyBytes.length > 64) keyBytes = tqSha256(keyBytes);
  var ipad = new Uint8Array(64);
  var opad = new Uint8Array(64);
  for (var i = 0; i < 64; i++) {
    var kb = i < keyBytes.length ? keyBytes[i] : 0;
    ipad[i] = kb ^ 0x36;
    opad[i] = kb ^ 0x5c;
  }
  return tqSha256(tqConcat([opad, tqSha256(tqConcat([ipad, tqToBytes(data)]))]));
}

function tqMd5Hex(text) {
  try {
    var value = crypto.md5(String(text));
    if (typeof value === "string" && /^[0-9a-fA-F]{32}$/.test(value)) return value.toLowerCase();
  } catch (failure) {
    // Fall through to the deterministic fallback below.
  }
  return tqHex(tqSha256("md5-fallback:" + String(text))).slice(0, 32);
}

function tqRandomHex(chars) {
  var out = "";
  try {
    out = String(crypto.randomHex(chars) || "");
  } catch (failure) {
    out = "";
  }
  out = out.toLowerCase().replace(/[^0-9a-f]/g, "");
  while (out.length < chars) {
    out += Math.floor(Math.random() * 0x100000000).toString(16);
  }
  return out.slice(0, chars);
}

function tqRandomBytes(count) {
  if (count <= 0) return new Uint8Array(0);
  var hex = tqRandomHex(count * 2);
  var out = new Uint8Array(count);
  for (var i = 0; i < count; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

var TQ_B64_STD_REV = null;
var TQ_B64_ALT_REV = null;

function tqBuildRev(alphabet) {
  var rev = new Array(256);
  for (var i = 0; i < 256; i++) rev[i] = -1;
  for (var j = 0; j < alphabet.length; j++) rev[alphabet.charCodeAt(j)] = j;
  return rev;
}

function tqB64Decode(text) {
  if (!TQ_B64_STD_REV) TQ_B64_STD_REV = tqBuildRev(TQ_B64_STD_ALPHABET);
  var s = String(text == null ? "" : text);
  var vals = [];
  var i;
  for (i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    if (c === 61) break;
    if (c === 32 || c === 10 || c === 13 || c === 9) continue;
    var v = c < 256 ? TQ_B64_STD_REV[c] : -1;
    if (v >= 0) vals.push(v);
  }
  var mainCount = Math.floor(vals.length / 4) * 4;
  var rem = vals.length - mainCount;
  var outLen = (mainCount / 4) * 3 + (rem === 2 ? 1 : rem === 3 ? 2 : 0);
  var out = new Uint8Array(outLen);
  var op = 0;
  for (i = 0; i < mainCount; i += 4) {
    var n = (vals[i] << 18) | (vals[i + 1] << 12) | (vals[i + 2] << 6) | vals[i + 3];
    out[op++] = (n >>> 16) & 255;
    out[op++] = (n >>> 8) & 255;
    out[op++] = n & 255;
  }
  if (rem === 2) {
    out[op++] = ((vals[mainCount] << 2) | (vals[mainCount + 1] >> 4)) & 255;
  } else if (rem === 3) {
    out[op++] = ((vals[mainCount] << 2) | (vals[mainCount + 1] >> 4)) & 255;
    out[op++] = (((vals[mainCount + 1] & 15) << 4) | (vals[mainCount + 2] >> 2)) & 255;
  }
  return out;
}

function tqAltB64Decode(text) {
  if (!TQ_B64_ALT_REV) TQ_B64_ALT_REV = tqBuildRev(TQ_B64_ALPHABET);
  var s = text instanceof Uint8Array ? text : tqUtf8Encode(String(text == null ? "" : text));
  var vals = [];
  var i;
  for (i = 0; i < s.length; i++) {
    var c = s[i];
    if (c === 32 || c === 10 || c === 13 || c === 9) continue;
    var v = c < 256 ? TQ_B64_ALT_REV[c] : -1;
    if (v >= 0) vals.push(v);
  }
  var mainCount = Math.floor(vals.length / 4) * 4;
  var rem = vals.length - mainCount;
  var outLen = (mainCount / 4) * 3 + (rem === 2 ? 1 : rem === 3 ? 2 : 0);
  var out = new Uint8Array(outLen);
  var op = 0;
  for (i = 0; i < mainCount; i += 4) {
    var n = (vals[i] << 18) | (vals[i + 1] << 12) | (vals[i + 2] << 6) | vals[i + 3];
    out[op++] = (n >>> 16) & 255;
    out[op++] = (n >>> 8) & 255;
    out[op++] = n & 255;
  }
  if (rem === 2) {
    out[op++] = ((vals[mainCount] << 2) | (vals[mainCount + 1] >> 4)) & 255;
  } else if (rem === 3) {
    out[op++] = ((vals[mainCount] << 2) | (vals[mainCount + 1] >> 4)) & 255;
    out[op++] = (((vals[mainCount + 1] & 15) << 4) | (vals[mainCount + 2] >> 2)) & 255;
  }
  return out;
}

function tqAltB64Encode(data) {
  var out = [];
  var i;
  for (i = 0; i < data.length; i += 3) {
    var b0 = data[i];
    var b1 = i + 1 < data.length ? data[i + 1] : 0;
    var b2 = i + 2 < data.length ? data[i + 2] : 0;
    out.push(TQ_B64_ALPHABET.charCodeAt(b0 >> 2));
    out.push(TQ_B64_ALPHABET.charCodeAt(((b0 & 3) << 4) | (b1 >> 4)));
    if (i + 1 < data.length) out.push(TQ_B64_ALPHABET.charCodeAt(((b1 & 15) << 2) | (b2 >> 6)));
    if (i + 2 < data.length) out.push(TQ_B64_ALPHABET.charCodeAt(b2 & 63));
  }
  return new Uint8Array(out);
}

function tqXorCrypt(data, key, decrypt) {
  var out = new Uint8Array(data.length);
  var prev = 0x5a;
  for (var i = 0; i < data.length; i++) {
    var k = key[i & 7] & 255;
    if (decrypt) {
      out[i] = k ^ ((prev + i) & 255) ^ tqRol8(data[i], 5);
      prev = data[i];
    } else {
      out[i] = tqRol8(data[i] ^ ((prev + i) & 255) ^ k, 3);
      prev = out[i];
    }
  }
  return out;
}

function tqRc4Variant(data, key) {
  var s = new Uint8Array(256);
  var i;
  for (i = 0; i < 256; i++) s[i] = (i + 13) & 255;
  var j = 0;
  for (i = 0; i < 256; i++) {
    var si = s[i];
    j = (si + (i ^ 0xaa) + j + (key[i & 15] & 255)) & 255;
    s[i] = s[j];
    s[j] = si;
  }
  var a = 17;
  var b = 34;
  var out = new Uint8Array(data.length);
  for (i = 0; i < data.length; i++) {
    var p = (a + b + 1) & 255;
    var pb = s[p];
    var q = (pb + b) & 255;
    s[p] = s[q];
    s[q] = pb;
    out[i] = s[((s[p] + pb) ^ (key[i & 15] & 255)) & 255] ^ data[i];
    b = (b + pb) & 255;
    a = p;
  }
  return out;
}

function tqPad8(data) {
  var count = 8 - (data.length & 7);
  var out = new Uint8Array(data.length + count);
  out.set(data, 0);
  for (var i = 0; i < count; i++) out[data.length + i] = count;
  return out;
}

function tqStripPad(data) {
  if (data.length === 0 || (data.length & 7) !== 0) {
    throw SourceError("parse_error", "泰圈数据填充无效");
  }
  var count = data[data.length - 1];
  if (count < 1 || count > 8 || count > data.length) {
    throw SourceError("parse_error", "泰圈数据填充无效");
  }
  for (var i = data.length - count; i < data.length; i++) {
    if (data[i] !== count) throw SourceError("parse_error", "泰圈数据填充无效");
  }
  return tqSlice(data, 0, data.length - count);
}

function tqTeaKeys(key) {
  var k = new Uint32Array(4);
  for (var i = 0; i < 4; i++) {
    var o = i * 4;
    k[i] = ((key[o] << 24) | (key[o + 1] << 16) | (key[o + 2] << 8) | key[o + 3]) >>> 0;
  }
  return k;
}

function tqTeaEncryptBlock(v0, v1, k) {
  var delta = 0xb7e15163;
  var sum = 0;
  for (var round = 0; round < 32; round++) {
    sum = (sum + delta) >>> 0;
    v0 = (v0 + ((((k[0] + (v1 << 5)) >>> 0) ^ ((v1 + sum) >>> 0) ^ ((k[1] + (v1 >>> 3)) >>> 0)))) >>> 0;
    v1 = (v1 + ((((k[2] + (v0 << 5)) >>> 0) ^ ((v0 + sum) >>> 0) ^ ((k[3] + (v0 >>> 3)) >>> 0)))) >>> 0;
  }
  return [v0 >>> 0, v1 >>> 0];
}

function tqTeaDecryptBlock(v0, v1, k) {
  var delta = 0xb7e15163;
  var sum = (delta * 32) >>> 0;
  for (var round = 0; round < 32; round++) {
    v1 = (v1 - ((((k[2] + (v0 << 5)) >>> 0) ^ ((v0 + sum) >>> 0) ^ ((k[3] + (v0 >>> 3)) >>> 0)))) >>> 0;
    v0 = (v0 - ((((k[0] + (v1 << 5)) >>> 0) ^ ((v1 + sum) >>> 0) ^ ((k[1] + (v1 >>> 3)) >>> 0)))) >>> 0;
    sum = (sum - delta) >>> 0;
  }
  return [v0 >>> 0, v1 >>> 0];
}

function tqTeaCrypt(data, key, decrypt) {
  var k = tqTeaKeys(key);
  var input = decrypt ? data : tqPad8(data);
  var out = new Uint8Array(input.length);
  for (var off = 0; off < input.length; off += 8) {
    var v0 = ((input[off] << 24) | (input[off + 1] << 16) | (input[off + 2] << 8) | input[off + 3]) >>> 0;
    var v1 = ((input[off + 4] << 24) | (input[off + 5] << 16) | (input[off + 6] << 8) | input[off + 7]) >>> 0;
    var pair = decrypt ? tqTeaDecryptBlock(v0, v1, k) : tqTeaEncryptBlock(v0, v1, k);
    out[off] = (pair[0] >>> 24) & 255;
    out[off + 1] = (pair[0] >>> 16) & 255;
    out[off + 2] = (pair[0] >>> 8) & 255;
    out[off + 3] = pair[0] & 255;
    out[off + 4] = (pair[1] >>> 24) & 255;
    out[off + 5] = (pair[1] >>> 16) & 255;
    out[off + 6] = (pair[1] >>> 8) & 255;
    out[off + 7] = pair[1] & 255;
  }
  return decrypt ? tqStripPad(out) : out;
}

function tqChaChaQuarter(state, a, b, c, d) {
  function rotl(value, bits) {
    return ((value << bits) | (value >>> (32 - bits))) >>> 0;
  }
  state[a] = (state[a] + state[b]) >>> 0;
  state[d] = rotl(state[d] ^ state[a], 15);
  state[c] = (state[c] + state[d]) >>> 0;
  state[b] = rotl(state[b] ^ state[c], 11);
  state[a] = (state[a] + state[b]) >>> 0;
  state[d] = rotl(state[d] ^ state[a], 9);
  state[c] = (state[c] + state[d]) >>> 0;
  state[b] = rotl(state[b] ^ state[c], 6);
}

function tqChaChaBlock(key, counter) {
  var keyLe = new Uint32Array(11);
  for (var i = 0; i < 11; i++) {
    keyLe[i] = (key[i * 4] | (key[i * 4 + 1] << 8) | (key[i * 4 + 2] << 16) | (key[i * 4 + 3] << 24)) >>> 0;
  }
  var state = new Uint32Array(16);
  state[0] = 0x6967416d;
  state[1] = 0x48432063;
  state[2] = 0x61684341;
  state[3] = 0x754f5220;
  for (i = 0; i < 8; i++) state[4 + i] = keyLe[i];
  state[12] = counter >>> 0;
  state[13] = keyLe[8];
  state[14] = keyLe[9];
  state[15] = keyLe[10];
  var working = new Uint32Array(16);
  for (i = 0; i < 16; i++) working[i] = state[i];
  for (var round = 0; round < 10; round++) {
    tqChaChaQuarter(working, 0, 4, 8, 12);
    tqChaChaQuarter(working, 1, 5, 9, 13);
    tqChaChaQuarter(working, 2, 6, 10, 14);
    tqChaChaQuarter(working, 3, 7, 11, 15);
    tqChaChaQuarter(working, 0, 5, 10, 15);
    tqChaChaQuarter(working, 1, 6, 11, 12);
    tqChaChaQuarter(working, 2, 7, 8, 13);
    tqChaChaQuarter(working, 3, 4, 9, 14);
  }
  var out = new Uint8Array(64);
  for (i = 0; i < 16; i++) {
    var word = (working[i] + state[i]) >>> 0;
    out[i * 4] = word & 255;
    out[i * 4 + 1] = (word >>> 8) & 255;
    out[i * 4 + 2] = (word >>> 16) & 255;
    out[i * 4 + 3] = (word >>> 24) & 255;
  }
  return out;
}

function tqChaChaCrypt(data, key) {
  var out = new Uint8Array(data.length);
  var counter = 1;
  var offset = 0;
  while (offset < data.length) {
    var block = tqChaChaBlock(key, counter);
    var take = Math.min(64, data.length - offset);
    for (var i = 0; i < take; i++) out[offset + i] = data[offset + i] ^ block[i];
    offset += take;
    counter++;
  }
  return out;
}

var TQ_BF_BASE = null;

function tqBlowfishTables() {
  if (!TQ_BF_BASE) {
    var raw = tqB64Decode(TQ_BF_TABLE_B64);
    if (raw.length < 4168) throw SourceError("parse_error", "泰圈加密表无效");
    var p = new Uint32Array(18);
    var i;
    for (i = 0; i < 18; i++) {
      p[i] = (raw[i * 4] | (raw[i * 4 + 1] << 8) | (raw[i * 4 + 2] << 16) | (raw[i * 4 + 3] << 24)) >>> 0;
    }
    var boxes = [];
    var offset = 72;
    for (var box = 0; box < 4; box++) {
      var table = new Uint32Array(256);
      for (i = 0; i < 256; i++) {
        table[i] = (raw[offset] | (raw[offset + 1] << 8) | (raw[offset + 2] << 16) | (raw[offset + 3] << 24)) >>> 0;
        offset += 4;
      }
      boxes.push(table);
    }
    TQ_BF_BASE = { p: p, s: boxes };
  }
  return TQ_BF_BASE;
}

function tqBlowfishInit(key) {
  var base = tqBlowfishTables();
  var p = new Uint32Array(18);
  var s = [];
  var i;
  for (i = 0; i < 18; i++) p[i] = base.p[i];
  for (var box = 0; box < 4; box++) {
    var table = new Uint32Array(256);
    for (i = 0; i < 256; i++) table[i] = base.s[box][i];
    s.push(table);
  }
  var keyLength = key.length > 0 ? key.length : 1;
  for (i = 0; i < 18; i++) {
    var word = 0;
    var offset = (4 * i) % keyLength;
    for (var j = 0; j < 4; j++) {
      word = ((word << 8) | (offset + j < key.length ? key[offset + j] : 0)) >>> 0;
    }
    p[i] = (p[i] ^ word) >>> 0;
  }
  var left = 0;
  var right = 0;
  for (i = 0; i < 18; i += 2) {
    var enc = tqBlowfishEncryptPair(left, right, p, s);
    left = enc[0];
    right = enc[1];
    p[i] = left;
    p[i + 1] = right;
  }
  for (box = 0; box < 4; box++) {
    for (i = 0; i < 256; i += 2) {
      var encS = tqBlowfishEncryptPair(left, right, p, s);
      left = encS[0];
      right = encS[1];
      s[box][i] = left;
      s[box][i + 1] = right;
    }
  }
  return { p: p, s: s };
}

function tqBlowfishF(x, s) {
  var a = s[0][(x >>> 24) & 255];
  var b = s[1][(x >>> 16) & 255];
  var c = s[2][(x >>> 8) & 255];
  var d = s[3][x & 255];
  return ((((a + b) >>> 0) ^ c) + d) >>> 0;
}

function tqBlowfishEncryptPair(left, right, p, s) {
  var l = left >>> 0;
  var r = right >>> 0;
  var i;
  for (i = 0; i < 16; i++) {
    l = (l ^ p[i]) >>> 0;
    r = (r ^ tqBlowfishF(l, s)) >>> 0;
    var temp = l;
    l = r;
    r = temp;
  }
  var swap = l;
  l = r;
  r = swap;
  r = (r ^ p[16]) >>> 0;
  l = (l ^ p[17]) >>> 0;
  return [l >>> 0, r >>> 0];
}

function tqBlowfishDecryptPair(left, right, p, s) {
  var l = left >>> 0;
  var r = right >>> 0;
  var i;
  for (i = 17; i > 1; i--) {
    l = (l ^ p[i]) >>> 0;
    r = (r ^ tqBlowfishF(l, s)) >>> 0;
    var temp = l;
    l = r;
    r = temp;
  }
  var swap = l;
  l = r;
  r = swap;
  r = (r ^ p[1]) >>> 0;
  l = (l ^ p[0]) >>> 0;
  return [l >>> 0, r >>> 0];
}

function tqBlowfishCrypt(data, key, decrypt) {
  var context = tqBlowfishInit(key);
  var input = decrypt ? data : tqPad8(data);
  var out = new Uint8Array(input.length);
  for (var off = 0; off < input.length; off += 8) {
    var left = ((input[off] << 24) | (input[off + 1] << 16) | (input[off + 2] << 8) | input[off + 3]) >>> 0;
    var right = ((input[off + 4] << 24) | (input[off + 5] << 16) | (input[off + 6] << 8) | input[off + 7]) >>> 0;
    var pair = decrypt ? tqBlowfishDecryptPair(left, right, context.p, context.s) : tqBlowfishEncryptPair(left, right, context.p, context.s);
    out[off] = (pair[0] >>> 24) & 255;
    out[off + 1] = (pair[0] >>> 16) & 255;
    out[off + 2] = (pair[0] >>> 8) & 255;
    out[off + 3] = pair[0] & 255;
    out[off + 4] = (pair[1] >>> 24) & 255;
    out[off + 5] = (pair[1] >>> 16) & 255;
    out[off + 6] = (pair[1] >>> 8) & 255;
    out[off + 7] = pair[1] & 255;
  }
  return decrypt ? tqStripPad(out) : out;
}

function tqApplyChain(ids, keys, data, decrypt) {
  var out = data;
  var i;
  if (!decrypt) {
    for (i = 0; i < ids.length; i++) {
      var id = ids[i];
      if (id === 0xe4) out = tqXorCrypt(out, keys[i], false);
      else if (id === 0x19) out = tqRc4Variant(out, keys[i]);
      else if (id === 0x82) out = tqAltB64Encode(out);
      else if (id === 0x9a) out = tqTeaCrypt(out, keys[i], false);
      else if (id === 0x3b) out = tqChaChaCrypt(out, keys[i]);
      else if (id === 0x75) out = tqBlowfishCrypt(out, keys[i], false);
    }
    return out;
  }
  for (i = ids.length - 1; i >= 0; i--) {
    var rid = ids[i];
    if (rid === 0xe4) out = tqXorCrypt(out, keys[i], true);
    else if (rid === 0x19) out = tqRc4Variant(out, keys[i]);
    else if (rid === 0x82) out = tqAltB64Decode(out);
    else if (rid === 0x9a) out = tqTeaCrypt(out, keys[i], true);
    else if (rid === 0x3b) out = tqChaChaCrypt(out, keys[i]);
    else if (rid === 0x75) out = tqBlowfishCrypt(out, keys[i], true);
  }
  return out;
}

function tqBe64(value) {
  var out = new Uint8Array(8);
  var v = value;
  for (var i = 7; i >= 0; i--) {
    out[i] = v % 256;
    v = Math.floor(v / 256);
  }
  return out;
}

function tqDeriveCode(secret, now) {
  var slotBytes = tqBe64(Math.floor(now / 3600));
  var digest = tqHmacSha256(secret, slotBytes);
  var n = digest[1] % 3 + 2;
  if (n < 2) n = 2;
  if (n > 8) n = 8;
  var code = [n];
  for (var i = 1; i <= n; i++) {
    if (i > 1) digest = tqHmacSha256(digest, [i - 2]);
    code.push(TQ_ID_LIST[digest[0] % 6]);
  }
  return code;
}

function tqDeriveMask(secret, now) {
  return tqHmacSha256(secret, tqConcat([tqBe64(Math.floor(now / 3600)), tqToBytes(TQ_MASK_DOMAIN)]));
}

function tqV3Encrypt(secret, plain, now, forcedIds) {
  var slot = Math.floor(now / 3600);
  var code = tqDeriveCode(secret, now);
  if (forcedIds && forcedIds.length > 0) {
    if (forcedIds.length > 8) throw SourceError("parse_error", "泰圈加密算法数量无效");
    code = [forcedIds.length];
    for (var c = 0; c < forcedIds.length; c++) code.push(forcedIds[c]);
  }
  var ids = code.slice(1);
  var keys = [];
  var keyBlobParts = [];
  for (var i = 0; i < ids.length; i++) {
    var keyLen = TQ_ALGO_KEYS[ids[i]];
    if (typeof keyLen !== "number") throw SourceError("parse_error", "泰圈加密算法无效");
    var key = tqRandomBytes(keyLen);
    keys.push(key);
    keyBlobParts.push(new Uint8Array([(keyLen >> 8) & 255, keyLen & 255]));
    keyBlobParts.push(key);
  }
  var payload = tqApplyChain(ids, keys, tqToBytes(plain), false);
  var mask = tqDeriveMask(secret, now);
  var obf = code.slice();
  for (var j = 1; j < obf.length; j++) obf[j] = (obf[j] ^ mask[(j - 1) % 32]) & 255;
  var keyBlob = tqConcat(keyBlobParts);
  var header = tqConcat([
    new Uint8Array([3, 0]),
    tqBe64(slot),
    new Uint8Array([obf.length]),
    new Uint8Array(obf),
    new Uint8Array([(keyBlob.length >> 8) & 255, keyBlob.length & 255]),
    keyBlob
  ]);
  var integrity = tqHmacSha256(secret, tqConcat([tqToBytes(TQ_INTEGRITY_DOMAIN), header, payload]));
  return tqConcat([header, payload, integrity]);
}

function tqV3Decrypt(secret, wire) {
  if (!(wire instanceof Uint8Array)) wire = tqToBytes(wire);
  if (wire.length < 45) throw SourceError("parse_error", "泰圈响应长度无效");
  if (wire[0] !== 3) throw SourceError("parse_error", "泰圈响应版本无效");
  var flag = wire[1];
  var slot = 0;
  for (var s = 2; s < 10; s++) slot = slot * 256 + wire[s];
  var nowGuess = slot * 3600;
  var expected = tqHmacSha256(secret, tqConcat([tqBe64(slot), tqToBytes(TQ_MASK_DOMAIN)]));
  var payload = tqSlice(wire, 0, wire.length - 32);
  var integrity = tqSlice(wire, payload.length, wire.length);
  var mac = tqHmacSha256(secret, tqConcat([tqToBytes(TQ_INTEGRITY_DOMAIN), payload]));
  var diff = 0;
  for (var m = 0; m < 32; m++) diff |= (mac[m] ^ integrity[m]);
  if (diff !== 0) throw SourceError("parse_error", "泰圈响应校验失败");

  var codeLen = payload[10];
  if (codeLen < 1 || codeLen > 16) throw SourceError("parse_error", "泰圈响应算法码无效");
  var obf = tqSlice(payload, 11, 11 + codeLen);
  var mask = expected;
  var code = new Array(codeLen);
  code[0] = obf[0];
  for (var c = 1; c < codeLen; c++) code[c] = (obf[c] ^ mask[(c - 1) % 32]) & 255;
  var ids = code.slice(1);
  var kerOffset = 11 + codeLen;
  if (kerOffset + 2 > payload.length) throw SourceError("parse_error", "泰圈响应密钥长度无效");
  var keyBlobLen = (payload[kerOffset] << 8) | payload[kerOffset + 1];
  var keyStart = kerOffset + 2;
  if (keyStart + keyBlobLen > payload.length) throw SourceError("parse_error", "泰圈响应密钥数据无效");
  var keys = [];
  var pos = keyStart;
  for (var i = 0; i < ids.length; i++) {
    if (pos + 2 > keyStart + keyBlobLen) throw SourceError("parse_error", "泰圈响应密钥数据无效");
    var keyLen = (payload[pos] << 8) | payload[pos + 1];
    pos += 2;
    if (pos + keyLen > keyStart + keyBlobLen) throw SourceError("parse_error", "泰圈响应密钥数据无效");
    keys.push(tqSlice(payload, pos, pos + keyLen));
    pos += keyLen;
  }
  var body = tqSlice(payload, keyStart + keyBlobLen, payload.length);
  var plain;
  if (flag === 0) {
    plain = tqApplyChain(ids, keys, body, true);
  } else {
    if (body.length < 16) throw SourceError("parse_error", "泰圈分块响应无效");
    if (!(body[0] === 0x45 && body[1] === 0x43 && body[2] === 0x53 && body[3] === 0x4d)) {
      throw SourceError("parse_error", "泰圈分块响应头无效");
    }
    var chunkCount = ((body[8] << 24) | (body[9] << 16) | (body[10] << 8) | body[11]) >>> 0;
    var chunkFirst = ((body[12] << 24) | (body[13] << 16) | (body[14] << 8) | body[15]) >>> 0;
    if (chunkCount > 100000) throw SourceError("parse_error", "泰圈分块数量无效");
    var chunkPayload = tqSlice(body, 16, body.length);
    var count = chunkCount > 0 ? chunkCount : 1;
    var chunks = [];
    var offset = 0;
    var chunkLen = chunkFirst;
    for (var k = 0; k < count; k++) {
      if (k > 0) {
        if (offset + 4 > chunkPayload.length) throw SourceError("parse_error", "泰圈分块响应长度无效");
        chunkLen = ((chunkPayload[offset] << 24) | (chunkPayload[offset + 1] << 16) | (chunkPayload[offset + 2] << 8) | chunkPayload[offset + 3]) >>> 0;
        offset += 4;
      }
      if (offset + chunkLen > chunkPayload.length) throw SourceError("parse_error", "泰圈分块响应长度无效");
      chunks.push(tqApplyChain(ids, keys, tqSlice(chunkPayload, offset, offset + chunkLen), true));
      offset += chunkLen;
    }
    plain = tqConcat(chunks);
  }
  return tqUtf8Decode(plain).replace(/\u0000+$/g, "");
}

function tqDeviceId() {
  var stored = "";
  try {
    stored = String(cookie.get(TQ_DEVICE_COOKIE) || "");
  } catch (failure) {
    stored = "";
  }
  if (/^[0-9a-fA-F]{64}$/.test(stored)) return stored.toLowerCase();
  var created = tqRandomHex(64);
  try {
    cookie.set(TQ_DEVICE_COOKIE, created);
  } catch (setFailure) {
    // A volatile device id still lets this request complete.
  }
  return created;
}

function tqSign(deviceId) {
  var kid = /^[0-9a-f]{64}$/.test(deviceId) ? deviceId : tqRandomHex(64);
  return tqHex(tqHmacSha256(TQ_MASTER_SECRET, tqToBytes("device:" + kid)));
}

function tqApi(pathKey, body, extraHeaders) {
  var path = TQ_ROUTES[pathKey];
  if (!path) throw SourceError("parse_error", "泰圈接口名称无效");
  var deviceId = tqDeviceId();
  var secret = tqSign(deviceId);
  var now = Math.floor(host.now() / 1000);
  var bodyText = JSON.stringify(body == null ? {} : body);
  var payload = null;
  if (pathKey === "resolve.exchange") {
    var forced = [0x19, 0x9a];
    payload = tqV3Encrypt(secret, bodyText, now, forced);
  } else {
    payload = tqV3Encrypt(secret, bodyText, now);
  }
  var lastError = null;
  for (var h = 0; h < TQ_API_HOSTS.length; h++) {
    var ts = String(host.now());
    var nonce = tqRandomHex(32);
    var signature = tqMd5Hex(ts + nonce + TQ_APP_ID + TQ_SIGN_SECRET);
    var headers = {
      "Content-Type": "application/octet-stream",
      "Accept": "application/json",
      "X-App-Id": TQ_APP_ID,
      "X-Platform": "android",
      "X-Timestamp": ts,
      "X-Nonce": nonce,
      "X-Signature": signature,
      "X-Device-Id": deviceId,
      "X-Encrypted": "esdk-v3",
      "User-Agent": "Myuko Ktor Client"
    };
    if (extraHeaders) {
      for (var hk in extraHeaders) {
        if (Object.prototype.hasOwnProperty.call(extraHeaders, hk)) headers[hk] = extraHeaders[hk];
      }
    }
    var url = "https://" + TQ_API_HOSTS[h] + path;
    var hostError = null;
    var res = null;
    try {
      res = request({ method: "POST", url: url, headers: headers, body: payload, timeoutMs: 20000, responseType: "base64" });
    } catch (requestError) {
      hostError = requestError;
    }
    if (hostError) {
      lastError = hostError;
      if (hostError.code === "forbidden_host") throw hostError;
      continue;
    }
    var status = res && typeof res.status === "number" ? res.status : 0;
    if (status !== 200) {
      lastError = SourceError(status === 401 || status === 403 ? "auth_required" : status === 429 ? "rate_limited" : "upstream_changed", "泰圈接口返回 HTTP " + status);
      continue;
    }
    var rawText = String(res && res.body != null ? res.body : "");
    var trimmedRaw = tqTrim(rawText);
    var wire = null;
    if (trimmedRaw.length > 0 && trimmedRaw.charAt(0) === "{") {
      wire = tqUtf8Encode(rawText);
    } else {
      wire = tqB64Decode(trimmedRaw);
    }
    if (wire.length === 0) {
      lastError = SourceError("upstream_changed", "泰圈返回了空响应");
      continue;
    }
    var plainText;
    if (wire[0] === 0x7b) {
      plainText = tqTrim(tqUtf8Decode(wire));
    } else {
      try {
        plainText = tqTrim(tqV3Decrypt(secret, wire));
      } catch (decryptError) {
        lastError = decryptError;
        continue;
      }
    }
    var decoded;
    try {
      decoded = JSON.parse(plainText);
    } catch (parseError) {
      lastError = SourceError("parse_error", "泰圈接口返回的数据格式无效");
      continue;
    }
    if (!tqIsRecord(decoded)) {
      lastError = SourceError("parse_error", "泰圈接口返回的数据格式无效");
      continue;
    }
    var code = tqInt(decoded.code, -1);
    if (code !== 200) {
      var message = tqStr(decoded.msg) || tqStr(decoded.message) || "上游返回错误码 " + (decoded.code == null ? "未知" : String(decoded.code));
      message = tqCut(message, 120);
      if (code === 401 || code === 403) throw SourceError("auth_required", message);
      if (code === 429 || status === 429) throw SourceError("rate_limited", message);
      throw SourceError("upstream_changed", "泰圈接口错误：" + message);
    }
    return decoded;
  }
  if (lastError) throw lastError;
  throw SourceError("network_error", "泰圈接口请求失败");
}

function tqCollectTags(value) {
  var tags = [];
  function add(item) {
    var text = tqTrim(item);
    if (text === "" || text.length > 48 || tags.length >= 16 || tags.indexOf(text) >= 0) return;
    tags.push(text);
  }
  if (typeof value === "string") {
    var parts = value.split(/[,/，、]/);
    for (var i = 0; i < parts.length; i++) add(parts[i]);
  } else if (Array.isArray(value)) {
    for (var j = 0; j < value.length; j++) {
      var entry = value[j];
      if (typeof entry === "string" || typeof entry === "number") {
        add(entry);
      } else if (tqIsRecord(entry)) {
        add(tqStr(entry.name) || tqStr(entry.title) || tqStr(entry.label));
      }
    }
  }
  return tags;
}

function tqDramaVideo(video) {
  if (!tqIsRecord(video)) {
    throw SourceError("parse_error", "泰圈返回的剧集信息不完整");
  }
  var id = tqStr(video.id);
  var title = tqStr(video.title) || tqStr(video.name);
  if (!tqValidId(id) || title === "") {
    throw SourceError("parse_error", "泰圈返回的剧集信息不完整");
  }
  var drama = { dramaId: id, title: tqCut(title, 256) };
  var description = tqCut(tqStr(video.description) || tqStr(video.subTitle), 12000);
  if (description !== "") drama.description = description;
  var cover = tqHttpUrl(video.coverUrl || video.cover);
  if (cover !== "") drama.cover = cover;
  var episodes = tqPositiveInt(video.currentEpisodes) || tqPositiveInt(video.totalEpisodes);
  if (episodes > 0 && episodes <= 100000) drama.episodes = episodes;
  var categoryName = tqStr(video.categoryName);
  if (categoryName !== "") drama.categoryName = tqCut(categoryName, 64);
  var tags = tqCollectTags(video.categories);
  if (tags.length > 0) drama.tags = tags;
  var badge = tqStr(video.subTitle) || tqStr(video.score);
  if (badge !== "") drama.badge = tqCut(badge, 32);
  return drama;
}

function tqPageResult(videos, page, totalPages, hasMore) {
  var items = [];
  var seen = {};
  for (var i = 0; i < videos.length; i++) {
    var drama = tqDramaVideo(videos[i]);
    if (seen[drama.dramaId]) {
      throw SourceError("upstream_changed", "泰圈列表包含重复剧集，请重试");
    }
    seen[drama.dramaId] = true;
    items.push(drama);
  }
  return {
    items: items,
    page: page,
    totalPages: totalPages,
    hasMore: !!hasMore
  };
}

function tqPlayerCode(video) {
  if (tqIsRecord(video) && Array.isArray(video.player) && tqIsRecord(video.player[0])) {
    var playerCode = tqStr(video.player[0].playerCode);
    if (playerCode !== "") return playerCode;
  }
  var name = tqStr(video && video.playerName);
  if (/^[A-Za-z][A-Za-z0-9]*$/.test(name)) return name;
  return "Taimi";
}

function tqQualityRank(value) {
  var text = tqTrim(value);
  if (text === "") return 0;
  var match = /(\d{3,4})\s*P/i.exec(text);
  if (match) return parseInt(match[1], 10);
  var upper = text.toUpperCase();
  if (upper.indexOf("8K") >= 0) return 4320;
  if (upper.indexOf("4K") >= 0) return 2160;
  if (upper.indexOf("2K") >= 0) return 1440;
  var digits = /(\d{3,4})/.exec(text);
  return digits ? parseInt(digits[1], 10) : 0;
}

function tqQualityOfItem(item) {
  if (tqIsRecord(item)) {
    var q = tqStr(item.quality);
    if (q === "") q = tqStr(item.name);
    if (q === "") q = tqStr(item.label);
    if (q === "") q = tqStr(item.definition);
    return q;
  }
  if (typeof item === "string" || typeof item === "number") return tqStr(item);
  return "";
}

function tqChooseQuality(rawQualities, requestedRank) {
  var chosen = "";
  var i;
  if (requestedRank > 0) {
    for (i = 0; i < rawQualities.length; i++) {
      var q = tqQualityOfItem(rawQualities[i]);
      if (q !== "" && tqQualityRank(q) === requestedRank) {
        chosen = q;
        break;
      }
    }
  }
  if (chosen === "") {
    for (i = 0; i < rawQualities.length; i++) {
      var item = rawQualities[i];
      if (tqIsRecord(item)) {
        var itemQuality = tqStr(item.quality);
        if (itemQuality === "") continue;
        if (item.isDefault === true || i === 0) chosen = itemQuality;
        if (item.isDefault === true) break;
      } else if (typeof item === "string" && tqTrim(item) !== "") {
        if (i === 0) chosen = tqTrim(item);
      }
    }
  }
  return chosen !== "" ? chosen : "720p";
}

function tqQualityNumbers(rawQualities) {
  var numbers = [];
  for (var i = 0; i < rawQualities.length; i++) {
    var rank = tqQualityRank(tqQualityOfItem(rawQualities[i]));
    if (rank > 0 && numbers.indexOf(rank) < 0) numbers.push(rank);
  }
  return numbers;
}

function tqAdInfo() {
  var info = { signature: "", adToken: "" };
  try {
    var sig = tqApi("ad.getSignature", {
      slotCode: TQ_AD_SLOT_CODE,
      slotId: TQ_AD_SLOT_ID,
      adSessionId: tqRandomHex(16)
    });
    if (tqIsRecord(sig.data)) info.signature = tqStr(sig.data.signature);
  } catch (sigError) {
    info.signature = "";
  }
  var nonce = "";
  try {
    var cfg = tqApi("ad.getConfig", {
      placementId: TQ_AD_SLOT_ID,
      slotCode: TQ_AD_SLOT_CODE,
      isVertical: true
    });
    if (tqIsRecord(cfg.data)) nonce = tqStr(cfg.data.nonce);
  } catch (cfgError) {
    nonce = "";
  }
  if (nonce !== "") {
    try {
      var claim = tqApi("ad.claimReward", {
        nonce: nonce,
        slotCode: TQ_AD_SLOT_CODE,
        taskCode: null
      });
      if (tqIsRecord(claim.data)) info.adToken = tqStr(claim.data.adToken);
    } catch (claimError) {
      info.adToken = "";
    }
  }
  return info;
}

function tqParseChapter(params) {
  var drama = params && params.drama ? params.drama : {};
  var chapter = params && params.chapter ? params.chapter : {};
  var videoId = tqStr(drama.dramaId);
  if (!tqValidId(videoId)) {
    throw SourceError("parse_error", "泰圈播放分集信息无效，请刷新详情");
  }
  var number = tqPositiveInt(chapter.number);
  var code = "";
  var chapterId = tqStr(chapter.id);
  if (chapterId !== "") {
    var parts = chapterId.split(":");
    if (parts.length >= 3) {
      if (!tqValidId(parts[0]) || parts[0] !== videoId) {
        throw SourceError("parse_error", "泰圈播放分集信息无效，请刷新详情");
      }
      number = tqPositiveInt(parts[1]);
      try {
        code = decodeURIComponent(parts.slice(2).join(":"));
      } catch (decodeError) {
        code = parts.slice(2).join(":");
      }
    } else if (parts.length === 2) {
      if (!tqValidId(parts[0]) || parts[0] !== videoId) {
        throw SourceError("parse_error", "泰圈播放分集信息无效，请刷新详情");
      }
      number = tqPositiveInt(parts[1]);
    } else if (parts.length === 1) {
      var parsedNumber = tqPositiveInt(parts[0]);
      if (parsedNumber > 0 && number <= 0) number = parsedNumber;
    }
  }
  if (number <= 0 || number > 100000) {
    throw SourceError("parse_error", "泰圈播放分集编号无效");
  }
  if (code.length > 64) code = code.slice(0, 64);
  return { videoId: videoId, number: number, code: code };
}

function tqFormatOfPath(url, fallback) {
  var path = tqUrlPath(url).toLowerCase();
  if (/\.mp4$/.test(path)) return "mp4";
  if (/\.(m3u8|hls)$/.test(path)) return "hls";
  return fallback;
}

defineSource({
  categories: function () {
    var out = [];
    for (var i = 0; i < TQ_CATEGORIES.length; i++) {
      out.push({ id: TQ_CATEGORIES[i].id, name: TQ_CATEGORIES[i].name });
    }
    return out;
  },

  list: function (params) {
    var p = params || {};
    var page = tqInt(p.page, 1);
    if (page < 1 || page > 100000) {
      throw SourceError("parse_error", "泰圈目录页码无效");
    }
    var categoryId = tqStr(p.category) || "99";
    if (!tqValidId(categoryId)) {
      throw SourceError("parse_error", "泰圈内容分类无效");
    }
    var decoded = tqApi("home.recommend", {
      categoryId: categoryId,
      tags: [],
      pageIndex: page,
      pageSize: 20
    });
    var data = tqIsRecord(decoded.data) ? decoded.data : {};
    var feed = data.guessYouLike;
    if (!tqIsRecord(feed) || !Array.isArray(feed.videos)) {
      throw SourceError("upstream_changed", "泰圈推荐数据格式无效");
    }
    if (feed.videos.length > 1000) {
      throw SourceError("upstream_changed", "泰圈推荐列表格式无效");
    }
    var hasMore = feed.hasMore === true;
    return tqPageResult(feed.videos, page, hasMore ? page + 1 : page, hasMore);
  },

  search: function (params) {
    var p = params || {};
    var page = tqInt(p.page, 1);
    if (page < 1 || page > 100000) {
      throw SourceError("parse_error", "泰圈搜索页码无效");
    }
    var query = tqTrim(p.query);
    if (query.length > 256) {
      throw SourceError("parse_error", "泰圈搜索关键词过长");
    }
    if (query === "") {
      return { items: [], page: page, totalPages: page, hasMore: false };
    }
    var decoded = tqApi("search.videos", {
      keyword: query,
      pageIndex: page,
      pageSize: 20
    });
    var data = tqIsRecord(decoded.data) ? decoded.data : {};
    if (!Array.isArray(data.videos)) {
      throw SourceError("upstream_changed", "泰圈搜索数据格式无效");
    }
    if (data.videos.length > 1000) {
      throw SourceError("upstream_changed", "泰圈搜索列表格式无效");
    }
    var hasMore = false;
    var totalPages = page;
    if (tqIsRecord(data.pageinfo)) {
      var pageIndex = tqInt(data.pageinfo.pageIndex, page);
      var pages = tqInt(data.pageinfo.pages, 0);
      if (pages >= 0 && pages <= 100000) {
        hasMore = pageIndex < pages;
        totalPages = pages > 0 ? pages : page;
      }
    }
    return tqPageResult(data.videos, page, totalPages, hasMore);
  },

  detail: function (params) {
    var p = params || {};
    var videoId = tqTrim(p.id);
    if (!tqValidId(videoId)) {
      throw SourceError("parse_error", "泰圈剧集 ID 无效");
    }
    var decoded = tqApi("video.detail", { videoId: videoId });
    var data = tqIsRecord(decoded.data) ? decoded.data : {};
    var video = data.video;
    if (!tqIsRecord(video)) {
      throw SourceError("not_found", "泰圈未找到该剧集");
    }
    var drama = tqDramaVideo(video);
    if (drama.dramaId !== videoId) {
      throw SourceError("upstream_changed", "泰圈详情与请求剧集不符");
    }
    var code = tqPlayerCode(video);
    var epDecoded = tqApi("resolve.episodes", { videoId: videoId, code: code });
    var epData = tqIsRecord(epDecoded.data) ? epDecoded.data : {};
    if (!Array.isArray(epData.episodes) || epData.episodes.length > 10000) {
      throw SourceError("upstream_changed", "泰圈分集目录格式无效");
    }
    var chapters = [];
    for (var i = 0; i < epData.episodes.length; i++) {
      var episode = epData.episodes[i];
      if (!tqIsRecord(episode)) {
        throw SourceError("upstream_changed", "泰圈分集数据无效");
      }
      var number = tqInt(episode.episodeNum, 1);
      if (number < 1 || number > 100000) {
        throw SourceError("upstream_changed", "泰圈分集编号无效");
      }
      var epCode = tqStr(episode.code) || code;
      if (epCode.length > 64) epCode = epCode.slice(0, 64);
      var title = tqStr(episode.displayName) || tqStr(episode.episodeName);
      if (title === "") title = "第 " + number + " 集";
      chapters.push({
        id: videoId + ":" + number + ":" + encodeURIComponent(epCode),
        title: tqCut(title, 128),
        number: number
      });
    }
    if (chapters.length > 0 && !(drama.episodes > 0)) drama.episodes = chapters.length;
    return { drama: drama, chapters: chapters };
  },

  resolve: function (params) {
    var p = params || {};
    var info = tqParseChapter(p);
    var qDecoded = tqApi("resolve.qualities", {
      videoId: info.videoId,
      code: info.code,
      episodeNum: info.number,
      caps: TQ_CAPS
    });
    var qData = tqIsRecord(qDecoded.data) ? qDecoded.data : {};
    var exchangeToken = tqStr(qData.exchangeToken);
    if (exchangeToken === "") {
      throw SourceError("upstream_changed", "泰圈取流令牌缺失");
    }
    var rawQualities = Array.isArray(qData.qualities) ? qData.qualities : [];
    var chosenQuality = tqChooseQuality(rawQualities, tqQualityRank(p.quality));
    var ad = tqAdInfo();
    var exchangeParams = {
      videoId: info.videoId,
      code: info.code,
      episodeNum: info.number,
      quality: chosenQuality,
      exchangeToken: exchangeToken,
      adToken: ad.adToken !== "" ? ad.adToken : null,
      caps: TQ_CAPS
    };
    var exchangeHeaders = ad.signature !== "" ? { "X-Ad-Signature": ad.signature } : null;
    var exDecoded = tqApi("resolve.exchange", exchangeParams, exchangeHeaders);
    var exData = tqIsRecord(exDecoded.data) ? exDecoded.data : {};
    var result = { url: "", format: "hls", quality: 0, qualities: [] };
    var finalRank = tqQualityRank(tqStr(exData.quality) || chosenQuality);
    if (finalRank > 0) result.quality = finalRank;
    var qualityNumbers = tqQualityNumbers(rawQualities);
    if (qualityNumbers.length > 0) result.qualities = qualityNumbers;
    else if (finalRank > 0) result.qualities = [finalRank];

    var playUrl = tqStr(exData.playUrl);
    if (playUrl !== "") {
      var directUrl = tqHttpUrl(playUrl);
      if (directUrl === "") throw SourceError("parse_error", "泰圈播放地址无效");
      result.url = directUrl;
      result.format = tqFormatOfPath(directUrl, "hls");
      return result;
    }
    if (tqIsRecord(exData.playlist) && Array.isArray(exData.playlist.segments) && exData.playlist.segments.length > 0) {
      var segments = exData.playlist.segments;
      var firstUrl = tqIsRecord(segments[0]) ? tqHttpUrl(segments[0].url) : "";
      if (firstUrl === "") throw SourceError("parse_error", "泰圈播放分片地址无效");
      var segmentPath = tqUrlPath(firstUrl);
      if (segments.length === 1 && /\.(m3u8|mp4)$/i.test(segmentPath)) {
        result.url = firstUrl;
        result.format = /\.m3u8$/i.test(segmentPath) ? "hls" : "mp4";
        return result;
      }
      throw SourceError("unsupported", "泰圈上游仅返回加密分片列表，当前接口无法合成播放列表");
    }
    throw SourceError("upstream_changed", "泰圈未返回可播放地址");
  }
});
