var BASE = "https://supjav.com";
var LK_BASE = "https://lk1.supremejav.com";
var BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
var ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;

function clip(value, max) {
  var s = String(value === undefined || value === null ? "" : value);
  if (s.length <= max) return s;
  return s.slice(0, max) + "...";
}

function firstText() {
  for (var i = 0; i < arguments.length; i++) {
    var v = arguments[i];
    if (typeof v === "string" && trimText(v) !== "") return trimText(v);
  }
  return "";
}

function pageHeaders(referer) {
  return {
    "User-Agent": BROWSER_UA,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    "Priority": "u=0, i",
    "Referer": referer || (BASE + "/"),
    "Origin": BASE
  };
}

function lkHeaders(url) {
  return {
    "User-Agent": BROWSER_UA,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    "Referer": LK_BASE + "/"
  };
}

function isChallenge(body) {
  var head = String(body || "").slice(0, 16000).toLowerCase();
  return head.indexOf("just a moment") >= 0 ||
    head.indexOf("cf-chl") >= 0 ||
    head.indexOf("challenge-platform") >= 0 ||
    head.indexOf("cf_chl_opt") >= 0 ||
    head.indexOf("attention required") >= 0 ||
    head.indexOf("checking your browser") >= 0 ||
    head.indexOf("verify you are human") >= 0 ||
    head.indexOf("請稍候") >= 0 ||
    head.indexOf("檢查您的瀏覽器") >= 0;
}

function challengeError() {
  return SourceError("challenge_required", "SupJav 官网需要完成 Cloudflare 验证，请打开站源验证页完成人机验证后重试");
}

function request(req) {
  var res;
  try {
    res = http.request(req);
  } catch (e) {
    if (e && (e.code === "forbidden_host" || e.code === "rate_limited" || e.code === "challenge_required")) throw e;
    if (e && e.code === "network_error") {
      throw SourceError("network_error", "SupJav 无法连接站点：" + String(e.message || "网络错误"));
    }
    throw e;
  }
  return res;
}

function getPage(path, missingOk, validate) {
  var url = /^https?:\/\//i.test(path) ? path : BASE + path;
  var res = request({
    method: "GET",
    url: url,
    headers: pageHeaders(BASE + "/"),
    timeoutMs: 20000
  });
  var status = toInt(res.status, 0);
  var body = String(res.body || "");
  if (status === 403 || status === 503 || isChallenge(body)) throw challengeError();
  if (status === 404 || status === 410) {
    if (missingOk) return null;
    throw SourceError("not_found", "SupJav 页面不存在或已下架");
  }
  if (status === 429) throw SourceError("rate_limited", "SupJav 请求过于频繁，请稍后再试");
  if (status === 0) throw SourceError("network_error", "SupJav 无法连接站点，请检查网络或代理");
  if (status < 200 || status >= 300) {
    throw SourceError("upstream_changed", "SupJav 页面返回 HTTP " + status);
  }
  if (body.length > 4 * 1024 * 1024) throw SourceError("parse_error", "SupJav 页面过大");
  if (trimText(body) === "" || (validate && !validate(body))) {
    throw SourceError("parse_error", "SupJav 页面内容异常，请稍后重试");
  }
  return { url: url, body: body };
}

function metaTags(html) {
  var out = {};
  var tagRe = /<meta\b[^>]*>/gi;
  var m;
  while ((m = tagRe.exec(html)) !== null) {
    var key = firstText(attr(m[0], "property"), attr(m[0], "name"));
    var value = attr(m[0], "content");
    if (key !== "" && value !== "" && !Object.prototype.hasOwnProperty.call(out, key)) {
      out[key] = value;
    }
  }
  return out;
}

function fullUrl(raw) {
  var s = String(raw || "").replace(/^\s+|\s+$/g, "");
  if (s === "" || /^data:/i.test(s)) return "";
  var resolved;
  try {
    resolved = absoluteURL(BASE + "/", s);
  } catch (e) {
    return "";
  }
  return /^https?:\/\/[^\/\s]+/i.test(resolved) ? resolved : "";
}

function hasClass(value, name) {
  var parts = String(value || "").split(/\s+/);
  for (var i = 0; i < parts.length; i++) {
    if (parts[i] === name) return true;
  }
  return false;
}

function idFromHref(href) {
  var m = /(?:https?:\/\/supjav\.com)?\/(?:zh\/)?([a-zA-Z0-9][a-zA-Z0-9._-]{0,127})\.html(?:[?#]|$)/i.exec(String(href || ""));
  if (!m) return "";
  var id = m[1];
  if (!ID_RE.test(id)) return "";
  return id;
}

function parseCards(html) {
  var items = [];
  var seen = {};
  var tags = [];
  var tagRe = /<div\b([^>]*)>/gi;
  var m;
  while ((m = tagRe.exec(html)) !== null) {
    if (hasClass(attr(m[1], "class"), "post")) {
      tags.push({ start: m.index, body: tagRe.lastIndex });
    }
  }
  for (var i = 0; i < tags.length && items.length < 500; i++) {
    var end = i + 1 < tags.length ? tags[i + 1].start : html.length;
    var block = html.slice(tags[i].body, end);
    var linkMatch = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
    var id = "";
    var titleAttr = "";
    var lm;
    while ((lm = linkMatch.exec(block)) !== null) {
      var href = attr(lm[1], "href");
      var found = idFromHref(href);
      if (found !== "") {
        id = found;
        titleAttr = attr(lm[1], "title");
        break;
      }
    }
    if (id === "" || seen[id]) continue;
    var imgTag = firstMatch(block, /(<img\b[^>]*>)/i);
    var rawCover = attr(imgTag, "data-original");
    if (rawCover === "") rawCover = attr(imgTag, "data-src");
    if (rawCover === "") rawCover = attr(imgTag, "src");
    var cover = fullUrl(rawCover);
    var title = "";
    var hm = /<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/i.exec(block);
    if (hm) title = cleanText(hm[1]);
    if (title === "") title = cleanText(firstText(titleAttr, attr(imgTag, "alt")));
    if (title === "") title = id;
    var badge = "";
    var bm = /<span\b[^>]*class="[^"]*\blabel\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(block);
    if (bm) badge = cleanText(bm[1]);
    var row = {
      dramaId: id,
      title: clip(title, 512),
      cover: cover,
      categoryName: "视频"
    };
    if (badge !== "") row.badge = clip(badge, 32);
    seen[id] = true;
    items.push(row);
  }
  return items;
}

function pagination(html, page) {
  var maxPage = page;
  var hasNext = false;
  var scope = html;
  var pagMatch = /<([a-z0-9]+)\b[^>]*class="[^"]*\bpagination\b[^"]*"[^>]*>([\s\S]*?)<\/\1>/i.exec(html);
  if (pagMatch) scope = pagMatch[2];
  var anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  var m;
  while ((m = anchorRe.exec(scope)) !== null) {
    var open = m[1];
    var href = attr(open, "href");
    var text = cleanText(m[2]);
    if (attr(open, "rel").toLowerCase() === "next") hasNext = true;
    var pm = /(?:[?&](?:page|paged)=|(?:^|\/)page\/)(\d{1,7})(?:\/|[&#?]|$)/i.exec(href);
    var n = 0;
    if (pm) n = toInt(pm[1], 0);
    if (n <= 0 && pagMatch) n = toInt(text, 0);
    if (n > maxPage && n < 1000000) maxPage = n;
  }
  return { totalPages: maxPage, hasMore: maxPage > page || hasNext };
}

function listPath(category, page) {
  var cat = String(category || "").replace(/^\s+|\s+$/g, "");
  if (cat === "" || cat === "home" || cat === "latest") {
    return page > 1 ? "/zh/page/" + page + "/" : "/zh/";
  }
  if (cat === "popular") return "/zh/popular/page/" + page + "/";
  throw SourceError("parse_error", "SupJav 分类参数无效");
}

function catalogPage(params, query) {
  params = params || {};
  var page = toInt(params.page, 1);
  if (page < 1 || page > 1000000) throw SourceError("parse_error", "SupJav 页码无效");
  var category = String(params.category || "").replace(/^\s+|\s+$/g, "");
  var q = String(query || "").replace(/^\s+|\s+$/g, "");
  if (q.length > 256) throw SourceError("parse_error", "SupJav 搜索关键词过长");
  var path;
  if (q !== "") {
    path = page > 1
      ? "/zh/page/" + page + "/?s=" + encodeURIComponent(q)
      : "/zh/?s=" + encodeURIComponent(q);
  } else {
    path = listPath(category, page);
  }
  var pageData = getPage(path, false, null);
  var items = parseCards(pageData.body);
  if (items.length === 0 && q === "" && page === 1) {
    throw SourceError("parse_error", "SupJav 未解析到视频列表，页面结构可能已变化");
  }
  var pg = pagination(pageData.body, page);
  return { items: items, page: page, totalPages: pg.totalPages, hasMore: pg.hasMore };
}

function cleanTitle(raw) {
  var s = cleanText(raw);
  s = s.replace(/\s*[-–|]\s*SupJav(?:\.com)?\s*$/i, "");
  return trimText(s);
}

function anchorsIn(html, filter) {
  var out = [];
  var seen = {};
  var anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  var m;
  while ((m = anchorRe.exec(html)) !== null) {
    var href = attr(m[1], "href");
    var title = attr(m[1], "title");
    var text = cleanText(m[2]);
    var name = firstText(title, text);
    if (name === "") continue;
    if (filter && !filter(href, m[1], m[2])) continue;
    if (!seen[name]) {
      seen[name] = true;
      out.push(clip(name, 48));
    }
  }
  return out;
}

function playerButtons(html) {
  var out = [];
  var scope = html;
  var wrapper = /<div\b[^>]*\bclass\s*=\s*(["'])[^"']*\bbtnst\b[^"']*\1[^>]*>/i.exec(html);
  if (wrapper) {
    var start = wrapper.index + wrapper[0].length;
    var rest = html.slice(start, start + 32000);
    var div = /<\/?div\b[^>]*>/gi;
    var depth = 1;
    var part;
    while ((part = div.exec(rest)) !== null) {
      depth += part[0].charAt(1) === "/" ? -1 : 1;
      if (depth === 0) break;
    }
    scope = part ? rest.slice(0, part.index) : rest;
  }
  var control = /<(a|button)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi;
  var m;
  while ((m = control.exec(scope)) !== null) {
    var dataLink = firstText(attr(m[2], "data-link"), attr(m[2], "data-url"));
    var name = firstText(attr(m[2], "data-player"), cleanText(m[3]), attr(m[2], "aria-label"), attr(m[2], "title"));
    if (name === "" || dataLink === "") continue;
    out.push({ name: name, dataLink: dataLink });
    if (out.length >= 30) break;
  }
  return out;
}

function mediaAddress(base, value) {
  if (!/^(?:https:\/\/|\/\/|\/)[^\s]+\.(?:m3u8|mp4)(?:[?#][^\s]*)?$/i.test(value)) return "";
  try {
    var url = absoluteURL(base, value);
    return /^https:\/\//i.test(url) ? url : "";
  } catch (e) {
    return "";
  }
}

function mediaResult(url, referer) {
  allowHostOf(url);
  return {
    url: url,
    headers: { "Referer": referer, "User-Agent": BROWSER_UA, "Accept": "*/*" },
    format: /\.mp4(?:[?#]|$)/i.test(url) ? "mp4" : "hls"
  };
}

function reverseString(s) {
  var out = "";
  for (var i = s.length - 1; i >= 0; i--) out += s.charAt(i);
  return out;
}

function headerValue(headers, name) {
  if (!headers || typeof headers !== "object") return "";
  var want = String(name || "").toLowerCase();
  for (var key in headers) {
    if (Object.prototype.hasOwnProperty.call(headers, key) && String(key).toLowerCase() === want) {
      return String(headers[key] || "");
    }
  }
  return "";
}

function extractUrlPlay(body) {
  var raw = "";
  var m = /\b(?:var|let|const)\s+urlPlay\s*=\s*['"]([^'"]+)['"]/i.exec(body);
  if (!m) m = /["']?urlPlay["']?\s*:\s*["']([^"']+)["']/i.exec(body);
  if (!m) m = /["']?file["']?\s*:\s*["']([^"']+\.m3u8[^"']*)["']/i.exec(body);
  if (!m) return "";
  raw = trimText(m[1]);
  return raw;
}

function allowHostOf(url) {
  var hm = /^https?:\/\/([^\/?#:]+)/i.exec(url);
  if (hm) host.allowHost(hm[1]);
}

defineSource({
  categories: function () {
    return [
      { id: "home", name: "首页/最新" },
      { id: "popular", name: "热门" }
    ];
  },

  list: function (params) {
    return catalogPage(params, "");
  },

  search: function (params) {
    params = params || {};
    var q = String(params.query || "").replace(/^\s+|\s+$/g, "");
    if (q === "" || q.length > 256) throw SourceError("parse_error", "SupJav 搜索关键词无效");
    return catalogPage({ category: "", page: params.page }, q);
  },

  detail: function (params) {
    params = params || {};
    var id = String(params.id || "").replace(/^\s+|\s+$/g, "");
    if (!ID_RE.test(id)) throw SourceError("parse_error", "SupJav 视频 ID 无效");
    var page = getPage("/zh/" + encodeURIComponent(id) + ".html", true, function (body) {
      return body.indexOf("post-meta") >= 0 || body.indexOf("btnst") >= 0 || body.indexOf("og:title") >= 0;
    });
    if (!page) throw SourceError("not_found", "SupJav 视频不存在或已下架");
    var html = page.body;
    var meta = metaTags(html);
    var contentPos = html.search(/class="[^"]*\bpost-meta\b[^"]*"/i);
    var scope = contentPos >= 0 ? html.slice(contentPos, contentPos + 16000) : html;
    var title = "";
    var h2 = /<h2\b[^>]*>([\s\S]*?)<\/h2>/i.exec(scope);
    if (h2) title = cleanTitle(h2[1]);
    if (title === "") title = cleanTitle(firstText(meta["og:title"], meta["twitter:title"]));
    if (title === "") title = id;
    var rawCover = "";
    var img = firstMatch(scope, /(<img\b[^>]*>)/i);
    if (img) {
      rawCover = attr(img, "data-original");
      if (rawCover === "") rawCover = attr(img, "data-src");
      if (rawCover === "") rawCover = attr(img, "src");
    }
    if (rawCover === "") rawCover = firstText(meta["og:image"], meta["twitter:image"]);
    var cover = fullUrl(rawCover);
    var description = cleanText(firstText(meta["og:description"], meta["description"]));
    var tagList = anchorsIn(scope, function (href) { return /\/tags?\//i.test(href); });
    var actors = anchorsIn(scope, function (href, open) {
      if (/\/actors?\//i.test(href) || /\/models?\//i.test(href) || /\/cast/i.test(href) || /\/maker/i.test(href)) return true;
      return /\b(model|actor|cast)\b/i.test(attr(open, "class"));
    });
    var labeled = [];
    var labelRe = /\b(Maker|Cast|Director|Studio)\s*:?\s*(?:<\/?[a-z0-9]+\b[^>]*>\s*)*([^<]{1,120})/gi;
    var lm;
    while ((lm = labelRe.exec(scope)) !== null) {
      var val = cleanText(lm[2]);
      if (val !== "" && labeled.indexOf(val) < 0) labeled.push(clip(val, 48));
    }
    var drama = {
      dramaId: id,
      title: clip(title, 512),
      cover: cover,
      description: clip(description, 8000),
      categoryName: "视频",
      tags: tagList,
      episodes: 1
    };
    var allActors = actors.slice();
    for (var i = 0; i < labeled.length && allActors.length < 20; i++) {
      if (allActors.indexOf(labeled[i]) < 0) allActors.push(labeled[i]);
    }
    if (allActors.length > 0) drama.actors = allActors;
    var chapter = { id: id, title: "正片", number: 1, pageUrl: page.url };
    return { drama: drama, chapters: [chapter] };
  },

  resolve: function (params) {
    params = params || {};
    var drama = params.drama || {};
    var id = String(drama.dramaId || "").replace(/^\s+|\s+$/g, "");
    if (id === "") {
      var chapterParam = params.chapter || {};
      id = String(chapterParam.id || "").replace(/^\s+|\s+$/g, "");
    }
    if (!ID_RE.test(id)) throw SourceError("parse_error", "SupJav 播放信息无效，请刷新详情");
    var page = getPage("/zh/" + encodeURIComponent(id) + ".html", true, function (body) {
      return body.indexOf("btnst") >= 0 || body.indexOf("data-link") >= 0 || body.indexOf("og:title") >= 0;
    });
    if (!page) throw SourceError("not_found", "SupJav 视频不存在或已下架");
    var buttons = playerButtons(page.body);
    var tv = null;
    for (var i = 0; i < buttons.length; i++) {
      if (/\bTV\b/i.test(buttons[i].name) || /^TV/i.test(buttons[i].name)) {
        tv = buttons[i];
        break;
      }
    }
    var direct = "";
    for (var j = 0; j < buttons.length && direct === ""; j++) {
      direct = mediaAddress(page.url, buttons[j].dataLink);
    }
    if (!tv) {
      if (direct !== "") return mediaResult(direct, page.url);
      if (buttons.length > 0) throw SourceError("web_player_required", "SupJav 此条目需使用官网网页播放器");
      if (/\bbtnst\b|<(?:video|iframe)\b/i.test(page.body)) {
        throw SourceError("upstream_changed", "SupJav 播放器结构有变化，请打开官网查看");
      }
      throw SourceError("not_found", "SupJav 未提供可用播放线路，请打开官网确认");
    }
    var tvMedia = mediaAddress(page.url, tv.dataLink);
    if (tvMedia !== "") return mediaResult(tvMedia, page.url);
    var tvid = reverseString(trimStringSafe(tv.dataLink));
    if (tvid === "") throw SourceError("parse_error", "SupJav 播放器标识无效");
    var lkURL = LK_BASE + "/supjav.php?c=" + encodeURIComponent(tvid);
    var lkRes;
    try {
      lkRes = http.request({
        method: "GET",
        url: lkURL,
        headers: lkHeaders(lkURL),
        timeoutMs: 20000,
        redirect: "manual"
      });
    } catch (e) {
      if (e && (e.code === "forbidden_host" || e.code === "rate_limited")) throw e;
      throw SourceError("network_error", "SupJav 播放接口无法连接：" + String(e && e.message ? e.message : "网络错误"));
    }
    var status = toInt(lkRes.status, 0);
    var body = String(lkRes.body || "");
    if (status === 403 || status === 503 || isChallenge(body)) throw challengeError();
    if (status === 429) throw SourceError("rate_limited", "SupJav 请求过于频繁，请稍后再试");
    if (status === 404 || status === 410) throw SourceError("not_found", "SupJav 播放线路不存在或已失效");
    var location = headerValue(lkRes.headers, "location");
    var playerURL = "";
    if (location !== "") {
      try {
        playerURL = absoluteURL(lkURL, location);
      } catch (e) {
        playerURL = "";
      }
    }
    if (playerURL === "" && status >= 200 && status < 300 && body.indexOf("urlPlay") >= 0) {
      playerURL = lkURL;
    }
    if (playerURL === "") {
      if (status >= 300 && status < 400) throw SourceError("parse_error", "SupJav 播放跳转缺少 Location");
      throw SourceError("upstream_changed", "SupJav 播放接口返回 HTTP " + status);
    }
    if (!/^https?:\/\//i.test(playerURL)) throw SourceError("parse_error", "SupJav 播放跳转地址无效");
    allowHostOf(playerURL);
    var playerBody = body;
    if (playerURL !== lkURL) {
      var playerRes;
      try {
        playerRes = http.request({
          method: "GET",
          url: playerURL,
          headers: lkHeaders(playerURL),
          timeoutMs: 20000
        });
      } catch (e) {
        if (e && (e.code === "forbidden_host" || e.code === "rate_limited")) throw e;
        throw SourceError("network_error", "SupJav 播放页无法连接：" + String(e && e.message ? e.message : "网络错误"));
      }
      var pstatus = toInt(playerRes.status, 0);
      var pbody = String(playerRes.body || "");
      if (pstatus === 403 || pstatus === 503 || isChallenge(pbody)) throw challengeError();
      if (pstatus === 404 || pstatus === 410) throw SourceError("not_found", "SupJav 播放页不存在或已失效");
      if (pstatus === 429) throw SourceError("rate_limited", "SupJav 请求过于频繁，请稍后再试");
      if (pstatus < 200 || pstatus >= 300) {
        throw SourceError("upstream_changed", "SupJav 播放页返回 HTTP " + pstatus);
      }
      playerBody = pbody;
    }
    var rawUrl = extractUrlPlay(playerBody);
    if (rawUrl === "") throw SourceError("parse_error", "SupJav TV 播放页未解析到播放地址");
    var mediaUrl = "";
    try {
      mediaUrl = absoluteURL(playerURL, rawUrl);
    } catch (e) {
      mediaUrl = "";
    }
    if (!/^https?:\/\//i.test(mediaUrl)) throw SourceError("parse_error", "SupJav 播放地址无效");
    return mediaResult(mediaUrl, playerURL);
  }
});

function trimStringSafe(value) {
  return String(value === undefined || value === null ? "" : value).replace(/^\s+|\s+$/g, "");
}
