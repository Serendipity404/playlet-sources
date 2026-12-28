var MOBILE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
var ENTRY_SITES = [
  "https://attract.wgssxzmb.cc",
  "https://as.wgssxzmb.cc",
  "https://anyway.wgssxzmb.cc",
  "https://analyze.wgssxzmb.cc"
];
var TRANSIT_ORIGIN = "https://ygdj32.com";
var ACCESS_KEY = "yeguo_access_v3";
var ACCESS_TTL = 43200;
var FILTER_NAMES = ["theme", "setting", "background", "time", "recommend"];
var ID_PATTERN = /^[1-9][0-9]{0,17}$/;

function errorText(value) {
  if (value === null || value === undefined) {
    return "";
  }
  return String(value).trim();
}

function firstValue() {
  for (var i = 0; i < arguments.length; i++) {
    var text = errorText(arguments[i]);
    if (text !== "") {
      return text;
    }
  }
  return "";
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function originOf(raw) {
  var match = String(raw || "").trim().match(/^(https?):\/\/([a-z0-9][a-z0-9.-]{1,250})(?::\d{1,5})?$/i);
  if (!match) {
    return "";
  }
  var hostName = match[2].toLowerCase();
  if (hostName.indexOf(".") < 0 || /[^a-z0-9.-]/.test(hostName)) {
    return "";
  }
  return match[1].toLowerCase() + "://" + hostName;
}

function hostNameOf(origin) {
  var match = String(origin || "").match(/^https?:\/\/([^\/]+)/i);
  return match ? match[1].toLowerCase() : "";
}

function allowDynamic(rawOrigin) {
  var hostName = hostNameOf(rawOrigin);
  if (hostName === "") {
    return;
  }
  try {
    host.allowHost(hostName);
  } catch (ignore) {
  }
}

function siteRequest(url, headers) {
  var requestHeaders = {
    "User-Agent": MOBILE_UA,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7",
    "Accept-Language": "zh-CN,zh;q=0.9"
  };
  if (headers) {
    var keys = Object.keys(headers);
    for (var i = 0; i < keys.length; i++) {
      requestHeaders[keys[i]] = headers[keys[i]];
    }
  }
  return http.request({
    method: "GET",
    url: url,
    headers: requestHeaders,
    timeoutMs: 20000
  });
}

function assertUsable(res, what) {
  var body = String(res.body || "");
  if (res.status === 403 || res.status === 503 || /Just a moment|cf-chl|challenge-platform|Attention Required/i.test(body)) {
    throw SourceError("blocked", "野果" + what + "被人机验证拦截，请稍后重试");
  }
  if (res.status === 404) {
    throw SourceError("not_found", "野果" + what + "不存在");
  }
  if (res.status >= 400) {
    throw SourceError("upstream_changed", "野果" + what + "返回异常状态 " + res.status);
  }
  return body;
}

function transitLines() {
  var found = [];
  var add = function (raw) {
    var origin = originOf(String(raw || "").replace(/\\\//g, "/"));
    if (origin !== "" && origin !== TRANSIT_ORIGIN && found.indexOf(origin) < 0) {
      found.push(origin);
    }
  };
  try {
    var res = siteRequest(TRANSIT_ORIGIN + "/", {
      "Referer": TRANSIT_ORIGIN + "/"
    });
    var body = assertUsable(res, "入口页");
    var arrayPattern = /var\s+(?:lineAry|backupLine)\s*=\s*(\[[^\]]{0,4000}\])/g;
    var arrayMatch;
    while ((arrayMatch = arrayPattern.exec(body)) !== null) {
      var list;
      try {
        list = JSON.parse(arrayMatch[1]);
      } catch (ignore) {
        list = [];
      }
      if (Array.isArray(list)) {
        for (var i = 0; i < list.length; i++) {
          add(list[i]);
        }
      }
    }
  } catch (ignore) {
  }
  return found;
}

function resolveRelative(base, ref) {
  var value = String(ref || "").trim();
  if (value === "") {
    return "";
  }
  if (/^https?:\/\//i.test(value)) {
    return value;
  }
  if (value.indexOf("//") === 0) {
    return "https:" + value;
  }
  try {
    return joinURL(base, value);
  } catch (ignore) {
    return "";
  }
}

function moduleBase(entryUrl) {
  var cut = entryUrl.lastIndexOf("/");
  return cut >= 0 ? entryUrl.slice(0, cut + 1) : entryUrl + "/";
}

function discoverAt(origin) {
  var pageRes = siteRequest(origin + "/", {
    "Referer": origin + "/"
  });
  var page = assertUsable(pageRes, "站点页面");
  var entryRef = "";
  var moduleMatch = page.match(/<script[^>]*type=["']module["'][^>]*src=["']([^"']+)["']/i);
  if (moduleMatch) {
    entryRef = moduleMatch[1];
  }
  if (entryRef === "") {
    var importMatch = page.match(/"#entry"\s*:\s*"([^"]+)"/);
    if (importMatch) {
      entryRef = importMatch[1];
    }
  }
  if (entryRef === "") {
    throw SourceError("upstream_changed", "野果页面缺少入口脚本");
  }
  var entryUrl = resolveRelative(origin + "/", entryRef);
  if (!/^https?:\/\//i.test(entryUrl)) {
    throw SourceError("upstream_changed", "野果入口脚本地址无效");
  }
  if (entryUrl.indexOf(origin + "/") !== 0) {
    allowDynamic(entryUrl);
  }
  var entryBody = assertUsable(siteRequest(entryUrl, {
    "Referer": origin + "/"
  }), "入口脚本");
  var apiBase = "";
  var urlPattern = /https?:\/\/[a-z0-9][a-z0-9.-]{1,200}\/api\.php/ig;
  var configPattern = /\b(version|mode|padding|key|iv|sign_key)\s*:\s*(?:[A-Za-z_$][A-Za-z0-9_$]*\(\s*)?["'`]([^"'`\\\r\n]{1,512})["'`]/g;

  function rawBytes(value) {
    var text = String(value || "");
    if (text.indexOf("_") > 0 && /^\d+(?:_\d+)+$/.test(text)) {
      var pieces = text.split("_");
      var out = "";
      for (var p = 0; p < pieces.length; p++) {
        var code = parseInt(pieces[p], 10);
        if (!(code >= 0 && code <= 255)) {
          return "";
        }
        out += String.fromCharCode(code);
      }
      return out;
    }
    for (var c = 0; c < text.length; c++) {
      if (text.charCodeAt(c) > 255) {
        return "";
      }
    }
    return text;
  }

  function validKeyLength(value) {
    var length = rawBytes(value).length;
    return length === 16 || length === 24 || length === 32;
  }

  function scanBundle(bundle) {
    if (apiBase === "") {
      var urlMatch = bundle.match(urlPattern);
      if (urlMatch && urlMatch.length > 0) {
        apiBase = urlMatch[0];
      }
    }
    var found = {};
    configPattern.lastIndex = 0;
    var fieldMatch;
    while ((fieldMatch = configPattern.exec(bundle)) !== null) {
      var fieldName = fieldMatch[1];
      if (!found[fieldName]) {
        found[fieldName] = [];
      }
      found[fieldName].push(fieldMatch[2]);
      if (fieldName === "key" && found.key.length === 1 && !validKeyLength(fieldMatch[2])) {
        found.key = [];
      }
    }
    if (!found.version || found.version.indexOf("v0") < 0 || !found.mode || found.mode.indexOf("CBC") < 0 || !found.padding || found.padding.indexOf("Pkcs7") < 0) {
      return null;
    }
    var keyValue = "";
    var ivValue = "";
    var signValue = "";
    var keys = found.key || [];
    var ivs = found.iv || [];
    var signs = found.sign_key || [];
    for (var k = 0; k < keys.length && keyValue === ""; k++) {
      if (validKeyLength(keys[k])) {
        keyValue = keys[k];
      }
    }
    for (var v = 0; v < ivs.length && ivValue === ""; v++) {
      if (rawBytes(ivs[v]).length === 16) {
        ivValue = ivs[v];
      }
    }
    for (var s = 0; s < signs.length && signValue === ""; s++) {
      var signLength = rawBytes(signs[s]).length;
      if (signLength >= 1 && signLength <= 128) {
        signValue = signs[s];
      }
    }
    if (keyValue === "" || ivValue === "" || signValue === "") {
      return null;
    }
    return {
      key: rawBytes(keyValue),
      iv: rawBytes(ivValue),
      sign_key: rawBytes(signValue)
    };
  }

  var fields = scanBundle(entryBody);
  if (fields === null) {
    var seen = {};
    var importPattern = /["'](?:\.\/|\/)([A-Za-z0-9_.-]{1,120}\.js)["']/g;
    var imports = [];
    var importMatch;
    while ((importMatch = importPattern.exec(entryBody)) !== null && imports.length < 24) {
      var name = importMatch[1];
      if (!seen[name]) {
        seen[name] = true;
        imports.push(name);
      }
    }
    var baseDir = moduleBase(entryUrl);
    for (var i = 0; i < imports.length && fields === null; i++) {
      var chunkUrl = resolveRelative(baseDir, imports[i]);
      if (!/^https?:\/\//i.test(chunkUrl)) {
        continue;
      }
      try {
        var chunkRes = siteRequest(chunkUrl, {
          "Referer": origin + "/"
        });
        if (chunkRes.status === 200 && chunkRes.body) {
          fields = scanBundle(String(chunkRes.body));
        }
      } catch (ignore) {
      }
    }
  }
  if (apiBase === "") {
    apiBase = origin + "/api.php";
  }
  apiBase = apiBase.replace(/\/+$/, "");
  allowDynamic(apiBase);

  if (fields === null) {
    throw SourceError("upstream_changed", "野果接口加密配置无效");
  }
  var key = fields.key;
  var iv = fields.iv;
  var signKey = fields.sign_key;
  if (key.length < 16 || (key.length !== 16 && key.length !== 24 && key.length !== 32) || iv.length !== 16 || signKey.length < 1 || signKey.length > 128) {
    throw SourceError("upstream_changed", "野果接口加密参数无效");
  }
  var guest = "";
  try {
    guest = crypto.randomHex(32);
  } catch (ignore) {
    guest = "";
  }
  if (!guest || guest.length < 16) {
    var alphabet = "0123456789abcdef";
    var seed = String(new Date().getTime()) + ":" + String(Math.random());
    var mixed = 7;
    for (var g = 0; g < 32; g++) {
      mixed = (mixed * 131 + seed.charCodeAt(g % seed.length) + g * 17) % 2147483647;
      guest += alphabet.charAt(mixed % 16);
    }
  }
  return {
    base: apiBase,
    site: origin,
    key: key,
    iv: iv,
    signKey: signKey,
    guest: guest
  };
}

function remember(access) {
  try {
    cache.set(ACCESS_KEY, JSON.stringify(access), ACCESS_TTL);
  } catch (ignore) {
  }
}

function currentAccess() {
  var cached;
  try {
    cached = cache.get(ACCESS_KEY);
  } catch (ignore) {
    cached = null;
  }
  if (cached) {
    try {
      var parsed = JSON.parse(cached);
      if (isObject(parsed) && typeof parsed.base === "string" && parsed.base !== "") {
        return parsed;
      }
    } catch (ignore) {
    }
  }
  var lastFailure = null;
  function attemptSites(list) {
    for (var k = 0; k < list.length; k++) {
      var origin = originOf(list[k]);
      if (origin === "") {
        continue;
      }
      allowDynamic(origin);
      try {
        var access = discoverAt(origin);
        remember(access);
        return access;
      } catch (err) {
        lastFailure = err;
      }
    }
    return null;
  }
  var found = attemptSites(ENTRY_SITES);
  if (found !== null) {
    return found;
  }
  var lines = transitLines();
  found = attemptSites(lines.slice(0, 8));
  if (found !== null) {
    return found;
  }
  if (lastFailure) {
    throw lastFailure;
  }
  throw SourceError("network_error", "野果线路暂时不可用，请稍后重试");
}

function currentSite() {
  try {
    var cached = cache.get(ACCESS_KEY);
    if (cached) {
      var parsed = JSON.parse(cached);
      if (isObject(parsed) && parsed.site) {
        return parsed.site;
      }
    }
  } catch (ignore) {
  }
  return ENTRY_SITES[0];
}

function sortKeys(map) {
  var keys = Object.keys(map);
  keys.sort();
  return keys;
}

function encodeForm(map) {
  var keys = sortKeys(map);
  var parts = [];
  for (var i = 0; i < keys.length; i++) {
    var key = keys[i];
    var value = map[key];
    var text = value === null || value === undefined ? "" : String(value);
    var encoded = encodeURIComponent(text)
      .replace(/[!'()*]/g, function (ch) {
        return "%" + ch.charCodeAt(0).toString(16).toUpperCase();
      })
      .replace(/%20/g, "+");
    parts.push(encodeURIComponent(key) + "=" + encoded);
  }
  return parts.join("&");
}

function envelopeSignature(envelope, signKey) {
  var keys = sortKeys(envelope);
  var parts = [];
  for (var i = 0; i < keys.length; i++) {
    var name = keys[i];
    if (name === "sign" || name === "_ver") {
      continue;
    }
    var value = envelope[name];
    if (value === null || value === undefined) {
      continue;
    }
    var type = typeof value;
    var text;
    if (type === "string") {
      text = value;
    } else if (type === "number" || type === "boolean") {
      text = String(value);
    } else {
      return "";
    }
    if (name === "data") {
      text = text.replace(/ /g, "+");
    }
    parts.push(name + "=" + text);
  }
  var joined = parts.join("&") + signKey;
  return crypto.md5(crypto.sha256(joined));
}

function decodeEnvelope(body, access) {
  var envelope;
  try {
    envelope = JSON.parse(body);
  } catch (ignore) {
    return null;
  }
  if (!isObject(envelope)) {
    return null;
  }
  var signature = errorText(envelope.sign);
  if (signature !== "") {
    var expected = envelopeSignature(envelope, access.signKey);
    if (expected === "" || expected.toLowerCase() !== signature.toLowerCase()) {
      return null;
    }
  }
  if (typeof envelope.data === "string") {
    var cipherText = envelope.data.trim().replace(/ /g, "+");
    var plain = "";
    try {
      plain = crypto.aesDecrypt(access.key, access.iv, cipherText, "cbc");
    } catch (ignore) {
      plain = "";
    }
    if (plain === "") {
      return null;
    }
    var decoded;
    try {
      decoded = JSON.parse(plain);
    } catch (ignore) {
      return null;
    }
    if (!isObject(decoded)) {
      return null;
    }
    envelope.data = decoded;
  }
  return envelope;
}

function apiCall(route, values) {
  for (var attempt = 0; attempt < 2; attempt++) {
    var access = currentAccess();
    var params = {
      bundleId: "com.pwa.mater",
      version: "1.3.2",
      oauth_type: "web",
      language: "zh",
      via: "pwa",
      oauth_id: access.guest,
      trace_id: access.guest,
      token: ""
    };
    if (values) {
      var extraKeys = Object.keys(values);
      for (var i = 0; i < extraKeys.length; i++) {
        params[extraKeys[i]] = values[extraKeys[i]];
      }
    }
    var method = route === "/api/home/contentOptions" ? "GET" : "POST";
    var url = access.base + route;
    var headers = {
      "User-Agent": MOBILE_UA,
      "Accept": "application/json, text/plain, */*",
      "Origin": access.site,
      "Referer": access.site + "/"
    };
    var body = "";
    if (method === "GET") {
      url += "?" + encodeForm(params);
    } else {
      headers["Content-Type"] = "application/x-www-form-urlencoded";
      body = encodeForm(params);
    }
    var res;
    try {
      res = http.request({
        method: method,
        url: url,
        headers: headers,
        body: body,
        timeoutMs: 20000
      });
    } catch (err) {
      throw err;
    }
    if (res.status === 403) {
      throw SourceError("blocked", "野果接口访问被拒绝，请稍后重试");
    }
    if (res.status === 404) {
      throw SourceError("upstream_changed", "野果接口地址已失效");
    }
    if (res.status >= 400) {
      throw SourceError("upstream_changed", "野果接口返回异常状态 " + res.status);
    }
    var payload = decodeEnvelope(String(res.body || ""), access);
    if (payload === null) {
      if (attempt === 0) {
        try {
          cache.delete(ACCESS_KEY);
        } catch (ignore) {
        }
        continue;
      }
      throw SourceError("parse_error", "野果接口响应校验或解码失败，请稍后重试");
    }
    var status = errorText(payload.status);
    if (status !== "1") {
      if (status === "-1") {
        throw SourceError("auth_required", "野果当前内容需要授权，暂时无法访问");
      }
      var message = firstValue(payload.msg, payload.message);
      throw SourceError("upstream_changed", "野果请求未完成：" + (message !== "" ? message.slice(0, 120) : "请稍后重试"));
    }
    if (!isObject(payload.data)) {
      throw SourceError("parse_error", "野果返回的数据格式无效");
    }
    return payload.data;
  }
  throw SourceError("parse_error", "野果接口响应校验或解码失败，请稍后重试");
}

function absoluteMedia(base, ref) {
  var value = String(ref || "").trim();
  if (value === "") {
    return "";
  }
  var resolved = resolveRelative(base, value);
  if (!/^https?:\/\//i.test(resolved)) {
    return "";
  }
  return resolved.replace(/\\\//g, "/");
}

function imageFrom(value) {
  if (typeof value === "string") {
    return value.trim();
  }
  if (Array.isArray(value)) {
    for (var i = 0; i < value.length; i++) {
      var found = imageFrom(value[i]);
      if (found !== "") {
        return found;
      }
    }
  } else if (isObject(value)) {
    var keys = ["url", "src", "cover", "image", "pic"];
    for (var k = 0; k < keys.length; k++) {
      var url = imageFrom(value[keys[k]]);
      if (url !== "") {
        return url;
      }
    }
  }
  return "";
}

function toInteger(value) {
  var text = errorText(value);
  if (!/^[+-]?\d+$/.test(text)) {
    return 0;
  }
  var number = parseInt(text, 10);
  return isNaN(number) || number < 0 || number > 100000000 ? 0 : number;
}

function truthyFlag(value) {
  if (value === true || value === 1) {
    return true;
  }
  var text = errorText(value).toLowerCase();
  return text === "1" || text === "true";
}

function rowToDrama(row, site) {
  var id = firstValue(row.video_id, row.id);
  var title = firstValue(row.title, row.name);
  if (!ID_PATTERN.test(id) || title === "") {
    return null;
  }
  var episodes = 0;
  var countKeys = ["episode_count", "episodes", "total_serial"];
  for (var i = 0; i < countKeys.length; i++) {
    var raw = row[countKeys[i]];
    var candidate = Array.isArray(raw) ? raw.length : toInteger(raw);
    if (candidate > episodes) {
      episodes = candidate;
    }
  }
  var tags = [];
  if (Array.isArray(row.tags)) {
    for (var t = 0; t < row.tags.length && tags.length < 16; t++) {
      if (typeof row.tags[t] === "string" && row.tags[t].trim() !== "") {
        var tag = row.tags[t].trim();
        if (tags.indexOf(tag) < 0) {
          tags.push(tag);
        }
      }
    }
  }
  var coverPath = imageFrom(row.cover);
  var cover = coverPath !== "" ? absoluteMedia(site + "/", coverPath) : "";
  var drama = {
    dramaId: id,
    title: title.slice(0, 256)
  };
  if (episodes > 0) {
    drama.episodes = episodes;
  }
  var description = firstValue(row.description, row.desc);
  if (description !== "") {
    drama.description = description.slice(0, 6000);
  }
  drama.categoryName = "短剧";
  if (tags.length > 0) {
    drama.tags = tags;
  }
  var serial = errorText(row.serialize_status);
  if (serial === "1") {
    drama.badge = "连载中";
  } else if (serial === "2") {
    drama.badge = "已完结";
  }
  if (cover !== "") {
    drama.cover = cover;
  }
  return drama;
}

function parseCategory(raw) {
  var category = errorText(raw);
  if (category === "") {
    return null;
  }
  var separator = category.indexOf(":");
  if (separator <= 0) {
    throw SourceError("unsupported", "野果分类参数无效");
  }
  var field = category.slice(0, separator);
  var value = category.slice(separator + 1);
  if (FILTER_NAMES.indexOf(field) < 0 || !ID_PATTERN.test(value)) {
    throw SourceError("unsupported", "野果分类参数无效");
  }
  return { field: field, value: value };
}

function buildPage(data, requestedPage, rows) {
  var page = requestedPage;
  var limitValue = toInteger(data.limit);
  var limit = limitValue > 0 ? limitValue : rows.length;
  if (limit <= 0) {
    limit = 20;
  }
  var total = toInteger(data.total);
  var hasMore;
  if (data.has_more !== undefined && data.has_more !== null) {
    hasMore = truthyFlag(data.has_more);
  } else if (total > 0) {
    hasMore = page * limit < total;
  } else {
    hasMore = rows.length >= limit && rows.length > 0;
  }
  var totalPages;
  if (total > 0) {
    totalPages = Math.ceil(total / limit);
  } else {
    totalPages = hasMore ? page + 1 : page;
  }
  if (totalPages < page) {
    totalPages = page;
  }
  var site = currentSite();
  var items = [];
  var used = {};
  for (var i = 0; i < rows.length; i++) {
    if (!isObject(rows[i])) {
      continue;
    }
    var drama = rowToDrama(rows[i], site);
    if (drama !== null && !used[drama.dramaId]) {
      used[drama.dramaId] = true;
      items.push(drama);
    }
  }
  if (rows.length > 0 && items.length === 0) {
    throw SourceError("parse_error", "野果目录数据格式无效");
  }
  return {
    items: items,
    page: page,
    totalPages: totalPages,
    hasMore: hasMore && items.length > 0
  };
}

function normalizePage(raw) {
  var page = toInteger(raw);
  return page >= 1 && page <= 1000000 ? page : 1;
}

function formatOf(url) {
  if (/\.m3u8(?:$|[?#])/i.test(url)) {
    return "hls";
  }
  if (/\.mp4(?:$|[?#])/i.test(url)) {
    return "mp4";
  }
  return "";
}

function qualityOf(resolution) {
  var parts = errorText(resolution).toLowerCase().split("x");
  if (parts.length !== 2) {
    return 0;
  }
  var width = toInteger(parts[0]);
  var height = toInteger(parts[1]);
  if (width < 1 || height < 1) {
    return 0;
  }
  return Math.min(width, height);
}

function playReferer(site, dramaId, number) {
  var base = site + "/drama/video/" + dramaId + "/";
  if (number > 1) {
    base += "ep-" + number + "/";
  }
  return base;
}

defineSource({
  categories: function () {
    var data = apiCall("/api/home/contentOptions", null);
    var filters = data.video_filter;
    if (!isObject(filters)) {
      throw SourceError("parse_error", "野果分类数据格式无效");
    }
    var categories = [];
    var seen = {};
    for (var f = 0; f < FILTER_NAMES.length; f++) {
      var field = FILTER_NAMES[f];
      var filter = filters[field];
      var options = isObject(filter) && Array.isArray(filter.list) ? filter.list : [];
      for (var i = 0; i < options.length && i < 300; i++) {
        var row = isObject(options[i]) ? options[i] : {};
        var value = errorText(row.value);
        var name = errorText(row.name);
        if (value === "0" || !ID_PATTERN.test(value) || name === "") {
          continue;
        }
        var id = field + ":" + value;
        if (seen[id]) {
          continue;
        }
        seen[id] = true;
        categories.push({ id: id, name: name.slice(0, 48) });
      }
    }
    if (categories.length === 0) {
      throw SourceError("parse_error", "野果暂未返回分类");
    }
    return categories;
  },

  list: function (params) {
    params = params || {};
    var page = normalizePage(params.page);
    var category = parseCategory(params.category);
    var values = { page: String(page), limit: "20" };
    if (category !== null) {
      values[category.field] = category.value;
    }
    var data = apiCall("/api/theater/exploreList", values);
    var rows = data.list;
    if (!Array.isArray(rows)) {
      throw SourceError("parse_error", "野果目录格式无效");
    }
    return buildPage(data, page, rows);
  },

  search: function (params) {
    params = params || {};
    var keyword = errorText(params.query);
    if (keyword === "") {
      throw SourceError("unsupported", "请输入搜索关键词");
    }
    var page = normalizePage(params.page);
    var data = apiCall("/api/search/result", {
      keyword: keyword.slice(0, 120),
      tab: "video",
      page: String(page),
      limit: "20"
    });
    var rows = data.list;
    if (!Array.isArray(rows)) {
      throw SourceError("parse_error", "野果搜索数据格式无效");
    }
    return buildPage(data, page, rows);
  },

  detail: function (params) {
    params = params || {};
    var id = errorText(params.id);
    if (!ID_PATTERN.test(id)) {
      throw SourceError("unsupported", "野果剧集 ID 无效");
    }
    var data = apiCall("/api/playlet/detail", {
      video_id: id,
      id: id,
      episode_id: "0",
      related_limit: "0"
    });
    var site = currentSite();
    var drama = rowToDrama(data, site);
    if (drama === null || drama.dramaId !== id) {
      throw SourceError("parse_error", "野果详情与请求剧集不符");
    }
    var episodes = data.episodes;
    if (!Array.isArray(episodes)) {
      throw SourceError("parse_error", "野果分集目录格式无效");
    }
    var chapters = [];
    var usedId = {};
    var usedNumber = {};
    for (var i = 0; i < episodes.length && i < 10000; i++) {
      var item = isObject(episodes[i]) ? episodes[i] : {};
      if (truthyFlag(item.is_adv)) {
        continue;
      }
      var epId = errorText(item.id);
      var number = toInteger(item.sort);
      if (number < 1) {
        number = i + 1;
      }
      if (!ID_PATTERN.test(epId) || usedId[epId] || usedNumber[number]) {
        continue;
      }
      usedId[epId] = true;
      usedNumber[number] = true;
      var title = firstValue(item.title, "第 " + number + " 集");
      chapters.push({
        id: epId,
        title: title.slice(0, 200),
        number: number,
        pageUrl: playReferer(site, id, number)
      });
    }
    chapters.sort(function (a, b) {
      return a.number - b.number;
    });
    return { drama: drama, chapters: chapters };
  },

  resolve: function (params) {
    params = params || {};
    var drama = isObject(params.drama) ? params.drama : {};
    var chapter = isObject(params.chapter) ? params.chapter : {};
    var dramaId = firstValue(drama.dramaId, drama.sourceId);
    var episodeId = errorText(chapter.id);
    if (!ID_PATTERN.test(dramaId) || !ID_PATTERN.test(episodeId)) {
      throw SourceError("unsupported", "野果播放分集信息无效，请刷新详情");
    }
    var data = apiCall("/api/playlet/play", {
      playlet_id: dramaId,
      video_id: dramaId,
      episode_id: episodeId
    });
    var returnedPlaylet = errorText(data.playlet_id);
    if (returnedPlaylet !== "" && returnedPlaylet !== dramaId) {
      throw SourceError("parse_error", "野果返回的播放地址与请求剧集不符");
    }
    var returnedEpisode = errorText(data.id);
    if (returnedEpisode !== "" && returnedEpisode !== episodeId) {
      throw SourceError("parse_error", "野果返回的播放地址与请求分集不符");
    }
    if (truthyFlag(data.is_adv)) {
      throw SourceError("upstream_changed", "野果未返回该集正片，请稍后重试");
    }
    var site = currentSite();
    var number = toInteger(data.episode_sort);
    if (number < 1) {
      number = toInteger(chapter.number);
    }
    if (number < 1) {
      number = 1;
    }
    var referer = playReferer(site, dramaId, number);
    var quality = qualityOf(data.resolution);
    var urls = [firstValue(data.video_url), firstValue(data.video_url_h265)];
    var routes = [];
    var seenUrl = {};
    for (var i = 0; i < urls.length; i++) {
      if (urls[i] === "") {
        continue;
      }
      var playUrl = absoluteMedia(referer, urls[i]);
      if (playUrl === "" || seenUrl[playUrl]) {
        continue;
      }
      seenUrl[playUrl] = true;
      var route = {
        url: playUrl,
        headers: {
          "User-Agent": MOBILE_UA,
          "Referer": referer
        }
      };
      var format = formatOf(playUrl);
      if (format !== "") {
        route.format = format;
      }
      if (quality > 0) {
        route.quality = quality;
      }
      routes.push(route);
    }
    if (routes.length === 0) {
      throw SourceError("upstream_changed", "野果未提供该集播放地址，请稍后重试或确认站源权限");
    }
    var wanted = toInteger(params.quality);
    var selected = routes[0];
    if (wanted > 0) {
      for (var r = 0; r < routes.length; r++) {
        if (routes[r].quality === wanted) {
          selected = routes[r];
          break;
        }
      }
    }
    var result = {
      url: selected.url,
      headers: selected.headers
    };
    if (selected.format) {
      result.format = selected.format;
    }
    if (selected.quality) {
      result.quality = selected.quality;
    }
    if (routes.length > 1) {
      result.routes = routes;
      var qualities = [];
      for (var q = 0; q < routes.length; q++) {
        if (routes[q].quality && qualities.indexOf(routes[q].quality) < 0) {
          qualities.push(routes[q].quality);
        }
      }
      if (qualities.length > 1) {
        result.qualities = qualities.sort(function (a, b) {
          return b - a;
        });
      }
    }
    return result;
  }
});
