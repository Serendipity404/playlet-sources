var API_ROOTS = [
  "https://jinguoduanju.app/api/v1",
  "https://jgdj.app/api/v1",
  "https://play.jinguoduanju.app/api/v1"
];
var SITE_ORIGIN = "https://jinguoduanju.app";
var UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
var TOKEN_KEY = "jg_access_token";
var DEVICE_KEY = "jg_device_id";
var BASE_KEY = "jg_api_base";
var PAGE_SIZE = 24;
var LIST_TTL = 600;

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function textOf(value) {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

function pickText(row, keys) {
  if (!isObject(row)) return "";
  for (var i = 0; i < keys.length; i++) {
    var v = textOf(row[keys[i]]).trim();
    if (v !== "") return v;
  }
  return "";
}

function numericId(value) {
  var s = textOf(value).trim();
  return /^[1-9][0-9]{0,17}$/.test(s) ? s : "";
}

function originOf(base) {
  var cleaned = String(base || "");
  var pos = cleaned.indexOf("/api/v1");
  if (pos > 0) return cleaned.slice(0, pos);
  var mark = cleaned.indexOf("://");
  if (mark < 0) return SITE_ORIGIN;
  var slash = cleaned.indexOf("/", mark + 3);
  return slash < 0 ? cleaned : cleaned.slice(0, slash);
}

function makeUuid() {
  try {
    if (typeof crypto.uuid === "function") {
      var u = String(crypto.uuid());
      if (u.length >= 8) return u;
    }
  } catch (e) {}
  var seed = Date.now().toString(16) + Math.floor(Math.random() * 0xffffffff).toString(16);
  while (seed.length < 32) seed += Math.floor(Math.random() * 16).toString(16);
  seed = seed.slice(0, 32);
  return seed.slice(0, 8) + "-" + seed.slice(8, 12) + "-4" + seed.slice(13, 16) + "-" + seed.slice(16, 20) + "-" + seed.slice(20, 32);
}

function deviceId() {
  var saved = cache.get(DEVICE_KEY);
  if (saved && /^[A-Za-z0-9-]{8,64}$/.test(String(saved))) return String(saved);
  var id = makeUuid();
  cache.set(DEVICE_KEY, id, 0);
  return id;
}

function validToken(token) {
  var s = textOf(token);
  return s.length > 0 && s.length <= 8192 && !/[\u0000-\u0020\u007f]/.test(s);
}

function encodeQuery(params) {
  var list = [];
  var keys = Object.keys(params).sort();
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    var v = params[k];
    if (v === undefined || v === null || v === "") continue;
    list.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(v)).replace(/%20/g, "+"));
  }
  return list.join("&");
}

function errorText(payload) {
  if (!isObject(payload)) return "";
  return pickText(payload, ["message", "msg", "tip", "error"]);
}

function unwrap(payload) {
  if (Array.isArray(payload)) return payload;
  if (!isObject(payload)) throw SourceError("parse_error", "禁果短剧返回的数据格式无效");
  var code = payload.code;
  if (typeof code === "number" && code !== 0 && code !== 200) {
    var msg0 = errorText(payload);
    throw SourceError("upstream_changed", msg0 !== "" ? "禁果短剧接口返回失败：" + msg0 : "禁果短剧接口返回异常");
  }
  if (typeof code === "string" && code !== "" && code !== "0" && code !== "200" && code !== "ok" && code !== "OK") {
    var msg1 = errorText(payload);
    throw SourceError("upstream_changed", msg1 !== "" ? "禁果短剧接口返回失败：" + msg1 : "禁果短剧接口返回异常");
  }
  if (Object.prototype.hasOwnProperty.call(payload, "data") && payload.data !== null && payload.data !== undefined) {
    return payload.data;
  }
  return payload;
}

function looksBlocked(status, body) {
  if (status === 403 || status === 503) {
    var head = String(body || "").slice(0, 4000);
    if (/Just a moment|cf-chl|challenge-platform|Attention Required|Cloudflare/i.test(head)) return true;
  }
  return false;
}

function authExpiredError() {
  var err = SourceError("auth_required", "禁果短剧访问授权已失效，请重试");
  err.authExpired = true;
  return err;
}

function tryBase(base, method, route, query, body, token) {
  var address = String(base).replace(/\/+$/, "") + route;
  var queryString = query ? encodeQuery(query) : "";
  if (queryString !== "") address += "?" + queryString;
  var origin = originOf(base);
  var headers = {
    "User-Agent": UA,
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "zh-CN,zh;q=0.9",
    "Referer": origin + "/",
    "Origin": origin
  };
  if (body !== "") headers["Content-Type"] = "application/json";
  if (token !== "") headers["Authorization"] = "Bearer " + token;
  var res;
  try {
    res = http.request({ method: method, url: address, headers: headers, body: body, timeoutMs: 15000 });
  } catch (e) {
    if (e && e.code === "forbidden_host") throw e;
    return { networkError: e };
  }
  var bodyText = String(res.body || "");
  if (looksBlocked(res.status, bodyText)) {
    throw SourceError("blocked", "禁果短剧触发了站点风控，请稍后重试");
  }
  if (res.status === 401) {
    throw authExpiredError();
  }
  if (res.status === 404) {
    throw SourceError("not_found", "禁果短剧内容不存在或已下架");
  }
  if (res.status === 429) {
    throw SourceError("rate_limited", "禁果短剧请求过于频繁，请稍后再试");
  }
  if (res.status < 200 || res.status >= 300) {
    var parsedError = null;
    try { parsedError = JSON.parse(bodyText); } catch (e2) {}
    var detail = errorText(parsedError);
    if (detail === "") detail = "HTTP " + res.status;
    throw SourceError("upstream_changed", "禁果短剧接口返回失败：" + detail);
  }
  var parsed;
  try {
    parsed = JSON.parse(bodyText);
  } catch (e3) {
    throw SourceError("parse_error", "禁果短剧返回的数据格式无效");
  }
  return { value: unwrap(parsed) };
}

function baseCandidates() {
  var out = [];
  var cached = cache.get(BASE_KEY);
  if (cached && typeof cached === "string") out.push(cached);
  for (var i = 0; i < API_ROOTS.length; i++) {
    if (out.indexOf(API_ROOTS[i]) < 0) out.push(API_ROOTS[i]);
  }
  return out;
}

function callApi(method, route, query, body, token) {
  var bases = baseCandidates();
  var lastErr = null;
  for (var i = 0; i < bases.length; i++) {
    try {
      var out = tryBase(bases[i], method, route, query, body, token);
      if (out && out.networkError) {
        lastErr = out.networkError;
        continue;
      }
      cache.set(BASE_KEY, bases[i], 0);
      return out.value;
    } catch (e) {
      if (e && (e.authExpired || e.code === "blocked" || e.code === "forbidden_host")) throw e;
      lastErr = e;
      if (e && (e.code === "not_found" || e.code === "rate_limited" || e.code === "parse_error")) throw e;
    }
  }
  if (lastErr) throw lastErr;
  throw SourceError("network_error", "禁果短剧线路暂不可用，请稍后重试");
}

function accessToken() {
  var cached = cache.get(TOKEN_KEY);
  if (cached && validToken(cached)) return String(cached);
  var payload = JSON.stringify({
    attributionToken: "",
    channelCode: "",
    deviceId: "h5:" + deviceId()
  });
  var res = callApi("POST", "/auth/device", null, payload, "");
  var token = pickText(res, ["token"]);
  if (token === "" && isObject(res) && isObject(res.data)) token = pickText(res.data, ["token"]);
  if (!validToken(token)) throw SourceError("auth_required", "禁果短剧未返回有效的访问授权");
  cache.set(TOKEN_KEY, token, 0);
  return token;
}

function apiGet(route, query) {
  for (var attempt = 0; attempt < 2; attempt++) {
    var token = accessToken();
    try {
      return callApi("GET", route, query, "", token);
    } catch (e) {
      if (attempt === 0 && e && e.authExpired) {
        cache.delete(TOKEN_KEY);
        continue;
      }
      throw e;
    }
  }
  throw authExpiredError();
}

function categoryParts(category) {
  var raw = textOf(category).trim();
  if (raw === "" || raw === "home" || raw === "heat") return { kind: raw === "" ? "home" : raw, id: "" };
  var sep = raw.indexOf(":");
  if (sep < 0) return null;
  var kind = raw.slice(0, sep);
  var id = numericId(raw.slice(sep + 1));
  if ((kind !== "nav" && kind !== "tag") || id === "") return null;
  return { kind: kind, id: id };
}

function coverUrl(row, origin) {
  var raw = row.coverUrl;
  if (isObject(raw)) raw = raw.url || raw.src || raw.contentUrl;
  if (raw === undefined || raw === null || raw === "") raw = row.cover;
  if (isObject(raw)) raw = raw.url || raw.src || raw.contentUrl;
  var s = textOf(raw).trim();
  if (s === "") return "";
  try {
    var resolved = absoluteURL(origin + "/", s);
    return /^https?:\/\//i.test(resolved) ? resolved : "";
  } catch (e) {
    return "";
  }
}

function mapDrama(row, origin) {
  if (!isObject(row)) return null;
  var id = numericId(row.id);
  var title = pickText(row, ["title", "name"]);
  if (id === "" || title === "") return null;
  var tags = [];
  if (Array.isArray(row.tags)) {
    for (var i = 0; i < row.tags.length && tags.length < 32; i++) {
      var tag = textOf(row.tags[i]).trim();
      if (tag !== "" && tag.length <= 24 && tags.indexOf(tag) < 0) tags.push(tag);
    }
  }
  var description = pickText(row, ["description", "subtitle", "intro"]);
  if (description.length > 2000) description = description.slice(0, 2000);
  var episodes = toInt(row.episodeCount, 0);
  if (episodes < 0) episodes = 0;
  var drama = {
    dramaId: id,
    title: title.slice(0, 512),
    cover: coverUrl(row, origin),
    description: description,
    categoryName: tags.length > 0 ? tags[0] : "短剧",
    tags: tags
  };
  if (episodes > 0) drama.episodes = episodes;
  if (isObject(row)) {
    var heat = textOf(row.heat).trim();
    if (heat !== "") drama.badge = "热度 " + heat;
  }
  return drama;
}

function rowsFrom(value) {
  if (Array.isArray(value)) return value;
  if (isObject(value)) {
    var keys = ["dramas", "list", "items", "records"];
    for (var i = 0; i < keys.length; i++) {
      if (Array.isArray(value[keys[i]])) return value[keys[i]];
    }
  }
  throw SourceError("parse_error", "禁果短剧目录格式无效");
}

function catalogQuery(category) {
  var parts = categoryParts(category);
  if (!parts) throw SourceError("parse_error", "禁果短剧分类参数无效");
  var query = { sort: "latest" };
  if (parts.kind === "home") {
    query.displayArea = "HOME_FEED";
  } else if (parts.kind === "heat") {
    query.sort = "heat";
  } else if (parts.kind === "nav") {
    query.navigationId = parts.id;
  } else if (parts.kind === "tag") {
    query.tags = parts.id;
  }
  return query;
}

function fetchCatalog(category) {
  var origin = originOf(cache.get(BASE_KEY) || API_ROOTS[0]);
  var cacheKey = "jg_catalog:" + category;
  if (category !== "search") {
    var stored = cache.get(cacheKey);
    if (stored && typeof stored === "string") {
      try {
        var parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {}
    }
  }
  var rows = rowsFrom(apiGet("/dramas", catalogQuery(category)));
  var items = [];
  var seen = {};
  for (var i = 0; i < rows.length; i++) {
    var drama = mapDrama(rows[i], origin);
    if (!drama || seen[drama.dramaId]) continue;
    seen[drama.dramaId] = true;
    items.push(drama);
  }
  if (category !== "search") cache.set(cacheKey, JSON.stringify(items), LIST_TTL);
  return items;
}

function pageSlice(items, page, totalPages) {
  var p = page && page > 0 ? page : 1;
  var start = (p - 1) * PAGE_SIZE;
  var slice = start >= items.length ? [] : items.slice(start, start + PAGE_SIZE);
  var hasMore = start + slice.length < items.length;
  var pages = totalPages || (items.length > 0 ? Math.ceil(items.length / PAGE_SIZE) : 1);
  return { items: slice, page: p, totalPages: pages, hasMore: hasMore };
}

function searchCatalog(query) {
  var q = textOf(query).trim();
  if (q === "") throw SourceError("parse_error", "禁果短剧搜索关键词不能为空");
  var origin = originOf(cache.get(BASE_KEY) || API_ROOTS[0]);
  var rows = rowsFrom(apiGet("/dramas", { sort: "latest", q: q }));
  var items = [];
  var seen = {};
  for (var i = 0; i < rows.length; i++) {
    var drama = mapDrama(rows[i], origin);
    if (!drama || seen[drama.dramaId]) continue;
    seen[drama.dramaId] = true;
    items.push(drama);
  }
  return items;
}

function mapChapter(row, index, seenIds, seenNumbers) {
  if (!isObject(row)) throw SourceError("parse_error", "禁果短剧分集编号无效或重复，请刷新详情");
  var id = numericId(row.id);
  var number = toInt(row.number, 0);
  if (id === "" || number < 1 || seenIds[id] || seenNumbers[String(number)]) {
    throw SourceError("parse_error", "禁果短剧分集编号无效或重复，请刷新详情");
  }
  seenIds[id] = true;
  seenNumbers[String(number)] = true;
  var title = pickText(row, ["title", "name"]);
  if (title === "") title = "第" + number + "集";
  return { id: id, title: title.slice(0, 256), number: number };
}

defineSource({
  categories: function () {
    var nav = apiGet("/top-navigation", null);
    var filters = null;
    try {
      filters = apiGet("/filter-config", null);
    } catch (e) {
      filters = null;
    }
    if (!Array.isArray(nav)) throw SourceError("parse_error", "禁果短剧分类数据格式无效");
    var out = [
      { id: "home", name: "推荐" },
      { id: "heat", name: "热度" }
    ];
    var seenIds = { home: true, heat: true };
    var seenNames = { "推荐": true, "热度": true, "全部": true };
    function add(id, name) {
      name = textOf(name).trim();
      if (out.length >= 64 || name === "" || name.length > 24) return;
      if (seenIds[id] || seenNames[name]) return;
      seenIds[id] = true;
      seenNames[name] = true;
      out.push({ id: id, name: name });
    }
    for (var i = 0; i < nav.length; i++) {
      var row = nav[i];
      if (!isObject(row)) continue;
      if (row.active === false || row.valid === false) continue;
      if (String(textOf(row.targetType)).toUpperCase() === "SYSTEM") continue;
      var navId = numericId(row.id);
      if (navId === "") continue;
      add("nav:" + navId, pickText(row, ["frontendName", "name"]));
    }
    if (Array.isArray(filters)) {
      for (var g = 0; g < filters.length; g++) {
        var group = filters[g];
        if (!isObject(group)) continue;
        if (group.active === false || group.frontendVisible === false) continue;
        var tags = Array.isArray(group.tags) ? group.tags : [];
        for (var t = 0; t < tags.length; t++) {
          var tag = tags[t];
          if (!isObject(tag)) continue;
          if (tag.active === false || tag.frontendVisible === false) continue;
          var tagId = numericId(tag.id);
          if (tagId === "") continue;
          add("tag:" + tagId, pickText(tag, ["name"]));
        }
      }
    }
    return out;
  },

  list: function (params) {
    params = isObject(params) ? params : {};
    var category = textOf(params.category).trim();
    if (category === "") category = "home";
    if (categoryParts(category) === null) throw SourceError("parse_error", "禁果短剧分类参数无效");
    var page = toInt(params.page, 1);
    if (page < 1) page = 1;
    var items = fetchCatalog(category);
    return pageSlice(items, page);
  },

  search: function (params) {
    params = isObject(params) ? params : {};
    var page = toInt(params.page, 1);
    if (page < 1) page = 1;
    var items = searchCatalog(params.query);
    return pageSlice(items, page);
  },

  detail: function (params) {
    params = isObject(params) ? params : {};
    var id = numericId(params.id);
    if (id === "") throw SourceError("parse_error", "禁果短剧剧集 ID 无效");
    var payload = apiGet("/dramas/" + encodeURIComponent(id), null);
    var object = isObject(payload) ? payload : {};
    var row = isObject(object.drama) ? object.drama : object;
    if (isObject(object) && textOf(object.description).trim() !== "" && pickText(row, ["description", "subtitle"]) === "") {
      row = JSON.parse(JSON.stringify(row));
      row.description = object.description;
    }
    var origin = originOf(cache.get(BASE_KEY) || API_ROOTS[0]);
    var drama = mapDrama(row, origin);
    if (!drama) throw SourceError("parse_error", "禁果短剧剧集资料不完整");
    if (numericId(row.id) !== "" && numericId(row.id) !== id) {
      throw SourceError("parse_error", "禁果短剧详情与请求剧集不符");
    }
    var episodeRows = Array.isArray(object.episodes) ? object.episodes : null;
    if (!episodeRows) throw SourceError("parse_error", "禁果短剧分集目录格式无效");
    var chapters = [];
    var seenIds = {};
    var seenNumbers = {};
    for (var i = 0; i < episodeRows.length; i++) {
      chapters.push(mapChapter(episodeRows[i], i, seenIds, seenNumbers));
    }
    if (chapters.length > 0) {
      if (!drama.episodes || chapters.length > drama.episodes) drama.episodes = chapters.length;
    }
    return { drama: drama, chapters: chapters };
  },

  resolve: function (params) {
    params = isObject(params) ? params : {};
    var chapter = isObject(params.chapter) ? params.chapter : {};
    var episodeId = numericId(chapter.id);
    if (episodeId === "") throw SourceError("parse_error", "禁果短剧播放分集信息无效，请刷新详情");
    var payload = apiGet("/episodes/" + encodeURIComponent(episodeId) + "/play", null);
    var row = isObject(payload) ? payload : {};
    var echoed = pickText(row, ["episodeId", "id"]);
    if (echoed !== "" && echoed !== episodeId) {
      throw SourceError("parse_error", "禁果短剧返回的播放地址与请求分集不符");
    }
    if (isObject(row.allowance) && row.allowance.allowed === false) {
      throw SourceError("auth_required", "禁果短剧该集需要会员或解锁后才能播放");
    }
    var raw = pickText(row, ["videoUrl", "url", "playUrl"]);
    if (raw === "") {
      throw SourceError("parse_error", "禁果短剧未提供该集播放地址，请确认是否需要会员或解锁");
    }
    raw = decodeEntities(raw).replace(/\\\//g, "/").trim();
    var origin = originOf(cache.get(BASE_KEY) || API_ROOTS[0]);
    var address = raw;
    try {
      address = absoluteURL(origin + "/", raw);
    } catch (e) {
      throw SourceError("parse_error", "禁果短剧未提供可播放地址");
    }
    if (!/^https?:\/\//i.test(address) || !/\.(m3u8|mp4)(\?|$)/i.test(address)) {
      throw SourceError("parse_error", "禁果短剧未提供可播放地址");
    }
    var format = /\.m3u8(\?|$)/i.test(address) ? "hls" : "mp4";
    return {
      url: address,
      headers: {
        "Referer": origin + "/",
        "User-Agent": UA
      },
      format: format
    };
  }
});
