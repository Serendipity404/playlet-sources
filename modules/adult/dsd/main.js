var DS_BASE = "http://www.dsd.com.se";
var DS_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

function dsTrim(value) {
  return String(value == null ? "" : value).replace(/^\s+|\s+$/g, "");
}

function dsHeaders(referer) {
  return {
    "User-Agent": DS_UA,
    "Accept-Language": "zh-CN,zh;q=0.9",
    "Referer": referer || (DS_BASE + "/")
  };
}

function dsGet(path, referer) {
  var url = path.indexOf("http://") === 0 || path.indexOf("https://") === 0 ? path : DS_BASE + path;
  var res = http.request({
    method: "GET",
    url: url,
    headers: dsHeaders(referer),
    timeoutMs: 15000
  });
  if (!res || res.status < 200 || res.status >= 400) {
    var status = res ? res.status : 0;
    if (status === 403 || status === 429) {
      throw SourceError("blocked", "帝果访问受限（HTTP " + status + "）");
    }
    throw SourceError("network_error", "帝果请求失败（HTTP " + status + "）");
  }
  var body = String(res.body || "");
  if (body.indexOf("Just a moment") >= 0 || body.indexOf("cf-chl-") >= 0) {
    throw SourceError("blocked", "帝果被站点防护拦截");
  }
  return body;
}

function dsAbs(value) {
  var v = dsTrim(value);
  if (v === "") return "";
  return joinURL(DS_BASE + "/", v);
}

function dsParseCards(html) {
  var text = String(html || "");
  var items = [];
  var seen = {};
  var re = /<a\b[^>]*href=["']([^"']*\/index\.php\/vod\/play\/id\/(\d+)\/sid\/\d+\/nid\/\d+\.html)["'][^>]*>([\s\S]*?)<\/a>/gi;
  var m;
  while ((m = re.exec(text)) !== null) {
    var id = m[2];
    if (seen[id]) continue;
    seen[id] = true;
    var block = m[3] || "";
    var title = "";
    var dm = /<div[^>]*class=["'][^"']*video-desc[^"']*["'][^>]*>([\s\S]*?)<\/div>/i.exec(block);
    if (dm) title = dsTrim(cleanText(dm[1]));
    if (title === "") {
      var alt = /<img\b[^>]*alt=["']([^"']+)["']/i.exec(block);
      if (alt) title = dsTrim(decodeEntities(alt[1]));
    }
    if (title === "") {
      var tattr = /<a\b[^>]*title=["']([^"']+)["']/i.exec(m[0]);
      if (tattr) title = dsTrim(decodeEntities(tattr[1]));
    }
    if (title === "") title = id;
    var cover = "";
    var imgM = /<img\b[^>]*>/i.exec(block);
    if (imgM) {
      cover = dsTrim(attr(imgM[0], "data-src"));
      if (cover === "") cover = dsTrim(attr(imgM[0], "data-original"));
      if (cover === "") cover = dsTrim(attr(imgM[0], "src"));
    }
    var drama = {
      dramaId: id,
      title: title.slice(0, 180),
      episodes: 1
    };
    if (cover !== "") {
      var cu = dsAbs(cover);
      if (/^https?:\/\//i.test(cu)) drama.cover = cu;
    }
    var hitsM = /<span[^>]*class=["'][^"']*video-item-tag-hits[^"']*["'][^>]*>([\s\S]*?)<\/span>/i.exec(block);
    if (hitsM) {
      var hits = dsTrim(cleanText(hitsM[1]));
      if (hits !== "") drama.badge = hits.slice(0, 40);
    }
    items.push(drama);
    if (items.length >= 100) break;
  }
  return items;
}

function dsMaxPage(html, page) {
  var text = String(html || "");
  var max = 1;
  var m;
  var re1 = /\/page\/(\d+)\.html/gi;
  while ((m = re1.exec(text)) !== null) {
    var n1 = toInt(m[1], 0);
    if (n1 > max && n1 < 100000) max = n1;
  }
  var re2 = /[?&]page=(\d+)/gi;
  while ((m = re2.exec(text)) !== null) {
    var n2 = toInt(m[1], 0);
    if (n2 > max && n2 < 100000) max = n2;
  }
  if (max < page) max = page;
  return max;
}

function dsCatalog(pageValue, categoryValue, queryValue) {
  var page = toInt(pageValue, 1);
  if (page < 1) page = 1;
  var query = dsTrim(queryValue);
  var url;
  if (query !== "") {
    url = DS_BASE + "/index.php/vod/search.html?page=" + page + "&wd=" + encodeURIComponent(query);
  } else {
    var cat = dsTrim(categoryValue);
    if (!/^\d+$/.test(cat)) cat = "1";
    url = DS_BASE + "/index.php/vod/type/id/" + cat + "/page/" + page + ".html";
  }
  var html = dsGet(url, DS_BASE + "/");
  var items = dsParseCards(html);
  var max = dsMaxPage(html, page);
  return {
    items: items,
    page: page,
    totalPages: max,
    hasMore: page < max
  };
}

function dsExtractObject(text, marker) {
  var s = String(text || "");
  var pos = s.indexOf(marker);
  if (pos < 0) return null;
  var open = s.indexOf("{", pos);
  if (open < 0) return null;
  var depth = 0;
  var quote = "";
  var escaped = false;
  var end = -1;
  for (var i = open; i < s.length; i++) {
    var ch = s.charAt(i);
    if (quote !== "") {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === quote) quote = "";
    } else {
      if (ch === "\"" || ch === "'") quote = ch;
      else if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
  }
  if (end < 0) return null;
  try {
    return JSON.parse(s.slice(open, end + 1));
  } catch (e) {
    return null;
  }
}

function dsPlayerConfig(html) {
  var cfg = dsExtractObject(html, "player_aaaa");
  if (cfg) return cfg;
  return dsExtractObject(html, "player_data");
}

function dsChapters(html, id, cfg) {
  var text = String(html || "");
  var groups = {};
  var re = new RegExp("/index\\.php/vod/play/id/" + id + "/sid/(\\d+)/nid/(\\d+)\\.html", "gi");
  var m;
  while ((m = re.exec(text)) !== null) {
    var sid = toInt(m[1], 0);
    var nid = toInt(m[2], 0);
    if (sid < 1 || nid < 1) continue;
    var after = text.slice(m.index, m.index + 500);
    var tag = after.slice(0, after.indexOf("</a>") + 4);
    var label = dsTrim(cleanText(tag.replace(/<a\b[^>]*>/i, "").replace(/<\/a>/gi, "")));
    if (!groups[sid]) groups[sid] = {};
    if (!groups[sid][nid]) {
      groups[sid][nid] = {
        sid: sid,
        nid: nid,
        title: label !== "" ? label : "第 " + nid + " 集"
      };
    }
  }
  var sids = Object.keys(groups);
  var best = [];
  var bestSid = 0;
  for (var i = 0; i < sids.length; i++) {
    var sidKey = toInt(sids[i], 0);
    var list = [];
    var nids = Object.keys(groups[sidKey]);
    for (var j = 0; j < nids.length; j++) list.push(groups[sidKey][nids[j]]);
    if (list.length > best.length || (list.length === best.length && (bestSid === 0 || sidKey < bestSid))) {
      best = list;
      bestSid = sidKey;
    }
  }
  if (best.length === 0) {
    var sid = cfg ? toInt(cfg.sid, 1) : 1;
    var nid = cfg ? toInt(cfg.nid, 1) : 1;
    if (sid < 1) sid = 1;
    if (nid < 1) nid = 1;
    best = [{ sid: sid, nid: nid, title: "正片" }];
  }
  best.sort(function (a, b) { return a.nid - b.nid; });
  var chapters = [];
  for (var k = 0; k < best.length; k++) {
    var item = best[k];
    chapters.push({
      id: item.sid + ":" + item.nid,
      title: String(item.title || ("第 " + (k + 1) + " 集")).slice(0, 128),
      number: k + 1,
      pageUrl: DS_BASE + "/index.php/vod/play/id/" + id + "/sid/" + item.sid + "/nid/" + item.nid + ".html"
    });
  }
  return chapters;
}

function dsDecryptUrl(raw, encrypt) {
  var text = dsTrim(raw);
  var mode = typeof encrypt === "number" ? encrypt : toInt(encrypt, 0);
  if (mode === 0) return text;
  if (mode !== 1 && mode !== 2) {
    throw SourceError("parse_error", "帝果播放地址加密方式暂不支持");
  }
  if (mode === 2) {
    try {
      text = crypto.base64Decode(text);
    } catch (e) {
      throw SourceError("parse_error", "帝果播放地址解码失败");
    }
  }
  try {
    return decodeURIComponent(text);
  } catch (e2) {
    throw SourceError("parse_error", "帝果播放地址解码失败");
  }
}

defineSource({
  categories: function () {
    var html = dsGet(DS_BASE + "/", DS_BASE + "/");
    var text = String(html || "");
    var items = [];
    var seen = {};
    var re = /<a\b[^>]*href=["'][^"']*\/index\.php\/vod\/type\/id\/(\d+)\.html["'][^>]*>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = re.exec(text)) !== null) {
      var id = m[1];
      var name = dsTrim(cleanText(m[2]));
      if (name === "" || name.length > 30 || seen[id]) continue;
      seen[id] = true;
      items.push({ id: id, name: name });
      if (items.length >= 32) break;
    }
    if (items.length === 0) {
      throw SourceError("parse_error", "帝果未解析到分类");
    }
    return items;
  },

  list: function (params) {
    var p = params || {};
    return dsCatalog(p.page, p.category, "");
  },

  search: function (params) {
    var p = params || {};
    var query = dsTrim(p.query);
    if (query === "") {
      return { items: [], page: 1, totalPages: 1, hasMore: false };
    }
    return dsCatalog(p.page, "1", query);
  },

  detail: function (params) {
    var p = params || {};
    var id = dsTrim(p.id);
    if (!/^\d+$/.test(id)) {
      throw SourceError("parse_error", "帝果视频 ID 无效");
    }
    var url = DS_BASE + "/index.php/vod/play/id/" + id + "/sid/1/nid/1.html";
    var html = dsGet(url, DS_BASE + "/");
    var cfg = dsPlayerConfig(html);
    var text = String(html || "");
    var title = "";
    if (cfg && cfg.vod_data && cfg.vod_data.vod_name) {
      title = dsTrim(cleanText(String(cfg.vod_data.vod_name)));
    }
    if (title === "") {
      var h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(text);
      if (h1) title = dsTrim(cleanText(h1[1]));
    }
    if (title === "") {
      var tm = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(text);
      if (tm) title = dsTrim(cleanText(tm[1])).split(/\s+[-|]\s+/)[0];
    }
    if (title === "" && !cfg) {
      throw SourceError("not_found", "帝果视频不存在或已下架");
    }
    if (title === "") title = "帝果视频 " + id;
    var cover = "";
    if (cfg && cfg.poster) cover = dsAbs(cfg.poster);
    if (cover === "") {
      var og = /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(text);
      if (og) cover = dsAbs(decodeEntities(og[1]));
    }
    if (cover === "") {
      var img = /<img\b[^>]*>/i.exec(text);
      if (img) cover = dsAbs(attr(img[0], "data-src") || attr(img[0], "src"));
    }
    var desc = "";
    if (cfg && cfg.vod_data) {
      desc = dsTrim(String(cfg.vod_data.vod_blurb || cfg.vod_data.vod_content || ""));
    }
    if (desc === "") {
      var meta = /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i.exec(text);
      if (meta) desc = dsTrim(decodeEntities(meta[1]));
    }
    var drama = {
      dramaId: id,
      title: title.slice(0, 200),
      episodes: 0
    };
    if (cover !== "" && /^https?:\/\//i.test(cover)) drama.cover = cover;
    if (desc !== "") drama.description = dsTrim(cleanText(desc)).slice(0, 500);
    if (cfg && cfg.vod_data && cfg.vod_data.vod_class) {
      var cls = String(cfg.vod_data.vod_class);
      var parts = cls.split(/[,，、]/);
      var tags = [];
      for (var i = 0; i < parts.length; i++) {
        var tag = dsTrim(parts[i]);
        if (tag !== "" && tags.indexOf(tag) < 0) tags.push(tag);
      }
      if (tags.length > 0) {
        drama.tags = tags;
        drama.categoryName = tags[0];
      }
    }
    var chapters = dsChapters(html, id, cfg);
    if (chapters.length === 0) {
      throw SourceError("not_found", "帝果该视频暂无可播放分集");
    }
    drama.episodes = chapters.length;
    return { drama: drama, chapters: chapters };
  },

  resolve: function (params) {
    var p = params || {};
    var drama = p.drama || {};
    var chapter = p.chapter || {};
    var id = dsTrim(drama.dramaId != null ? drama.dramaId : p.id);
    if (!/^\d+$/.test(id)) {
      throw SourceError("parse_error", "帝果视频 ID 无效");
    }
    var cm = /^(\d+):(\d+)$/.exec(dsTrim(chapter.id));
    var sid = cm ? toInt(cm[1], 1) : 1;
    var nid = cm ? toInt(cm[2], 1) : 1;
    if (sid < 1) sid = 1;
    if (nid < 1) nid = 1;
    var pageUrl = DS_BASE + "/index.php/vod/play/id/" + id + "/sid/" + sid + "/nid/" + nid + ".html";
    if (typeof chapter.pageUrl === "string" && chapter.pageUrl.indexOf(DS_BASE) === 0) pageUrl = chapter.pageUrl;
    var playerUrl = DS_BASE + "/index.php/vod/player/id/" + id + "/sid/" + sid + "/nid/" + nid + ".html";
    var html = dsGet(playerUrl, pageUrl);
    var cfg = dsPlayerConfig(html);
    if (!cfg) {
      var playHtml = dsGet(pageUrl, DS_BASE + "/");
      cfg = dsPlayerConfig(playHtml);
      if (!cfg && (playHtml.indexOf("VIP会员专享") >= 0 || playHtml.indexOf("/user/login") >= 0)) {
        throw SourceError("auth_required", "帝果该视频需要 VIP 会员或登录后播放");
      }
    }
    if (!cfg) {
      throw SourceError("parse_error", "帝果播放器配置解析失败");
    }
    var raw = dsTrim(String(cfg.url || ""));
    if (raw === "" && cfg.poster) {
      var poster = dsTrim(String(cfg.poster));
      if (poster !== "") raw = poster.replace(/\/[^\/]+$/, "/1000k/index.m3u8");
    }
    if (raw === "") {
      throw SourceError("not_found", "帝果该集暂无可用播放地址");
    }
    var decoded = dsDecryptUrl(raw, cfg.encrypt);
    if (decoded === "") {
      throw SourceError("parse_error", "帝果播放地址为空");
    }
    var url = joinURL(DS_BASE + "/", decoded);
    if (!/^https?:\/\//i.test(url) || !/\.(?:m3u8|mp4)(?:$|[?#])/i.test(url)) {
      throw SourceError("parse_error", "帝果未解析到有效播放地址");
    }
    return {
      url: url,
      format: /\.m3u8(?:$|\?)/i.test(url) ? "hls" : "mp4",
      headers: { "Referer": pageUrl }
    };
  }
});
