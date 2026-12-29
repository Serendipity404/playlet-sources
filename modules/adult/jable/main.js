var BASE = "https://jable.tv";
var BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
var SLUG_RE = /^[a-z0-9][a-z0-9._-]{0,127}$/i;
var CATEGORY_CACHE_KEY = "jable_categories_v1";

function clip(value, max) {
  var s = String(value === undefined || value === null ? "" : value);
  if (s.length <= max) return s;
  return s.slice(0, max) + "...";
}

function pageHeaders() {
  return {
    "User-Agent": BROWSER_UA,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    "Priority": "u=0, i",
    "Referer": BASE + "/"
  };
}

function pageLooksChallenge(body) {
  var head = String(body || "").slice(0, 12000).toLowerCase();
  return head.indexOf("just a moment") >= 0 ||
    head.indexOf("cf-chl") >= 0 ||
    head.indexOf("challenge-platform") >= 0 ||
    head.indexOf("cf_chl_opt") >= 0 ||
    head.indexOf("attention required") >= 0 ||
    head.indexOf("checking your browser") >= 0 ||
    head.indexOf("請稍候") >= 0 ||
    head.indexOf("檢查您的瀏覽器") >= 0;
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

function getPage(path, validate, missingOk) {
  var url = /^https?:\/\//i.test(path) ? path : BASE + path;
  var res;
  try {
    res = http.request({
      method: "GET",
      url: url,
      headers: pageHeaders(),
      timeoutMs: 20000
    });
  } catch (e) {
    if (e && e.code === "forbidden_host") throw e;
    if (e && e.code === "rate_limited") throw e;
    if (e && e.code === "network_error") {
      throw SourceError("network_error", "Jable 无法连接站点：" + String(e.message || "网络错误"));
    }
    throw e;
  }
  var status = toInt(res.status, 0);
  var body = String(res.body || "");
  if (status === 403 || status === 503 || pageLooksChallenge(body)) {
    throw SourceError("blocked", "Jable 触发了站点风控，请稍后重试或更换网络/代理");
  }
  if (status === 404 || status === 410) {
    if (missingOk) return null;
    throw SourceError("not_found", "Jable 页面不存在或已下架");
  }
  if (status === 429) {
    throw SourceError("rate_limited", "Jable 请求过于频繁，请稍后再试");
  }
  if (status < 200 || status >= 300) {
    throw SourceError("upstream_changed", "Jable 页面返回 HTTP " + status);
  }
  if (body.length > 4 * 1024 * 1024) {
    throw SourceError("parse_error", "Jable 页面过大");
  }
  if (trimText(body) === "" || (validate && !validate(body))) {
    throw SourceError("parse_error", "Jable 页面内容异常，请稍后重试");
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

function firstText() {
  for (var i = 0; i < arguments.length; i++) {
    var v = arguments[i];
    if (typeof v === "string" && trimText(v) !== "") return trimText(v);
  }
  return "";
}

function parseCards(html) {
  var items = [];
  var seen = {};
  var parts = String(html || "").split(/<div\b[^>]*class="[^"]*\bvideo-img-box\b[^"]*"/i);
  for (var i = 1; i < parts.length && items.length < 500; i++) {
    var block = parts[i];
    var hm = /href="([^"]*\/videos\/([a-zA-Z0-9][a-zA-Z0-9._-]{0,127})\/)"/i.exec(block);
    if (!hm) continue;
    var slug = hm[2].toLowerCase();
    if (!SLUG_RE.test(slug) || seen[slug]) continue;
    var imgTag = firstMatch(block, /(<img\b[^>]*>)/i);
    var rawCover = attr(imgTag, "data-src");
    if (rawCover === "") rawCover = attr(imgTag, "src");
    var cover = fullUrl(rawCover);
    var title = "";
    var tm = /<h6\b[^>]*class="[^"]*\btitle\b[^"]*"[^>]*>[\s\S]*?<a\b[^>]*>([\s\S]*?)<\/a>/i.exec(block);
    if (tm) title = cleanText(tm[1]);
    if (title === "") title = cleanText(attr(imgTag, "alt"));
    if (title === "") title = slug.toUpperCase();
    var duration = "";
    var dm = /<span\b[^>]*class="[^"]*\blabel\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(block);
    if (dm) duration = cleanText(dm[1]);
    var row = {
      dramaId: slug,
      title: clip(title, 512),
      cover: cover,
      categoryName: "视频"
    };
    if (duration !== "") row.badge = clip(duration, 32);
    seen[slug] = true;
    items.push(row);
  }
  return items;
}

function pagination(html, page) {
  var maxPage = page;
  var anchorRe = /<a\b([^>]*)>/gi;
  var m;
  while ((m = anchorRe.exec(html)) !== null) {
    var open = m[1];
    if (!/\bpage-link\b/.test(attr(open, "class"))) continue;
    var href = attr(open, "href");
    if (href === "") continue;
    var pm = /(?:[?&]page=|(?:^|\/))(\d{1,7})\/?(?:[?#]|$)/.exec(href);
    if (pm) {
      var n = toInt(pm[1], 0);
      if (n > maxPage && n < 1000000) maxPage = n;
    }
  }
  return { totalPages: maxPage, hasMore: maxPage > page };
}

function listPath(category, page) {
  var cat = String(category || "").replace(/^\s+|\s+$/g, "");
  var suffix = page > 1 ? page + "/" : "";
  if (cat === "" || cat === "latest-updates" || cat === "latest") {
    return "/latest-updates/" + suffix;
  }
  if (cat === "hot") return "/hot/" + suffix;
  if (cat.indexOf("c:") === 0) {
    var slug = cat.slice(2);
    if (!/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(slug)) {
      throw SourceError("parse_error", "Jable 分类参数无效");
    }
    return "/categories/" + encodeURIComponent(slug) + "/" + suffix;
  }
  throw SourceError("parse_error", "Jable 分类参数无效");
}

function loadCategories() {
  var builtin = [
    { id: "latest-updates", name: "最近更新" },
    { id: "hot", name: "热门" }
  ];
  var extra = null;
  var cached = cache.get(CATEGORY_CACHE_KEY);
  if (cached && typeof cached === "object" && Array.isArray(cached.items)) {
    extra = cached.items;
  }
  if (!extra) {
    try {
      var page = getPage("/categories/", function (body) {
        return body.indexOf("/categories/") >= 0 && body.indexOf("video-img-box") < 0 || body.indexOf("<h4") >= 0;
      });
      var out = [];
      var seen = {};
      var re = /<a\b[^>]*href="https?:\/\/jable\.tv\/categories\/([a-z0-9][a-z0-9_-]{0,63})\/?"[^>]*>([\s\S]*?)<\/a>/gi;
      var m;
      while ((m = re.exec(page.body)) !== null && out.length < 200) {
        var slug = m[1].toLowerCase();
        if (seen[slug]) continue;
        var h4 = /<h4\b[^>]*>([\s\S]*?)<\/h4>/i.exec(m[2]);
        var name = cleanText(h4 ? h4[1] : "");
        if (name === "" || name.length > 48) continue;
        seen[slug] = true;
        out.push({ id: "c:" + slug, name: clip(name, 48) });
      }
      if (out.length > 0) {
        extra = out;
        cache.set(CATEGORY_CACHE_KEY, { items: out, savedAt: host.now() }, 86400);
      } else {
        extra = [];
      }
    } catch (e) {
      if (cached && Array.isArray(cached.items)) {
        extra = cached.items;
      } else {
        return builtin;
      }
    }
  }
  var result = builtin.slice();
  var ids = {};
  for (var i = 0; i < result.length; i++) ids[result[i].id] = true;
  for (var j = 0; j < extra.length; j++) {
    if (!extra[j] || typeof extra[j].id !== "string" || typeof extra[j].name !== "string") continue;
    if (!ids[extra[j].id]) {
      ids[extra[j].id] = true;
      result.push({ id: extra[j].id, name: clip(extra[j].name, 48) });
    }
  }
  return result;
}

function catalogPage(params, query) {
  params = params || {};
  var page = toInt(params.page, 1);
  if (page < 1 || page > 1000000) throw SourceError("parse_error", "Jable 页码无效");
  var category = String(params.category || "").replace(/^\s+|\s+$/g, "");
  var q = String(query || "").replace(/^\s+|\s+$/g, "");
  if (q.length > 256) throw SourceError("parse_error", "Jable 搜索关键词过长");
  var path;
  if (q !== "") {
    path = "/search/" + encodeURIComponent(q) + "/" + (page > 1 ? page + "/" : "");
  } else {
    path = listPath(category, page);
  }
  var pageData = getPage(path, function (body) {
    if (body.indexOf("video-img-box") >= 0) return true;
    if (q !== "" && body.indexOf("page-link") < 0 && body.indexOf("video-img-box") < 0) {
      return body.indexOf("jable.tv") >= 0;
    }
    if (q !== "" && page > 1) return body.indexOf("jable.tv") >= 0 && body.indexOf("pagination") >= 0;
    return false;
  });
  var items = parseCards(pageData.body);
  var pg = pagination(pageData.body, page);
  return { items: items, page: page, totalPages: pg.totalPages, hasMore: pg.hasMore };
}

function cleanTitle(raw) {
  var s = cleanText(raw);
  s = s.replace(/\s*[-–|]\s*Jable(?:\.TV)?\s*$/i, "");
  return trimText(s);
}

function detailTags(html) {
  var tags = [];
  var actors = [];
  var seen = {};
  var anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  var m;
  while ((m = anchorRe.exec(html)) !== null) {
    var href = attr(m[1], "href");
    var cls = attr(m[1], "class");
    var text = cleanText(m[2]);
    if (text === "") continue;
    if (/\/tags\//i.test(href)) {
      if (!seen["t:" + text]) {
        seen["t:" + text] = true;
        tags.push(clip(text, 48));
      }
    } else if (/\bmodel\b/.test(cls) && /\/models\//i.test(href)) {
      var title = attr(m[1], "title");
      var name = title !== "" ? cleanText(title) : text;
      if (name !== "" && name.length <= 48 && !seen["a:" + name]) {
        seen["a:" + name] = true;
        actors.push(name);
      }
    }
  }
  return { tags: tags, actors: actors };
}

defineSource({
  categories: function () {
    return loadCategories();
  },

  list: function (params) {
    return catalogPage(params, "");
  },

  search: function (params) {
    params = params || {};
    var q = String(params.query || "").replace(/^\s+|\s+$/g, "");
    if (q === "" || q.length > 256) throw SourceError("parse_error", "Jable 搜索关键词无效");
    return catalogPage({ category: "", page: params.page }, q);
  },

  detail: function (params) {
    params = params || {};
    var id = String(params.id || "").replace(/^\s+|\s+$/g, "");
    if (!SLUG_RE.test(id)) throw SourceError("parse_error", "Jable 视频 ID 无效");
    var slug = id.toLowerCase();
    var page = getPage("/videos/" + encodeURIComponent(slug) + "/", function (body) {
      return body.indexOf("og:title") >= 0 || body.indexOf("hlsUrl") >= 0;
    }, true);
    if (!page) throw SourceError("not_found", "Jable 视频不存在或已下架");
    var html = page.body;
    var meta = metaTags(html);
    var title = cleanTitle(firstText(meta["og:title"], meta["twitter:title"]));
    if (title === "") {
      var h4 = /<h4\b[^>]*>([\s\S]*?)<\/h4>/i.exec(html);
      if (h4) title = cleanTitle(h4[1]);
    }
    if (title === "") throw SourceError("parse_error", "Jable 详情缺少视频标题");
    var description = cleanText(firstText(meta["og:description"], meta["description"]));
    var cover = fullUrl(firstText(meta["og:image"], meta["twitter:image"]));
    var taxonomy = detailTags(html);
    var drama = {
      dramaId: slug,
      title: clip(title, 512),
      cover: cover,
      description: clip(description, 8000),
      categoryName: "视频",
      tags: taxonomy.tags,
      episodes: 1
    };
    if (taxonomy.actors.length > 0) drama.actors = taxonomy.actors;
    var chapter = {
      id: slug,
      title: "正片",
      number: 1,
      pageUrl: page.url
    };
    return { drama: drama, chapters: [chapter] };
  },

  resolve: function (params) {
    params = params || {};
    var drama = params.drama || {};
    var id = String(drama.dramaId || "").replace(/^\s+|\s+$/g, "");
    if (id === "") {
      var chapter = params.chapter || {};
      id = String(chapter.id || "").replace(/^\s+|\s+$/g, "");
    }
    if (!SLUG_RE.test(id)) throw SourceError("parse_error", "Jable 播放信息无效，请刷新详情");
    var slug = id.toLowerCase();
    var page = getPage("/videos/" + encodeURIComponent(slug) + "/", function (body) {
      return body.indexOf("hlsUrl") >= 0 || body.indexOf(".m3u8") >= 0;
    }, true);
    if (!page) throw SourceError("not_found", "Jable 视频不存在或已下架");
    var hm = /\b(?:var|let|const)\s+hlsUrl\s*=\s*['"]([^'"]+)['"]/i.exec(page.body);
    if (!hm) hm = /["']hlsUrl["']\s*:\s*["']([^"']+)["']/i.exec(page.body);
    if (!hm) {
      var direct = /https?:\/\/[^\s"'<>]+\.m3u8[^\s"'<>]*/i.exec(page.body);
      if (direct) hm = [null, direct[0]];
    }
    if (!hm || trimText(hm[1]) === "") throw SourceError("parse_error", "Jable 页面里未解析到播放地址");
    var url = fullUrl(hm[1]);
    if (url === "") throw SourceError("parse_error", "Jable 播放地址无效");
    var hostMatch = /^https?:\/\/([^\/?#:]+)/i.exec(url);
    if (hostMatch) {
      host.allowHost(hostMatch[1]);
    }
    return {
      url: url,
      headers: {
        "Referer": BASE + "/",
        "User-Agent": BROWSER_UA,
        "Accept": "*/*"
      },
      format: /\.mp4(?:[?#]|$)/i.test(url) ? "mp4" : "hls"
    };
  }
});
