var PRIMARY_ORIGIN = "https://missav.ai";
var MIRROR_ORIGINS = [
  "https://missav.ai",
  "https://missav.ws",
  "https://missav.live",
  "https://missav.fans",
  "https://missav.media"
];
var BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36";
var SLUG_RE = /^[a-z0-9][a-z0-9._-]{0,127}$/;
var LANG_PREFIXES = ["cn", "en", "ja", "ko", "ms", "th", "tw"];
var RESERVED_IDS = [
  "new", "release", "genres", "actresses", "makers", "search", "vip", "site", "playlists",
  "saved", "login", "logout", "register", "today-hot", "weekly-hot", "monthly-hot",
  "chinese-subtitle", "english-subtitle", "uncensored-leak", "vr", "articles", "about",
  "terms", "privacy", "dmca", "contact", "random", "ranking", "rankings", "actresses-ranking"
];

function clip(value, max) {
  var s = String(value === undefined || value === null ? "" : value);
  if (s.length <= max) return s;
  return s.slice(0, max) + "...";
}

function firstText() {
  for (var i = 0; i < arguments.length; i++) {
    var v = arguments[i];
    if (typeof v === "string" && v.replace(/^\s+|\s+$/g, "") !== "") return v.replace(/^\s+|\s+$/g, "");
  }
  return "";
}

function decodePart(text) {
  try {
    return decodeURIComponent(text);
  } catch (e) {
    return text;
  }
}

function pathParts(href) {
  var s = String(href || "").replace(/^\s+|\s+$/g, "");
  s = s.replace(/^https?:\/\/[^\/]+/i, "");
  var cut = s.indexOf("#");
  if (cut >= 0) s = s.slice(0, cut);
  cut = s.indexOf("?");
  if (cut >= 0) s = s.slice(0, cut);
  var parts = s.split("/");
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    if (parts[i] !== "") out.push(parts[i]);
  }
  if (out.length > 0 && /^dm[0-9]+$/i.test(out[0])) out.shift();
  if (out.length > 0 && LANG_PREFIXES.indexOf(out[0].toLowerCase()) >= 0) out.shift();
  return out;
}

function validGenre(value) {
  var s = String(value || "");
  return s.length > 0 && s.length <= 96 && !/[/\\?#\x00\r\n]/.test(s);
}

function slugFromHref(href) {
  var parts = pathParts(href);
  if (parts.length !== 1) return "";
  var raw = decodePart(parts[0]).toLowerCase();
  if (!SLUG_RE.test(raw)) return "";
  if (RESERVED_IDS.indexOf(raw) >= 0) return "";
  return raw;
}

function genreFromHref(href) {
  var parts = pathParts(href);
  if (parts.length !== 2 || parts[0].toLowerCase() !== "genres") return "";
  var slug = decodePart(parts[1]);
  return validGenre(slug) ? slug : "";
}

function fullUrl(base, raw) {
  var s = String(raw || "").replace(/^\s+|\s+$/g, "");
  if (s === "" || /^data:/i.test(s)) return "";
  var resolved;
  try {
    resolved = absoluteURL(base + "/", s);
  } catch (e) {
    return "";
  }
  return /^https?:\/\/[^\/\s]+/i.test(resolved) ? resolved : "";
}

function scan(regex, text, callback) {
  regex.lastIndex = 0;
  var m;
  while ((m = regex.exec(text)) !== null) {
    callback(m);
    if (m[0] === "") regex.lastIndex++;
  }
}

function pageLooksChallenge(body) {
  var head = String(body || "").slice(0, 4096).toLowerCase();
  return head.indexOf("just a moment") >= 0 || head.indexOf("cf-chl") >= 0 ||
    head.indexOf("challenge-platform") >= 0 || head.indexOf("attention required") >= 0 ||
    head.indexOf("请稍候") >= 0 || head.indexOf("檢查您的瀏覽器") >= 0;
}

function knownOrigins() {
  var out = [];
  var remembered = cache.get("missav_origin");
  if (remembered && MIRROR_ORIGINS.indexOf(remembered) >= 0) out.push(remembered);
  for (var i = 0; i < MIRROR_ORIGINS.length; i++) {
    if (out.indexOf(MIRROR_ORIGINS[i]) < 0) out.push(MIRROR_ORIGINS[i]);
  }
  return out;
}

function requestPage(path, validate) {
  var origins = knownOrigins();
  var lastErr = null;
  var sawBlock = false;
  var sawMissing = false;
  for (var i = 0; i < origins.length; i++) {
    var origin = origins[i];
    var url = origin + path;
    var res;
    try {
      res = http.request({
        method: "GET",
        url: url,
        headers: {
          "User-Agent": BROWSER_UA,
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.6",
          "Referer": origin + "/"
        },
        timeoutMs: 15000
      });
    } catch (e) {
      if (e && e.code === "forbidden_host") throw e;
      lastErr = e;
      continue;
    }
    var status = Number(res.status) || 0;
    var body = String(res.body || "");
    if (status === 403 || status === 503 || pageLooksChallenge(body)) {
      sawBlock = true;
      lastErr = SourceError("blocked", "MissAV 触发了站点风控，请稍后换网络重试");
      continue;
    }
    if (status === 404 || status === 410) {
      sawMissing = true;
      lastErr = SourceError("not_found", "MissAV 页面不存在或已下架");
      continue;
    }
    if (status === 429) {
      lastErr = SourceError("rate_limited", "MissAV 请求过于频繁，请稍后再试");
      continue;
    }
    if (status < 200 || status >= 300) {
      lastErr = SourceError("upstream_changed", "MissAV 页面返回 HTTP " + status);
      continue;
    }
    if (body.length > 4 * 1024 * 1024) {
      lastErr = SourceError("parse_error", "MissAV 页面过大");
      continue;
    }
    if (body.replace(/^\s+|\s+$/g, "") === "" || (validate && !validate(body))) {
      lastErr = SourceError("parse_error", "MissAV 页面内容异常，请稍后重试或更换网络");
      continue;
    }
    cache.set("missav_origin", origin, 0);
    return { origin: origin, url: url, body: body };
  }
  if (sawBlock) throw SourceError("blocked", "MissAV 触发了站点风控，请稍后换网络重试");
  if (sawMissing && lastErr && lastErr.code === "not_found") throw lastErr;
  if (lastErr) throw lastErr;
  throw SourceError("network_error", "MissAV 无法连接站点");
}

function parseCards(html, baseOrigin) {
  var items = [];
  var seen = {};
  var anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  scan(anchorRe, html, function (m) {
    if (items.length >= 500) return;
    var open = m[1];
    var inner = m[2];
    if (inner.indexOf("<img") < 0) return;
    var href = attr(open, "href");
    var slug = slugFromHref(href);
    if (slug === "" || seen[slug]) return;
    var imgTag = firstMatch(inner, /(<img\b[^>]*>)/i);
    var rawCover = attr(imgTag, "data-src");
    if (rawCover === "") rawCover = attr(imgTag, "src");
    var cover = fullUrl(baseOrigin, rawCover);
    var title = "";
    var titleMatch = /<[a-z0-9]+\b[^>]*class="[^"]*\bmy-2\b[^"]*"[^>]*>([\s\S]*?)<\/[a-z0-9]+>/i.exec(inner);
    if (titleMatch) title = cleanText(titleMatch[1]);
    if (title === "") title = attr(imgTag, "alt").replace(/^\s+|\s+$/g, "");
    if (title === "") title = slug.toUpperCase();
    var badge = "";
    var spanRe = /<span\b([^>]*)>([\s\S]*?)<\/span>/gi;
    scan(spanRe, inner, function (sm) {
      if (badge !== "") return;
      var cls = attr(sm[1], "class");
      if (!/\babsolute\b/.test(cls)) return;
      if (!/\b(bottom-1|left-1)\b/.test(cls)) return;
      badge = cleanText(sm[2]);
    });
    seen[slug] = true;
    var row = {
      dramaId: slug,
      title: clip(title, 512),
      cover: cover,
      categoryName: "视频"
    };
    if (badge !== "") row.badge = clip(badge, 32);
    items.push(row);
  });
  return items;
}

function pageHasNext(html, page) {
  var maxPage = 0;
  var foundNext = false;
  var anchorRe = /<a\b([^>]*)>/gi;
  scan(anchorRe, html, function (m) {
    var open = m[1];
    var href = attr(open, "href");
    var pm = /[?&]page=([0-9]{1,7})/.exec(href);
    if (pm) maxPage = Math.max(maxPage, parseInt(pm[1], 10));
    if (attr(open, "rel").toLowerCase() === "next") foundNext = true;
  });
  return foundNext || maxPage > page;
}

function catalogPage(params, query) {
  params = params || {};
  var page = toInt(params.page, 1);
  if (page < 1) page = 1;
  if (page > 1000000) throw SourceError("parse_error", "MissAV 页码无效");
  var category = String(params.category || "").replace(/^\s+|\s+$/g, "");
  var q = String(query || "").replace(/^\s+|\s+$/g, "");
  if (!validGenre(category) && category !== "") throw SourceError("parse_error", "MissAV 分类参数无效");
  if (q.length > 256) throw SourceError("parse_error", "MissAV 搜索关键词过长");
  var suffix = "?page=" + page;
  var paths;
  if (q !== "") {
    var escaped = encodeURIComponent(q);
    paths = ["/cn/search/" + escaped + suffix, "/search/" + escaped + suffix];
  } else if (category !== "") {
    var catEscaped = encodeURIComponent(category);
    paths = ["/cn/genres/" + catEscaped + suffix, "/genres/" + catEscaped + suffix];
  } else {
    paths = ["/cn/new" + suffix, "/new" + suffix, "/" + suffix];
  }
  var lastErr = null;
  var emptySeen = false;
  for (var i = 0; i < paths.length; i++) {
    var result;
    try {
      result = requestPage(paths[i], function (body) {
        return body.indexOf("thumbnail") >= 0;
      });
    } catch (e) {
      lastErr = e;
      continue;
    }
    var items = parseCards(result.body, result.origin);
    if (items.length > 0) {
      var more = pageHasNext(result.body, page);
      return { items: items, page: page, totalPages: more ? page + 1 : page, hasMore: more };
    }
    emptySeen = true;
  }
  if (emptySeen) {
    if (page === 1 && q === "" && category === "") {
      throw SourceError("parse_error", "MissAV 未返回应有的目录页，请重试");
    }
    return { items: [], page: page, totalPages: page, hasMore: false };
  }
  throw lastErr || SourceError("network_error", "MissAV 无法连接站点");
}

function metaTags(html) {
  var out = {};
  var tagRe = /<meta\b[^>]*>/gi;
  scan(tagRe, html, function (m) {
    var open = m[0];
    var key = firstText(attr(open, "property"), attr(open, "name"));
    var value = attr(open, "content").replace(/^\s+|\s+$/g, "");
    if (key !== "" && value !== "" && !Object.prototype.hasOwnProperty.call(out, key)) out[key] = value;
  });
  return out;
}

function detailTags(html) {
  var tags = [];
  var anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  scan(anchorRe, html, function (m) {
    if (tags.length >= 16) return;
    if (genreFromHref(attr(m[1], "href")) === "") return;
    var text = cleanText(m[2]);
    if (text === "" || text.length > 48 || tags.indexOf(text) >= 0) return;
    tags.push(text);
  });
  return tags;
}

function packDigit(v) {
  if (v < 10) return String.fromCharCode(48 + v);
  if (v < 36) return String.fromCharCode(87 + v);
  return String.fromCharCode(29 + v);
}

function packToken(idx, radix) {
  var text = "";
  var n = idx;
  do {
    text = packDigit(n % radix) + text;
    n = Math.floor(n / radix);
  } while (n > 0);
  return text;
}

function expandPacked(match) {
  var radix = parseInt(match[2], 10);
  var count = parseInt(match[3], 10);
  if (!(radix >= 2 && radix <= 64) || !(count >= 1 && count <= 2048)) return "";
  var payload = match[1].replace(/\\'/g, "'").replace(/\\\\/g, "\\");
  var words = match[4].split("|");
  for (var i = count - 1; i >= 0; i--) {
    if (i >= words.length || words[i] === "") continue;
    var token = packToken(i, radix);
    var re = new RegExp("\\b" + token + "\\b", "g");
    var word = words[i];
    payload = payload.replace(re, function () { return word; });
  }
  return payload;
}

function scoreMedia(url) {
  var score = 0;
  if (/\/\/[^/]*surrit\.com/i.test(url)) score += 100000;
  if (/\/playlist\.m3u8(?:[?#]|$)/i.test(url)) score += 10000;
  var qm = /\/(\d{3,4})p\//.exec(url);
  if (qm) score += parseInt(qm[1], 10);
  return score;
}

function mediaList(html) {
  var body = String(html || "").replace(/\\\//g, "/");
  var found = [];
  var mediaRe = /https?:\/\/[^\s"'<>\\]+\.(?:m3u8|mp4)[^\s"'<>\\]*/gi;
  function add(raw) {
    var url = String(raw || "").replace(/\\\//g, "/").replace(/^\s+|\s+$/g, "");
    if (url !== "" && found.indexOf(url) < 0) found.push(url);
  }
  scan(mediaRe, body, function (m) { add(m[0]); });
  var packedRe = /eval\(function\(p,a,c,k,e,d\)\{[\s\S]*?\}\('((?:[^'\\]|\\.)*)',([0-9]+),([0-9]+),'((?:[^'\\]|\\.)*)'\.split\('\|'\)/g;
  scan(packedRe, body, function (m) {
    var expanded = expandPacked(m);
    if (expanded === "") return;
    scan(mediaRe, expanded, function (mm) { add(mm[0]); });
  });
  if (found.length === 0) {
    var um = /surrit\.com\\?\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/i.exec(body);
    if (um) add("https://surrit.com/" + um[1] + "/playlist.m3u8");
  }
  found.sort(function (a, b) { return scoreMedia(b) - scoreMedia(a); });
  return found;
}

defineSource({
  categories: function () {
    var result = requestPage("/cn/genres", function (body) { return body.indexOf("genres") >= 0; });
    if (result.body.indexOf("/genres/") < 0) {
      result = requestPage("/genres", function (body) { return body.indexOf("genres") >= 0; });
    }
    var order = [];
    var names = {};
    var anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
    scan(anchorRe, result.body, function (m) {
      var slug = genreFromHref(attr(m[1], "href"));
      if (slug === "" || !validGenre(slug)) return;
      if (RESERVED_IDS.indexOf(slug.toLowerCase()) >= 0) return;
      var name = cleanText(m[2]);
      if (name === "" || name.length > 48) return;
      if (!Object.prototype.hasOwnProperty.call(names, slug)) {
        names[slug] = name;
        order.push(slug);
      } else if (name.length < names[slug].length) {
        names[slug] = name;
      }
    });
    if (order.length === 0) throw SourceError("parse_error", "MissAV 分类解析失败");
    var out = [];
    for (var i = 0; i < order.length && i < 200; i++) {
      out.push({ id: order[i], name: clip(names[order[i]], 48) });
    }
    return out;
  },

  list: function (params) {
    return catalogPage(params, "");
  },

  search: function (params) {
    params = params || {};
    var q = String(params.query || "").replace(/^\s+|\s+$/g, "");
    if (q === "" || q.length > 256) throw SourceError("parse_error", "MissAV 搜索关键词无效");
    return catalogPage({ page: params.page, category: "" }, q);
  },

  detail: function (params) {
    params = params || {};
    var id = String(params.id || "").replace(/^\s+|\s+$/g, "").toLowerCase();
    if (!SLUG_RE.test(id)) throw SourceError("parse_error", "MissAV 视频 ID 无效");
    var page = requestPage("/cn/" + id, function (body) {
      return body.indexOf("og:title") >= 0 || body.indexOf("og:image") >= 0;
    });
    var html = page.body;
    var meta = metaTags(html);
    var title = "";
    var h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    if (h1) title = cleanText(h1[1]);
    if (title === "") title = firstText(meta["og:title"], meta["twitter:title"]);
    if (title === "") throw SourceError("parse_error", "MissAV 详情缺少视频标题");
    var description = firstText(meta["og:description"], meta["description"]);
    var rawCover = firstText(meta["og:image"], meta["twitter:image"]);
    if (rawCover === "") {
      var videoTag = firstMatch(html, /(<video\b[^>]*>)/i);
      rawCover = attr(videoTag, "data-poster");
    }
    var cover = fullUrl(page.origin, rawCover);
    var drama = {
      dramaId: id,
      title: clip(title, 512),
      cover: cover,
      description: clip(description, 8000),
      categoryName: "视频",
      tags: detailTags(html),
      episodes: 1
    };
    var chapter = {
      id: id,
      title: "正片",
      number: 1,
      pageUrl: page.url
    };
    return { drama: drama, chapters: [chapter] };
  },

  resolve: function (params) {
    params = params || {};
    var drama = params.drama || {};
    var id = String(drama.dramaId || "").replace(/^\s+|\s+$/g, "").toLowerCase();
    if (!SLUG_RE.test(id)) throw SourceError("parse_error", "MissAV 播放信息无效，请刷新详情");
    var chapter = params.chapter || {};
    if (String(chapter.id || "").replace(/^\s+|\s+$/g, "") === "") {
      throw SourceError("parse_error", "MissAV 播放分集信息无效，请刷新详情");
    }
    var page = requestPage("/cn/" + id, function (body) {
      return body.indexOf("surrit") >= 0 || body.indexOf(".m3u8") >= 0 || body.indexOf("m3u8") >= 0;
    });
    var urls = mediaList(page.body);
    if (urls.length === 0) throw SourceError("parse_error", "MissAV 页面里未解析到播放地址");
    var headers = {
      "Referer": page.url,
      "User-Agent": BROWSER_UA
    };
    var routes = [];
    var qualities = [];
    for (var i = 0; i < urls.length && routes.length < 20; i++) {
      var u = urls[i];
      var qm = /\/(\d{3,4})p\//.exec(u);
      var qn = qm ? parseInt(qm[1], 10) : 0;
      var fmt = /\.m3u8(?:[?#]|$)/i.test(u) ? "hls" : "mp4";
      var route = { url: u, headers: headers, format: fmt };
      if (qn > 0) {
        route.quality = qn;
        if (qualities.indexOf(qn) < 0) qualities.push(qn);
      }
      routes.push(route);
    }
    var want = toInt(params.quality, 0);
    var chosen = routes[0];
    var matched = false;
    if (want > 0) {
      for (var r = 0; r < routes.length; r++) {
        if (routes[r].quality === want) {
          chosen = routes[r];
          matched = true;
          break;
        }
      }
    }
    var result = {
      url: chosen.url,
      headers: headers,
      format: chosen.format
    };
    if (chosen.quality > 0) result.quality = chosen.quality;
    if (routes.length > 1) {
      result.routes = routes;
      if (qualities.length > 0) {
        qualities.sort(function (a, b) { return b - a; });
        result.qualities = qualities;
      }
      if (want > 0 && !matched) result.warning = "未找到指定清晰度，已选择可用线路";
    }
    return result;
  }
});
