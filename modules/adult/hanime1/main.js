var HM_BASE = "https://hanime1.me";
var HM_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

function hmTrim(value) {
  return String(value == null ? "" : value).replace(/^\s+|\s+$/g, "");
}

function hmHeaders(referer) {
  return {
    "User-Agent": HM_UA,
    "Accept-Language": "zh-CN,zh;q=0.9",
    "Referer": referer || (HM_BASE + "/")
  };
}

function hmGet(url, referer) {
  var res = http.request({
    method: "GET",
    url: url,
    headers: hmHeaders(referer),
    timeoutMs: 15000
  });
  if (!res || res.status < 200 || res.status >= 400) {
    var status = res ? res.status : 0;
    if (status === 403 || status === 429 || status === 503) {
      throw SourceError("blocked", "Hanime1 访问被拦截（HTTP " + status + "）");
    }
    throw SourceError("network_error", "Hanime1 请求失败（HTTP " + status + "）");
  }
  var body = String(res.body || "");
  if (body.indexOf("Just a moment") >= 0 || body.indexOf("cf-chl-") >= 0) {
    throw SourceError("blocked", "Hanime1 被站点防护拦截");
  }
  return body;
}

function hmAbs(value, base) {
  var v = hmTrim(value);
  if (v === "") return "";
  return joinURL(base || (HM_BASE + "/"), v);
}

function hmMeta(html, key) {
  var text = String(html || "");
  var re = /<meta\b[^>]*>/gi;
  var m;
  while ((m = re.exec(text)) !== null) {
    var name = attr(m[0], "name");
    var prop = attr(m[0], "property");
    if (name === key || prop === key) return attr(m[0], "content");
  }
  return "";
}

function hmParseCards(html) {
  var text = String(html || "");
  var links = [];
  var re = /<a\b[^>]*href=["'][^"']*\/watch\?v=(\d+)[^"']*["'][^>]*>/gi;
  var m;
  while ((m = re.exec(text)) !== null) {
    links.push({ index: m.index, id: m[1], tag: m[0] });
    if (m.index === re.lastIndex) re.lastIndex++;
  }
  var items = [];
  var seen = {};
  for (var i = 0; i < links.length; i++) {
    var id = links[i].id;
    if (seen[id]) continue;
    seen[id] = true;
    var start = links[i].index;
    var end = i + 1 < links.length ? links[i + 1].index : Math.min(text.length, start + 5000);
    if (end - start > 5000) end = start + 5000;
    var block = text.slice(start, end);
    var title = "";
    var tm = /<[a-z0-9]+\b[^>]*class=["'][^"']*(?:videos-title|video-title|title)[^"']*["'][^>]*>([\s\S]*?)<\//i.exec(block);
    if (tm) title = hmTrim(cleanText(tm[1]));
    if (title === "") {
      var anchorTitle = attr(links[i].tag, "title");
      if (anchorTitle !== "") title = hmTrim(anchorTitle);
    }
    if (title === "") {
      var alt = /<img\b[^>]*alt=["']([^"']+)["']/i.exec(block);
      if (alt) title = hmTrim(decodeEntities(alt[1]));
    }
    if (title === "") title = "Hanime1 视频 " + id;
    var cover = "";
    var imgM = /<img\b[^>]*>/i.exec(block);
    if (imgM) {
      cover = hmTrim(attr(imgM[0], "data-original"));
      if (cover === "") cover = hmTrim(attr(imgM[0], "data-src"));
      if (cover === "") cover = hmTrim(attr(imgM[0], "src"));
      if (/^data:/i.test(cover)) cover = "";
    }
    var drama = {
      dramaId: id,
      title: title.slice(0, 180),
      episodes: 1
    };
    if (cover !== "") {
      var cu = hmAbs(cover, HM_BASE + "/");
      if (/^https?:\/\//i.test(cu)) drama.cover = cu;
    }
    var durM = /<[^>]*class=["'][^"']*(?:video-duration|duration)[^"']*["'][^>]*>([\s\S]*?)<\//i.exec(block);
    if (durM) {
      var dur = hmTrim(cleanText(durM[1]));
      if (dur !== "") drama.badge = dur.slice(0, 40);
    }
    items.push(drama);
    if (items.length >= 100) break;
  }
  return items;
}

function hmMaxPage(html, page) {
  var text = String(html || "");
  var max = 1;
  var re = /[?&]page=(\d+)/gi;
  var m;
  while ((m = re.exec(text)) !== null) {
    var n = toInt(m[1], 0);
    if (n > max && n < 100000) max = n;
  }
  if (max < page) max = page;
  return max;
}

function hmCatalog(pageValue, categoryValue, queryValue) {
  var page = toInt(pageValue, 1);
  if (page < 1) page = 1;
  var query = hmTrim(queryValue);
  var url;
  if (query !== "") {
    url = HM_BASE + "/search?query=" + encodeURIComponent(query) + "&page=" + page;
  } else {
    var category = hmTrim(categoryValue);
    if (category.indexOf("genre:") === 0) {
      var genre = hmTrim(category.slice(6));
      url = HM_BASE + "/search?genre=" + encodeURIComponent(genre) + "&page=" + page;
    } else {
      url = HM_BASE + "/search?page=" + page;
    }
  }
  var html = hmGet(url, HM_BASE + "/");
  var items = hmParseCards(html);
  var max = hmMaxPage(html, page);
  return {
    items: items,
    page: page,
    totalPages: max,
    hasMore: page < max
  };
}

function hmSources(html, pageUrl) {
  var text = String(html || "").replace(/\\\//g, "/");
  var out = [];
  var seen = {};
  function qualityOf(value) {
    var n = toInt(value, 0);
    if (n >= 144 && n <= 4320) return n;
    var m = /(?:^|[^0-9])(\d{3,4})p(?:[^0-9]|$)/i.exec(String(value || ""));
    if (m) return toInt(m[1], 0);
    return 0;
  }
  function add(rawUrl, tag, hint) {
    var u = hmTrim(decodeEntities(rawUrl));
    if (u === "") return;
    if (u.indexOf("//") === 0) u = "https:" + u;
    var abs = joinURL(pageUrl || (HM_BASE + "/"), u);
    if (!/^https?:\/\//i.test(abs)) return;
    if (!/\.(?:m3u8|mp4)(?:$|[?#])/i.test(abs)) return;
    if (seen[abs]) return;
    seen[abs] = true;
    var q = 0;
    if (tag) {
      q = qualityOf(attr(tag, "size"));
      if (q === 0) q = qualityOf(attr(tag, "data-quality"));
      if (q === 0) q = qualityOf(attr(tag, "label"));
      if (q === 0) q = qualityOf(attr(tag, "res"));
    }
    if (q === 0) q = qualityOf(hint);
    if (q === 0) q = qualityOf(abs);
    var fmt = /\.m3u8(?:$|[?#])/i.test(abs) ? "hls" : "mp4";
    if (tag && /mpegurl/i.test(attr(tag, "type"))) fmt = "hls";
    out.push({ url: abs, format: fmt, quality: q });
  }
  var tagRe = /<(?:source|video)\b[^>]*>/gi;
  var m;
  while ((m = tagRe.exec(text)) !== null) {
    var src = attr(m[0], "src");
    if (src !== "") add(src, m[0], "");
  }
  var reUrl = /https?:\/\/vdownload\.hembed\.com\/[^"'\s<>\\]+?\.(?:mp4|m3u8)(?:\?[^"'\s<>\\]*)?/gi;
  while ((m = reUrl.exec(text)) !== null) add(m[0], "", m[0]);
  return out;
}

defineSource({
  categories: function () {
    var html = hmGet(HM_BASE + "/", HM_BASE + "/");
    var text = String(html || "");
    var items = [];
    var seen = {};
    var re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = re.exec(text)) !== null) {
      var href = attr("<a " + (m[1] || "") + ">", "href");
      var gm = /\/search\?[^"']*genre=([^&"']+)/i.exec(href);
      if (!gm) continue;
      var genre = gm[1];
      try {
        genre = decodeURIComponent(genre);
      } catch (e) {}
      genre = hmTrim(genre);
      if (genre === "") continue;
      var id = "genre:" + genre;
      var name = hmTrim(cleanText(m[2]));
      if (name === "") name = genre;
      if (name.length > 30 || seen[id]) continue;
      seen[id] = true;
      items.push({ id: id, name: name });
      if (items.length >= 64) break;
    }
    if (items.length === 0) {
      throw SourceError("parse_error", "Hanime1 未解析到分类");
    }
    return items;
  },

  list: function (params) {
    var p = params || {};
    return hmCatalog(p.page, p.category, "");
  },

  search: function (params) {
    var p = params || {};
    var query = hmTrim(p.query);
    if (query === "") {
      return { items: [], page: 1, totalPages: 1, hasMore: false };
    }
    return hmCatalog(p.page, "", query);
  },

  detail: function (params) {
    var p = params || {};
    var id = hmTrim(p.id);
    if (!/^\d+$/.test(id)) {
      throw SourceError("parse_error", "Hanime1 视频 ID 无效");
    }
    var url = HM_BASE + "/watch?v=" + id;
    var html = hmGet(url, HM_BASE + "/");
    var text = String(html || "");
    var title = "";
    var sm = /<[^>]*id=["']shareBtn-title["'][^>]*>([\s\S]*?)<\//i.exec(text);
    if (sm) title = hmTrim(cleanText(sm[1]));
    if (title === "") title = hmTrim(cleanText(hmMeta(html, "og:title")));
    if (title === "") {
      var tm = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(text);
      if (tm) title = hmTrim(cleanText(tm[1])).split(/\s+[-|]\s+/)[0];
    }
    if (title === "") {
      var h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(text);
      if (h1) title = hmTrim(cleanText(h1[1]));
    }
    if (title === "") throw SourceError("not_found", "Hanime1 视频不存在或已下架");
    var cover = hmTrim(hmMeta(html, "og:image"));
    if (cover === "") {
      var vm = /<video\b[^>]*>/i.exec(text);
      if (vm) cover = attr(vm[0], "poster");
    }
    if (cover === "") {
      var im = /<img\b[^>]*class=["'][^"']*main-thumb[^"']*["'][^>]*>/i.exec(text);
      if (im) cover = attr(im[0], "data-src") || attr(im[0], "src");
    }
    var desc = hmMeta(html, "description");
    if (desc === "") desc = hmMeta(html, "og:description");
    var drama = {
      dramaId: id,
      title: title.slice(0, 200),
      episodes: 1
    };
    if (cover !== "") {
      var cu = hmAbs(cover, HM_BASE + "/");
      if (/^https?:\/\//i.test(cu)) drama.cover = cu;
    }
    if (hmTrim(desc) !== "") drama.description = hmTrim(cleanText(desc)).slice(0, 500);
    return {
      drama: drama,
      chapters: [{ id: "main", title: "正片", number: 1, pageUrl: url }]
    };
  },

  resolve: function (params) {
    var p = params || {};
    var drama = p.drama || {};
    var chapter = p.chapter || {};
    var id = hmTrim(drama.dramaId != null ? drama.dramaId : p.id);
    if (!/^\d+$/.test(id)) {
      throw SourceError("parse_error", "Hanime1 视频 ID 无效");
    }
    var pageUrl = HM_BASE + "/watch?v=" + id;
    if (typeof chapter.pageUrl === "string" && chapter.pageUrl.indexOf(HM_BASE + "/watch?v=") === 0) {
      pageUrl = chapter.pageUrl;
    }
    var html = hmGet(pageUrl, HM_BASE + "/");
    var sources = hmSources(html, pageUrl);
    if (sources.length === 0) {
      throw SourceError("parse_error", "Hanime1 未找到可播放视频地址");
    }
    sources.sort(function (a, b) {
      if (b.quality !== a.quality) return b.quality - a.quality;
      return a.url < b.url ? -1 : a.url > b.url ? 1 : 0;
    });
    var wanted = toInt(p.quality, 0);
    var chosen = sources[0];
    if (wanted > 0) {
      var bestDiff = 1000000;
      for (var i = 0; i < sources.length; i++) {
        var diff = Math.abs((sources[i].quality || 0) - wanted);
        if (diff < bestDiff) {
          bestDiff = diff;
          chosen = sources[i];
        }
      }
    }
    var routes = [];
    var qualities = [];
    for (var j = 0; j < sources.length; j++) {
      var item = sources[j];
      var route = { url: item.url, format: item.format };
      if (item.quality > 0) route.quality = item.quality;
      routes.push(route);
      if (item.quality > 0 && qualities.indexOf(item.quality) < 0) qualities.push(item.quality);
    }
    var result = {
      url: chosen.url,
      format: chosen.format,
      headers: { "Referer": pageUrl, "User-Agent": HM_UA },
      routes: routes
    };
    if (chosen.quality > 0) result.quality = chosen.quality;
    if (qualities.length > 0) result.qualities = qualities;
    return result;
  }
});
