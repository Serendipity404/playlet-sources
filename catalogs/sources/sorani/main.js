var SITE = "https://www.sorani.net";
var API = "https://api.sorani.cc/sorani-cms/api";
var UA = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
var LINE_CODE = "anime_jp_m3u8";
var PAGE_SIZE = 24;

var CATEGORIES = [
  { id: "1", name: "TV番剧" },
  { id: "2", name: "剧场动画" },
  { id: "5", name: "特摄剧场" },
  { id: "7", name: "国漫" }
];

function own(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj || {}, key);
}

function first(obj, names) {
  if (!obj) return "";
  for (var i = 0; i < names.length; i++) {
    var v = obj[names[i]];
    if (v !== undefined && v !== null && String(v).trim() !== "") return v;
  }
  return "";
}

function textOf(v) {
  if (v === undefined || v === null) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) {
    for (var i = 0; i < v.length; i++) {
      var s = textOf(v[i]);
      if (s !== "") return s;
    }
  }
  if (typeof v === "object") {
    var keys = ["url", "src", "name", "title", "label", "content"];
    for (var j = 0; j < keys.length; j++) {
      var got = textOf(v[keys[j]]);
      if (got !== "") return got;
    }
  }
  return "";
}

function intOf(v, fallback) {
  var n = parseInt(String(v === undefined || v === null ? "" : v).replace(/[^0-9-]/g, ""), 10);
  return isNaN(n) ? (fallback || 0) : n;
}

function categoryExists(id) {
  var key = String(id || "").trim();
  if (key === "") return true;
  for (var i = 0; i < CATEGORIES.length; i++) {
    if (CATEGORIES[i].id === key) return true;
  }
  return false;
}

function queryString(values) {
  if (!values) return "";
  var keys = Object.keys(values).sort();
  var parts = [];
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (values[k] === undefined || values[k] === null) continue;
    parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(values[k])).replace(/%20/g, "+"));
  }
  return parts.join("&");
}

function apiCall(method, route, query, body, bearer, allowStatuses) {
  var url = API + route;
  var qs = queryString(query);
  if (qs !== "") url += "?" + qs;
  var headers = {
    "User-Agent": UA,
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "zh-CN,zh;q=0.9",
    "Referer": SITE + "/",
    "Origin": SITE
  };
  var req = {
    method: method || "GET",
    url: url,
    headers: headers,
    timeoutMs: 18000,
    responseType: "text"
  };
  if (body !== undefined && body !== null) {
    headers["Content-Type"] = "application/json; charset=utf-8";
    req.body = JSON.stringify(body);
  }
  if (bearer) headers["Authorization"] = "Bearer " + bearer;
  var res = http.request(req);
  var text = String(res.body || "").replace(/^\s+|\s+$/g, "");
  var parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    parsed = null;
  }
  var allowed = allowStatuses || [];
  var code = parsed && parsed.code !== undefined && parsed.code !== null ? String(parsed.code) : String(res.status);
  var badCode = parsed && parsed.code !== undefined && parsed.code !== null && code !== "200" && code !== "0";
  var badStatus = res.status >= 400 && allowed.indexOf(res.status) < 0;
  if (badCode || badStatus || parsed === null) {
    var msg = "";
    if (parsed && typeof parsed === "object") msg = textOf(first(parsed, ["message", "msg", "error"]));
    if (msg === "") msg = "HTTP " + res.status;
    var errCode = code === "401" || code === "403" ? "auth_required" : (res.status === 429 ? "rate_limited" : "upstream_changed");
    if (parsed === null) errCode = "parse_error";
    var err = SourceError(errCode, "青空接口错误：" + msg);
    err.apiStatus = res.status;
    err.apiCode = code;
    err.apiMessage = msg;
    throw err;
  }
  return parsed;
}

function payloadOf(json) {
  if (json && typeof json === "object" && own(json, "data")) return json.data;
  return json;
}

function recordList(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object") {
    var keys = ["records", "list", "items", "rows"];
    for (var i = 0; i < keys.length; i++) {
      if (Array.isArray(payload[keys[i]])) return payload[keys[i]];
    }
  }
  return null;
}

function absoluteCover(raw) {
  var s = String(raw || "").trim();
  if (s === "") return "";
  if (s.indexOf("//") === 0) return "https:" + s;
  if (s.charAt(0) === "/") return SITE + s;
  if (!/^https?:\/\//i.test(s)) return SITE + "/" + s;
  return s;
}

function splitTags(v) {
  var out = [];
  function add(x) {
    var s = String(x || "").trim();
    if (s !== "" && s.length <= 48 && out.indexOf(s) < 0 && out.length < 16) out.push(s);
  }
  if (Array.isArray(v)) {
    for (var i = 0; i < v.length; i++) add(textOf(v[i]));
  } else if (typeof v === "string" && v.trim() !== "") {
    var parts = v.split(/[,\uFF0C\u3001/\u3001]/);
    for (var j = 0; j < parts.length; j++) add(parts[j]);
  }
  return out;
}

function dramaFromRow(row) {
  if (!row || typeof row !== "object") throw SourceError("parse_error", "青空剧集数据不完整");
  var id = textOf(first(row, ["id", "videoId", "video_id"]));
  var title = textOf(first(row, ["title", "name", "videoTitle"]));
  if (id === "" || title === "") throw SourceError("parse_error", "青空剧集缺少标题或 ID");
  var episodes = 0;
  var epKeys = ["episodeCount", "totalEpisode", "episodes", "total"];
  for (var i = 0; i < epKeys.length; i++) {
    var c = intOf(first(row, [epKeys[i]]), 0);
    if (c > episodes && c <= 100000) episodes = c;
  }
  var tags = [];
  function addTag(x) {
    var s = String(x || "").trim();
    if (s !== "" && s.length <= 48 && tags.indexOf(s) < 0 && tags.length < 16) tags.push(s);
  }
  splitTags(first(row, ["tags", "tagList", "categoryTags"])).forEach(addTag);
  var alias = textOf(first(row, ["alias"]));
  if (alias !== "") addTag(alias);
  var area = textOf(first(row, ["area"]));
  if (area !== "") addTag(area);
  var yearRaw = textOf(first(row, ["year", "publishDate"]));
  if (/^\d{4}/.test(yearRaw)) addTag(yearRaw.substring(0, 4) + "年");
  var actors = textOf(first(row, ["actors", "actor"]));
  if (actors !== "") addTag("声优 " + (actors.length > 24 ? actors.substring(0, 24) : actors));
  var categoryId = textOf(first(row, ["categoryId", "category_id", "typeId"]));
  var categoryName = textOf(first(row, ["categoryName", "category", "typeName"]));
  return {
    dramaId: id,
    title: title,
    episodes: episodes,
    description: textOf(first(row, ["summary", "description", "intro", "desc"])),
    category: categoryId || "",
    categoryName: categoryName,
    tags: tags,
    badge: episodes > 0 ? "全" + episodes + "集" : "",
    cover: absoluteCover(first(row, ["cover", "coverLarge", "coverSmall", "coverThumb", "backgroundImage"]))
  };
}

function pageResult(json, pageNumber) {
  var payload = payloadOf(json);
  var rows = recordList(payload);
  if (!rows) throw SourceError("parse_error", "青空目录数据格式无效");
  var items = [];
  for (var i = 0; i < rows.length; i++) items.push(dramaFromRow(rows[i]));
  var total = -1;
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    total = intOf(first(payload, ["total", "totalCount", "count"]), -1);
  }
  var hasMore = total >= 0 ? pageNumber * PAGE_SIZE < total : rows.length >= PAGE_SIZE;
  var totalPages = total > 0 ? Math.ceil(total / PAGE_SIZE) : (hasMore ? pageNumber + 1 : pageNumber);
  return { items: items, page: pageNumber, totalPages: totalPages, hasMore: hasMore };
}

function fetchDetail(id) {
  var json = apiCall("GET", "/video/" + encodeURIComponent(id), null, null, "", []);
  var row = payloadOf(json);
  if (!row || typeof row !== "object" || Array.isArray(row)) throw SourceError("parse_error", "青空详情数据格式无效");
  var drama = dramaFromRow(row);
  drama.dramaId = id;
  var eps = Array.isArray(row.episodes) ? row.episodes : [];
  var chapters = [];
  var seen = {};
  for (var i = 0; i < eps.length; i++) {
    var ep = eps[i];
    if (!ep || typeof ep !== "object" || ep.enabled === false) continue;
    var epId = textOf(first(ep, ["episodeId", "id", "episode_id"]));
    if (epId === "") continue;
    if (seen[epId]) continue;
    seen[epId] = true;
    var num = intOf(first(ep, ["episodeOrder", "order", "episodeNumber"]), i + 1);
    if (num < 1) num = i + 1;
    chapters.push({
      id: id + ":" + epId,
      title: textOf(first(ep, ["episodeLabel", "title", "displayTitle"])) || ("第 " + num + " 集"),
      number: num
    });
  }
  chapters.sort(function (a, b) { return a.number - b.number; });
  if (chapters.length === 0) throw SourceError("not_found", "青空该剧集暂无可用分集");
  if (!drama.episodes) drama.episodes = chapters.length;
  return { drama: drama, chapters: chapters };
}

function getSession() {
  var raw = cache.get("sorani.session");
  if (!raw) return { token: "", refreshToken: "", label: "" };
  try {
    var parsed = JSON.parse(String(raw));
    if (!parsed || typeof parsed !== "object") return { token: "", refreshToken: "", label: "" };
    return {
      token: textOf(parsed.token),
      refreshToken: textOf(parsed.refreshToken),
      label: textOf(parsed.label)
    };
  } catch (e) {
    return { token: "", refreshToken: "", label: "" };
  }
}

function saveSession(session) {
  cache.set("sorani.session", JSON.stringify({
    token: textOf(session.token),
    refreshToken: textOf(session.refreshToken),
    label: textOf(session.label)
  }), 0);
}

function clearSession() {
  cache.delete("sorani.session");
}

function tokenExpiry(token) {
  var parts = String(token || "").split(".");
  if (parts.length !== 3) return 0;
  try {
    var payload = JSON.parse(crypto.base64UrlDecode(parts[1]));
    if (payload && typeof payload.exp === "number" && payload.exp > 0) return payload.exp * 1000;
  } catch (e) { /* opaque token */ }
  return 0;
}

function sessionFromLogin(json, fallbackName) {
  var data = payloadOf(json);
  if (!data || typeof data !== "object") throw SourceError("auth_required", "青空登录接口返回格式异常");
  var token = textOf(first(data, ["token", "accessToken"]));
  var refreshToken = textOf(first(data, ["refreshToken", "refresh_token"]));
  if (token === "") throw SourceError("auth_required", "青空登录接口未返回有效令牌");
  var label = fallbackName;
  if (data.user && typeof data.user === "object") {
    label = textOf(first(data.user, ["displayName", "nickname", "username", "name"])) || fallbackName;
  }
  return { token: token, refreshToken: refreshToken, label: label };
}

function refreshSession(session) {
  if (!session.refreshToken) {
    clearSession();
    throw SourceError("auth_required", "青空登录已失效，请重新登录");
  }
  var json;
  try {
    json = apiCall("POST", "/auth/refresh", null, {}, session.refreshToken, []);
  } catch (e) {
    if (e && (e.apiStatus === 401 || e.apiStatus === 403 || e.code === "auth_required")) {
      clearSession();
      throw SourceError("auth_required", "青空登录已失效，请重新登录");
    }
    throw e;
  }
  var renewed = sessionFromLogin(json, session.label);
  saveSession(renewed);
  return renewed.token;
}

function currentAccessToken() {
  var session = getSession();
  if (session.token === "") return "";
  var exp = tokenExpiry(session.token);
  if (exp === 0) return session.token;
  if (exp - Date.now() > 5 * 60 * 1000) return session.token;
  return refreshSession(session);
}

function renewRejectedToken(rejected) {
  var session = getSession();
  if (session.token === "" || session.token !== rejected) return session.token;
  return refreshSession(session);
}

function captchaGenerate(scene) {
  var sceneName = scene === "register" ? "register" : "login";
  var json = apiCall("POST", "/auth/behavior-captcha/generate", { scene: sceneName }, {}, "", []);
  var data = payloadOf(json);
  if (!data || typeof data !== "object") throw SourceError("parse_error", "青空验证码数据无效");
  return data;
}

function captchaVerify(params, scene) {
  var direct = textOf(first(params, ["captchaToken", "captcha_token"]));
  if (direct !== "") return direct;
  var captchaId = textOf(first(params, ["captchaId", "captcha_id", "id"]));
  var track = params.track !== undefined ? params.track : params.captchaTrack;
  if (typeof track === "string" && track.trim() !== "") {
    try { track = JSON.parse(track); } catch (e) { throw SourceError("auth_required", "滑块验证轨迹格式无效"); }
  }
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(captchaId)) {
    throw SourceError("auth_required", "请先获取滑块验证码");
  }
  if (!track || typeof track !== "object" || !Array.isArray(track.trackList) || track.trackList.length < 2) {
    throw SourceError("auth_required", "请完成滑块验证后再登录");
  }
  var sceneName = scene === "register" ? "register" : "login";
  var json;
  try {
    json = apiCall("POST", "/auth/behavior-captcha/verify", { scene: sceneName }, { id: captchaId, data: track }, "", []);
  } catch (e) {
    throw SourceError("auth_required", "青空安全验证未通过：" + (e && e.message ? e.message : String(e)));
  }
  var data = payloadOf(json);
  var token = textOf(data && first(data, ["token", "captchaToken"]));
  if (token === "") throw SourceError("auth_required", "青空安全验证未返回有效令牌");
  return token;
}

function login(params) {
  params = params || {};
  if (params.action === "captcha" || params.fetchCaptcha === true) {
    return { captcha: captchaGenerate(params.scene) };
  }
  var identifier = textOf(first(params, ["identifier", "username", "account", "email"]));
  var password = String(params.password === undefined || params.password === null ? "" : params.password);
  if (identifier === "") throw SourceError("auth_required", "请输入青空账号或邮箱");
  if (password === "") throw SourceError("auth_required", "请输入青空密码");
  var captchaToken = captchaVerify(params, "login");
  var json;
  try {
    json = apiCall("POST", "/auth/login", null, {
      identifier: identifier,
      password: password,
      captchaToken: captchaToken
    }, "", []);
  } catch (e) {
    throw SourceError(e && e.code === "network_error" ? "network_error" : "auth_required", "青空登录失败：" + (e && e.message ? e.message : String(e)));
  }
  var session = sessionFromLogin(json, identifier);
  saveSession(session);
  return { message: "登录成功", loggedIn: true, label: session.label };
}

function logout() {
  var session = getSession();
  clearSession();
  if (session.token !== "") {
    try {
      apiCall("POST", "/auth/logout", null, {}, session.token, []);
    } catch (e) {
      // Local logout is authoritative even if remote logout fails.
    }
  }
  return { message: "已退出登录", loggedIn: false };
}

function episodeIdFromChapter(chapter) {
  var cid = chapter && typeof chapter === "object" ? String(chapter.id || "") : "";
  if (cid.indexOf(":") >= 0) return cid.split(":").pop();
  if (cid.indexOf("://") >= 0) return cid.substring(cid.indexOf("://") + 3);
  return cid;
}

function fetchPlay(episodeId, token) {
  return apiCall("GET", "/video/episode/" + encodeURIComponent(episodeId) + "/play", {
    lineCode: LINE_CODE
  }, null, token, []);
}

function playRow(json) {
  var data = payloadOf(json);
  return data && typeof data === "object" ? data : {};
}

function resolvePlayback(params) {
  params = params || {};
  var episodeId = episodeIdFromChapter(params.chapter || {});
  if (episodeId === "") throw SourceError("upstream_changed", "青空播放分集信息无效，请刷新详情");
  var token = currentAccessToken();
  var json = null;
  var lastAuthError = null;
  try {
    json = fetchPlay(episodeId, token);
  } catch (e) {
    if (token !== "" && e && e.code === "auth_required") {
      try {
        token = renewRejectedToken(token);
        json = fetchPlay(episodeId, token);
      } catch (retryErr) {
        lastAuthError = retryErr;
      }
    } else if (e && e.code === "auth_required") {
      lastAuthError = e;
    } else {
      throw e;
    }
  }
  if (json === null) {
    throw SourceError("auth_required", token === "" ? "青空需要登录后才能播放，请先在账号中登录青空账号" : "青空登录已失效，请重新登录");
  }
  var row = playRow(json);
  if (row.canPlay === false) {
    var message = textOf(first(row, ["message", "msg"]));
    var loginProblem = message.indexOf("登录") >= 0 || row.needLogin === true;
    if (loginProblem && token !== "") {
      try {
        token = renewRejectedToken(token);
        row = playRow(fetchPlay(episodeId, token));
      } catch (retryErr) {
        lastAuthError = retryErr;
      }
      if (row.canPlay === false) {
        var msg2 = textOf(first(row, ["message", "msg"]));
        loginProblem = msg2.indexOf("登录") >= 0 || row.needLogin === true;
      }
    }
    if (row.canPlay === false) {
      if (loginProblem || lastAuthError !== null) {
        throw SourceError("auth_required", token === "" ? "青空需要登录后才能播放，请先在账号中登录青空账号" : "青空登录已失效，请重新登录");
      }
      throw SourceError("upstream_changed", message !== "" ? "青空：" + message : "青空该分集暂不可播放");
    }
  }
  var url = textOf(first(row, ["playUrl", "url", "hlsUrl"]));
  var hlsField = row.hls;
  if (url === "" && typeof hlsField === "string") url = hlsField.trim();
  var routes = [];
  if (typeof hlsField === "string" && /^https?:\/\//i.test(hlsField.trim())) {
    routes.push(hlsField.trim());
  } else if (Array.isArray(hlsField)) {
    for (var i = 0; i < hlsField.length; i++) {
      var one = textOf(hlsField[i]);
      if (/^https?:\/\//i.test(one) && routes.indexOf(one) < 0) routes.push(one);
    }
  }
  if (url === "" && routes.length > 0) url = routes[0];
  if (!/^https?:\/\//i.test(url)) {
    var notice = textOf(first(row, ["advertisingIncompleteMessage", "notice"]));
    if (notice !== "") throw SourceError("upstream_changed", "青空：" + notice);
    throw SourceError("upstream_changed", "青空该分集暂无可用播放地址");
  }
  if (routes.indexOf(url) < 0) routes.unshift(url);
  var isHls = hlsField === true || /\.m3u8(\?|$)/i.test(url);
  var result = {
    url: url,
    headers: { "Referer": SITE + "/", "User-Agent": UA },
    format: isHls ? "hls" : "mp4"
  };
  if (routes.length > 1) {
    result.routes = [];
    for (var j = 0; j < routes.length; j++) {
      result.routes.push({
        url: routes[j],
        headers: { "Referer": SITE + "/", "User-Agent": UA },
        format: /\.m3u8(\?|$)/i.test(routes[j]) ? "hls" : "mp4"
      });
    }
  }
  return result;
}

defineSource({
  categories: function () {
    var out = [];
    for (var i = 0; i < CATEGORIES.length; i++) out.push({ id: CATEGORIES[i].id, name: CATEGORIES[i].name });
    return out;
  },

  list: function (params) {
    params = params || {};
    var page = intOf(params.page, 1);
    if (page < 1) page = 1;
    var category = String(params.category || "").trim();
    if (!categoryExists(category)) throw SourceError("upstream_changed", "青空分类不存在：" + category);
    var query = { page: page, size: PAGE_SIZE };
    if (category !== "") query.categoryId = category;
    var json = apiCall("GET", "/video", query, null, "", []);
    return pageResult(json, page);
  },

  search: function (params) {
    params = params || {};
    var keyword = String(params.query || "").trim();
    if (keyword === "") throw SourceError("upstream_changed", "请输入搜索关键词");
    var page = intOf(params.page, 1);
    if (page < 1) page = 1;
    var json = apiCall("GET", "/video/search", { keyword: keyword, page: page, size: PAGE_SIZE }, null, "", []);
    return pageResult(json, page);
  },

  detail: function (params) {
    params = params || {};
    var id = String(params.id || "").trim();
    if (id.indexOf("sorani:") === 0) id = id.substring("sorani:".length);
    if (id === "") throw SourceError("upstream_changed", "青空剧集 ID 为空");
    if (!/^[0-9]+$/.test(id)) throw SourceError("upstream_changed", "青空剧集 ID 无效");
    return fetchDetail(id);
  },

  resolve: function (params) {
    return resolvePlayback(params || {});
  },

  account: function () {
    var session = getSession();
    var active = session.token !== "" || session.refreshToken !== "";
    return {
      loggedIn: active,
      label: active ? (session.label || "青空用户") : "未登录",
      message: active ? "已登录青空账号" : "青空播放部分剧集需要登录账号",
      fields: [
        { name: "identifier", label: "账号或邮箱", type: "text", required: true },
        { name: "password", label: "密码", type: "password", required: true },
        { name: "captchaId", label: "滑块验证码 ID", type: "hidden", required: false },
        { name: "track", label: "滑块轨迹 JSON", type: "hidden", required: false }
      ]
    };
  },

  login: function (params) {
    return login(params || {});
  },

  logout: function () {
    return logout();
  }
});
