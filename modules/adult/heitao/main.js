var HT_BASE = "https://heitaodj.com";
var HT_UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
var HT_COOKIE = "heitao_age_confirmed=1";

function htTrim(value) {
  return String(value == null ? "" : value).replace(/^\s+|\s+$/g, "");
}

function htHeaders(referer) {
  return {
    "User-Agent": HT_UA,
    "Accept-Language": "zh-CN,zh;q=0.9",
    "Cookie": HT_COOKIE,
    "Referer": referer || (HT_BASE + "/")
  };
}

function htGet(url, referer) {
  var res = http.request({
    method: "GET",
    url: url,
    headers: htHeaders(referer),
    timeoutMs: 15000
  });
  if (!res || res.status < 200 || res.status >= 400) {
    var status = res ? res.status : 0;
    if (status === 403 || status === 429) {
      throw SourceError("blocked", "黑桃访问受限（HTTP " + status + "）");
    }
    throw SourceError("network_error", "黑桃请求失败（HTTP " + status + "）");
  }
  var body = String(res.body || "");
  if (body.indexOf("Just a moment") >= 0 || body.indexOf("cf-chl-") >= 0) {
    throw SourceError("blocked", "黑桃被站点防护拦截");
  }
  return body;
}

function htAbs(value) {
  var v = htTrim(value);
  if (v === "") return "";
  return joinURL(HT_BASE + "/", v);
}

function htMeta(html, key) {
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

function htParseCards(html) {
  var text = String(html || "");
  var items = [];
  var seen = {};
  var re = /<li\b[^>]*class=["'][^"']*m-item[^"']*["'][^>]*>([\s\S]*?)<\/li>/gi;
  var m;
  while ((m = re.exec(text)) !== null) {
    var block = m[1] || "";
    var hm = /\/index\.php\/vod\/detail\/id\/(\d+)\.html/i.exec(block);
    if (!hm) continue;
    var id = hm[1];
    if (seen[id]) continue;
    seen[id] = true;
    var title = "";
    var thumb = /<a\b[^>]*class=["'][^"']*thumb[^"']*["'][^>]*>/i.exec(block);
    if (thumb) title = htTrim(decodeEntities(attr(thumb[0], "title")));
    if (title === "") {
      var h3 = /<h3\b[^>]*>([\s\S]*?)<\/h3>/i.exec(block);
      if (h3) title = htTrim(cleanText(h3[1]));
    }
    if (title === "") {
      var alt = /<img\b[^>]*alt=["']([^"']+)["']/i.exec(block);
      if (alt) title = htTrim(decodeEntities(alt[1]));
    }
    if (title === "") title = "黑桃短剧 " + id;
    var drama = {
      dramaId: id,
      title: title.slice(0, 180),
      episodes: 0
    };
    var imgM = /<img\b[^>]*>/i.exec(block);
    if (imgM) {
      var cover = htTrim(attr(imgM[0], "src"));
      if (cover === "") cover = htTrim(attr(imgM[0], "data-src"));
      if (cover !== "") {
        var cu = htAbs(cover);
        if (/^https?:\/\//i.test(cu)) drama.cover = cu;
      }
    }
    var labelM = /<span[^>]*class=["'][^"']*label[^"']*["'][^>]*>([\s\S]*?)<\/span>/i.exec(block);
    if (labelM) {
      var label = htTrim(cleanText(labelM[1]));
      if (label !== "") {
        drama.badge = label.slice(0, 40);
        var num = toInt(label.replace(/[^0-9]/g, ""), 0);
        if (num > 0) drama.episodes = num;
      }
    }
    var desM = /<p[^>]*class=["'][^"']*des[^"']*["'][^>]*>([\s\S]*?)<\/p>/i.exec(block);
    if (desM) {
      var cat = htTrim(cleanText(desM[1]));
      if (cat !== "") drama.categoryName = cat.slice(0, 30);
    }
    items.push(drama);
    if (items.length >= 100) break;
  }
  return items;
}

function htMaxPage(html, page) {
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

function htCatalog(pageValue, categoryValue, queryValue) {
  var page = toInt(pageValue, 1);
  if (page < 1) page = 1;
  var query = htTrim(queryValue);
  var url;
  if (query !== "") {
    var escaped = encodeURIComponent(query);
    url = page <= 1 ?
      HT_BASE + "/index.php/vod/search/wd/" + escaped + ".html" :
      HT_BASE + "/index.php/vod/search/page/" + page + "/wd/" + escaped + ".html";
  } else {
    var cat = htTrim(categoryValue);
    if (cat !== "" && !/^\d+$/.test(cat)) cat = "";
    var show = HT_BASE + "/index.php/vod/show";
    if (cat !== "") show += "/id/" + cat;
    url = page <= 1 ? show + ".html" : show + "/page/" + page + ".html";
  }
  var html = htGet(url, HT_BASE + "/");
  var items = htParseCards(html);
  var max = htMaxPage(html, page);
  return {
    items: items,
    page: page,
    totalPages: max,
    hasMore: page < max
  };
}

function htExtractObject(text, marker) {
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

function htChapters(html, id) {
  var text = String(html || "");
  var re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  var m;
  var groups = {};
  var seen = {};
  var epRe = new RegExp("/index\\.php/vod/play/id/" + id + "/sid/(\\d+)/nid/(\\d+)\\.html", "i");
  while ((m = re.exec(text)) !== null) {
    var href = attr("<a " + (m[1] || "") + ">", "href");
    var em = epRe.exec(href);
    if (!em) continue;
    var sid = toInt(em[1], 0);
    var nid = toInt(em[2], 0);
    if (sid < 1 || nid < 1) continue;
    var key = sid + ":" + nid;
    if (seen[key]) continue;
    seen[key] = true;
    var label = htTrim(cleanText(m[2]));
    if (!groups[sid]) groups[sid] = [];
    groups[sid].push({
      sid: sid,
      nid: nid,
      title: label !== "" ? label : "第 " + nid + " 集"
    });
  }
  var sids = Object.keys(groups);
  var best = [];
  var bestSid = 0;
  for (var i = 0; i < sids.length; i++) {
    var sidNum = toInt(sids[i], 0);
    var list = groups[sids[i]];
    if (list.length > best.length || (list.length === best.length && (bestSid === 0 || sidNum < bestSid))) {
      best = list;
      bestSid = sidNum;
    }
  }
  if (best.length === 0) return [];
  best.sort(function (a, b) { return a.nid - b.nid; });
  var chapters = [];
  for (var k = 0; k < best.length; k++) {
    var item = best[k];
    chapters.push({
      id: item.sid + ":" + item.nid,
      title: String(item.title).slice(0, 128),
      number: k + 1,
      pageUrl: HT_BASE + "/index.php/vod/player/id/" + id + "/nid/" + item.nid + "/sid/" + item.sid + ".html"
    });
  }
  return chapters;
}

function htDecodeUrl(raw, encrypt) {
  var text = htTrim(raw);
  var mode = typeof encrypt === "number" ? encrypt : toInt(encrypt, 0);
  if (mode === 0) return text;
  if (mode !== 1 && mode !== 2) {
    throw SourceError("parse_error", "黑桃播放地址加密方式暂不支持");
  }
  if (mode === 2) {
    try {
      text = crypto.base64Decode(text);
    } catch (e) {
      throw SourceError("parse_error", "黑桃播放地址解码失败");
    }
  }
  try {
    return decodeURIComponent(text);
  } catch (e2) {
    throw SourceError("parse_error", "黑桃播放地址解码失败");
  }
}

defineSource({
  categories: function () {
    var html = htGet(HT_BASE + "/", HT_BASE + "/");
    var text = String(html || "");
    var items = [];
    var seen = {};
    var re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = re.exec(text)) !== null) {
      var href = attr("<a " + (m[1] || "") + ">", "href");
      var tm = /\/index\.php\/vod\/type\/id\/(\d+)\.html/i.exec(href);
      if (!tm) continue;
      var id = tm[1];
      var name = htTrim(cleanText(m[2]));
      if (name === "" || name.length > 30 || seen[id]) continue;
      seen[id] = true;
      items.push({ id: id, name: name });
      if (items.length >= 32) break;
    }
    if (items.length === 0) {
      throw SourceError("parse_error", "黑桃未解析到分类");
    }
    return items;
  },

  list: function (params) {
    var p = params || {};
    return htCatalog(p.page, p.category, "");
  },

  search: function (params) {
    var p = params || {};
    var query = htTrim(p.query);
    if (query === "") {
      return { items: [], page: 1, totalPages: 1, hasMore: false };
    }
    return htCatalog(p.page, "", query);
  },

  detail: function (params) {
    var p = params || {};
    var id = htTrim(p.id);
    if (!/^\d+$/.test(id)) {
      throw SourceError("parse_error", "黑桃视频 ID 无效");
    }
    var url = HT_BASE + "/index.php/vod/detail/id/" + id + ".html";
    var html = htGet(url, HT_BASE + "/");
    var text = String(html || "");
    var title = "";
    var h1 = /<h1\b[^>]*class=["'][^"']*title[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i.exec(text);
    if (h1) title = htTrim(cleanText(h1[1]));
    if (title === "") {
      var h1b = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(text);
      if (h1b) title = htTrim(cleanText(h1b[1]));
    }
    if (title === "") title = htTrim(cleanText(htMeta(html, "og:title"))).split(/\s+[-|]\s+/)[0];
    if (title === "") {
      var tm = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(text);
      if (tm) title = htTrim(cleanText(tm[1])).split(/\s+[-|]\s+/)[0];
    }
    if (title === "") throw SourceError("not_found", "黑桃视频不存在或已下架");
    var cover = "";
    var thumbM = /<div\b[^>]*class=["'][^"']*thumb[^"']*["'][^>]*>[\s\S]*?<img\b[^>]*>/i.exec(text);
    if (thumbM) {
      var imgTag = /<img\b[^>]*>/i.exec(thumbM[0]);
      if (imgTag) cover = attr(imgTag[0], "src") || attr(imgTag[0], "data-src");
    }
    if (cover === "") cover = htMeta(html, "og:image");
    var desc = "";
    var dm = /<p\b[^>]*class=["'][^"']*intro-desc[^"']*["'][^>]*>([\s\S]*?)<\/p>/i.exec(text);
    if (dm) desc = htTrim(cleanText(dm[1])).replace(/^简介[:：]\s*/, "");
    if (desc === "") desc = htTrim(cleanText(htMeta(html, "description")));
    var tags = [];
    var tagsBlock = /<div\b[^>]*class=["'][^"']*detail-tags[^"']*["'][^>]*>([\s\S]*?)<\/div>/i.exec(text);
    if (tagsBlock) {
      var tr = /<a\b[^>]*>([\s\S]*?)<\/a>/gi;
      var tmatch;
      while ((tmatch = tr.exec(tagsBlock[1])) !== null) {
        var tag = htTrim(cleanText(tmatch[1]));
        if (tag !== "" && tags.indexOf(tag) < 0) tags.push(tag);
      }
    }
    var categoryName = "";
    var cm = /<label>分类[:：]<\/label>\s*<a\b[^>]*>([\s\S]*?)<\/a>/i.exec(text);
    if (cm) categoryName = htTrim(cleanText(cm[1]));
    var chapters = htChapters(html, id);
    if (chapters.length === 0) {
      throw SourceError("parse_error", "黑桃未找到播放列表");
    }
    var drama = {
      dramaId: id,
      title: title.slice(0, 200),
      episodes: chapters.length
    };
    if (cover !== "") {
      var cu = htAbs(cover);
      if (/^https?:\/\//i.test(cu)) drama.cover = cu;
    }
    if (desc !== "") drama.description = desc.slice(0, 500);
    if (tags.length > 0) drama.tags = tags;
    if (categoryName !== "") drama.categoryName = categoryName.slice(0, 40);
    return { drama: drama, chapters: chapters };
  },

  resolve: function (params) {
    var p = params || {};
    var drama = p.drama || {};
    var chapter = p.chapter || {};
    var id = htTrim(drama.dramaId != null ? drama.dramaId : p.id);
    if (!/^\d+$/.test(id)) {
      throw SourceError("parse_error", "黑桃视频 ID 无效");
    }
    var cm = /^(\d+):(\d+)$/.exec(htTrim(chapter.id));
    var sid = cm ? toInt(cm[1], 1) : 1;
    var nid = cm ? toInt(cm[2], 1) : 1;
    if (sid < 1) sid = 1;
    if (nid < 1) nid = 1;
    var playerUrl = HT_BASE + "/index.php/vod/player/id/" + id + "/nid/" + nid + "/sid/" + sid + ".html";
    if (typeof chapter.pageUrl === "string" && chapter.pageUrl.indexOf(HT_BASE + "/index.php/vod/player/id/") === 0) {
      playerUrl = chapter.pageUrl;
    }
    var playUrl = HT_BASE + "/index.php/vod/play/id/" + id + "/sid/" + sid + "/nid/" + nid + ".html";
    var html = htGet(playerUrl, playUrl);
    if (html.indexOf("pw-gate") >= 0 || html.indexOf("本片为会员专享") >= 0 || html.indexOf("/index.php/user/login") >= 0) {
      throw SourceError("auth_required", "黑桃该集需要会员或登录后播放");
    }
    var cfg = htExtractObject(html, "player_aaaa");
    if (!cfg) {
      throw SourceError("parse_error", "黑桃播放器配置解析失败");
    }
    var raw = htTrim(String(cfg.url || ""));
    if (raw === "") {
      if (cfg.locked === true || (cfg.preview === true && cfg.locked === true)) {
        throw SourceError("auth_required", "黑桃该集需要会员或登录后播放");
      }
      throw SourceError("not_found", "黑桃该集暂无可用播放地址");
    }
    var decoded = htDecodeUrl(raw, cfg.encrypt);
    if (decoded === "") {
      throw SourceError("parse_error", "黑桃播放地址为空");
    }
    var url = decoded;
    if (url.indexOf("//") === 0) url = "https:" + url;
    else if (!/^https?:\/\//i.test(url)) url = joinURL(HT_BASE + "/", url);
    if (!/^https?:\/\//i.test(url)) {
      throw SourceError("parse_error", "黑桃播放地址无效");
    }
    return {
      url: url,
      format: /\.m3u8(?:$|\?)/i.test(url) ? "hls" : "mp4",
      headers: { "Referer": playUrl, "User-Agent": HT_UA }
    };
  }
});
