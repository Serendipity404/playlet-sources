var CL_BASE = "https://mjv011.com";
var CL_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
var CL_CATS = [
  { id: "chinese", name: "中文字幕" },
  { id: "censored", name: "有码" },
  { id: "uncensored", name: "无码" },
  { id: "reducing-mosaic", name: "无码破解" },
  { id: "amateurjav", name: "素人" },
  { id: "dt", name: "童贞" },
  { id: "animation", name: "动漫" },
  { id: "CensoredAnimation", name: "有码动漫" },
  { id: "UncensoredAnimation", name: "无码动漫" },
  { id: "tdAnimation", name: "3D动漫" }
];

function clTrim(value) {
  return String(value == null ? "" : value).replace(/^\s+|\s+$/g, "");
}

function clCatName(type) {
  for (var i = 0; i < CL_CATS.length; i++) {
    if (CL_CATS[i].id === type) return CL_CATS[i].name;
  }
  return type;
}

function clHeaders(referer) {
  return {
    "User-Agent": CL_UA,
    "Accept-Language": "zh-CN,zh;q=0.9",
    "Cookie": "YES_Eighteen=IamOverEighteenYearsOld",
    "Referer": referer || (CL_BASE + "/")
  };
}

function clGet(path, referer) {
  var url = path.indexOf("http://") === 0 || path.indexOf("https://") === 0 ? path : CL_BASE + path;
  var res = http.request({
    method: "GET",
    url: url,
    headers: clHeaders(referer),
    timeoutMs: 15000
  });
  if (!res || res.status < 200 || res.status >= 400) {
    var status = res ? res.status : 0;
    if (status === 403 || status === 429) {
      throw SourceError("blocked", "潮流AV 访问受限（HTTP " + status + "）");
    }
    throw SourceError("network_error", "潮流AV 请求失败（HTTP " + status + "）");
  }
  var body = String(res.body || "");
  if (body.indexOf("Just a moment") >= 0 || body.indexOf("cf-chl-") >= 0) {
    throw SourceError("blocked", "潮流AV 被站点防护拦截");
  }
  if (body.length < 6000 && body.indexOf("scale_content") >= 0 && body.indexOf("_content/") < 0) {
    throw SourceError("blocked", "潮流AV 需要确认年龄后才能访问");
  }
  return body;
}

function clAbs(value) {
  var v = clTrim(value);
  if (v === "") return "";
  return joinURL(CL_BASE + "/", v);
}

function clParseCards(html) {
  var text = String(html || "");
  var starts = [];
  var reStart = /<div\b[^>]*class=["'][^"']*\bpost\b[^"']*["'][^>]*>/gi;
  var m;
  while ((m = reStart.exec(text)) !== null) {
    starts.push(m.index);
    if (m.index === reStart.lastIndex) reStart.lastIndex++;
  }
  var items = [];
  var seen = {};
  for (var i = 0; i < starts.length; i++) {
    var end = i + 1 < starts.length ? starts[i + 1] : text.length;
    var block = text.slice(starts[i], end);
    var hrefMatch = /href=["']([^"']+)["']/gi.exec(block);
    var found = null;
    var hre;
    while ((hre = /href=["']([^"']+)["']/gi.exec(block)) !== null) {
      var hm = /\/zh\/([A-Za-z0-9-]+)_content\/(\d+)\/([^"'\/?#]+)\.html/i.exec(hre[1]);
      if (hm) {
        found = hm;
        break;
      }
    }
    if (!found) continue;
    var type = found[1];
    var num = found[2];
    var slug = found[3];
    var id = type + "_content/" + num + "/" + slug;
    if (seen[id]) continue;
    seen[id] = true;
    var title = "";
    var tm = /<h3[^>]*>([\s\S]*?)<\/h3>/i.exec(block);
    if (tm) title = clTrim(cleanText(tm[1]));
    if (title === "") {
      var anchorTitle = /<a\b[^>]*title=["']([^"']+)["']/i.exec(block);
      if (anchorTitle) title = clTrim(decodeEntities(anchorTitle[1]));
    }
    if (title === "") {
      var altM = /<img\b[^>]*alt=["']([^"']+)["']/i.exec(block);
      if (altM) title = clTrim(decodeEntities(altM[1]));
    }
    if (title === "") title = id;
    var cover = "";
    var imgM = /<img\b[^>]*>/i.exec(block);
    if (imgM) {
      cover = clTrim(attr(imgM[0], "data-original"));
      if (cover === "") cover = clTrim(attr(imgM[0], "data-src"));
      if (cover === "") cover = clTrim(attr(imgM[0], "src"));
    }
    if (cover === "") {
      var videoM = /<video\b[^>]*>/i.exec(block);
      if (videoM) cover = clTrim(attr(videoM[0], "poster"));
    }
    var drama = {
      dramaId: id,
      title: title.slice(0, 160),
      episodes: 1,
      categoryName: clCatName(type)
    };
    if (cover !== "") {
      var coverUrl = clAbs(cover);
      if (/^https?:\/\//i.test(coverUrl)) drama.cover = coverUrl;
    }
    items.push(drama);
    if (items.length >= 100) break;
  }
  return items;
}

function clMaxPage(html, type, isSearch, encoded) {
  var text = String(html || "");
  var max = 1;
  var re;
  if (isSearch) {
    re = new RegExp("/zh/fc_search/all/" + encoded.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "/(\\d+)\\.html", "gi");
  } else {
    re = new RegExp("/zh/" + type.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "_list/all/(\\d+)\\.html", "gi");
  }
  var m;
  while ((m = re.exec(text)) !== null) {
    var n = toInt(m[1], 0);
    if (n > max && n < 100000) max = n;
  }
  return max;
}

function clCatalog(pageValue, categoryValue, queryValue) {
  var page = toInt(pageValue, 1);
  if (page < 1) page = 1;
  var type = clTrim(categoryValue);
  var valid = false;
  for (var i = 0; i < CL_CATS.length; i++) {
    if (CL_CATS[i].id === type) valid = true;
  }
  if (!valid) type = "chinese";
  var query = clTrim(queryValue);
  var html;
  var max;
  var encoded = "";
  if (query !== "") {
    encoded = encodeURIComponent(query).replace(/%20/g, "+");
    var searchPath = "/zh/fc_search/all/" + encoded + "/" + page + ".html";
    html = clGet(searchPath, CL_BASE + "/");
    var itemsS = clParseCards(html);
    max = clMaxPage(html, type, true, encoded);
    if (max < page) max = page;
    return {
      items: itemsS,
      page: page,
      totalPages: max,
      hasMore: page < max
    };
  }
  var listPath = "/zh/" + type + "_list/all/" + page + ".html";
  html = clGet(listPath, CL_BASE + "/");
  var items = clParseCards(html);
  max = clMaxPage(html, type, false, "");
  if (max < page) max = page;
  return {
    items: items,
    page: page,
    totalPages: max,
    hasMore: page < max
  };
}

function clJsonString(block, key) {
  var re = new RegExp('"' + key + '"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"', "i");
  var m = re.exec(block || "");
  if (!m) return "";
  try {
    return String(JSON.parse('"' + m[1] + '"'));
  } catch (e) {
    return clTrim(m[1]);
  }
}

function clValidId(id) {
  return /^[A-Za-z0-9-]+_content\/\d+\/[A-Za-z0-9._%-]+$/.test(id);
}

function clDetailHtml(id) {
  var cacheKey = "cl_page:" + id;
  var cached = cache.get(cacheKey);
  if (typeof cached === "string" && cached.length > 100) return cached;
  var url = CL_BASE + "/zh/" + id + ".html";
  var html = clGet(url, CL_BASE + "/");
  cache.set(cacheKey, html, 300);
  return html;
}

function clParseDetail(id, html) {
  var text = String(html || "");
  var ld = "";
  var ldm = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i.exec(text);
  if (ldm) ld = ldm[1];
  var title = clJsonString(ld, "name");
  if (title === "") {
    var h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(text);
    if (h1) title = clTrim(cleanText(h1[1]));
  }
  if (title === "") {
    var tm = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(text);
    if (tm) title = clTrim(cleanText(tm[1])).split(/\s+[-|]\s+/)[0];
  }
  if (title === "") throw SourceError("not_found", "潮流AV 视频不存在或已下架");
  var cover = clJsonString(ld, "thumbnailUrl");
  if (cover === "") cover = clJsonString(ld, "contentUrl");
  if (cover === "") {
    var og = /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(text);
    if (og) cover = decodeEntities(og[1]);
  }
  if (cover === "") {
    var vm = /<video\b[^>]*>/i.exec(text);
    if (vm) cover = attr(vm[0], "poster");
  }
  var desc = clJsonString(ld, "description");
  if (desc === "") {
    var meta = /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i.exec(text);
    if (meta) desc = decodeEntities(meta[1]);
  }
  var drama = {
    dramaId: id,
    title: clTrim(title).slice(0, 200),
    episodes: 1
  };
  if (cover !== "") {
    var cu = clAbs(cover);
    if (/^https?:\/\//i.test(cu)) drama.cover = cu;
  }
  if (desc !== "") drama.description = clTrim(cleanText(desc)).slice(0, 500);
  var kw = clJsonString(ld, "keywords");
  if (kw !== "") {
    var parts = kw.split(/[,，、]/);
    var tags = [];
    for (var i = 0; i < parts.length; i++) {
      var tag = clTrim(parts[i]);
      if (tag !== "" && tags.indexOf(tag) < 0) tags.push(tag);
    }
    if (tags.length > 0) drama.tags = tags;
  }
  var pageUrl = CL_BASE + "/zh/" + id + ".html";
  return {
    drama: drama,
    chapters: [{ id: "main", title: "正片", number: 1, pageUrl: pageUrl }]
  };
}

function clParseConsts(html) {
  var text = String(html || "");
  var out = { key: "0123456789abcdef", iv: "0123456789abcdef", base: 11, xor: 18 };
  var km = /argdeqweqweqwe\s*=\s*['"]([0-9a-f]{16})['"]/i.exec(text);
  if (!km) km = /hdddedd252\s*=\s*['"]([0-9a-f]{16})['"]/i.exec(text);
  var im = /argdeqweqweqww\s*=\s*['"]([0-9a-f]{16})['"]/i.exec(text);
  if (!im) im = /hdddedg252\s*=\s*['"]([0-9a-f]{16})['"]/i.exec(text);
  var bm = /hcdeedg252\s*=\s*(\d+)/i.exec(text);
  var xm = /hadeedg252\s*=\s*(\d+)/i.exec(text);
  if (km) out.key = km[1];
  if (im) out.iv = im[1];
  if (bm) out.base = toInt(bm[1], 11);
  if (xm) out.xor = toInt(xm[1], 18);
  if (out.base > 25) out.base = out.base % 25;
  if (out.base < 2) out.base = 11;
  return out;
}

function clParseMvarr(html) {
  var text = String(html || "");
  var out = [];
  var seen = {};
  var re = /mvarr\[['"]?([\w.]+)['"]?\]\s*=\s*\[([\s\S]*?)\];/g;
  var m;
  while ((m = re.exec(text)) !== null) {
    var key = m[1];
    var body = m[2] || "";
    if (seen[key]) continue;
    var enc = "";
    var sr = /['"]([0-9A-Za-z]{20,})['"]/g;
    var sm;
    while ((sm = sr.exec(body)) !== null) {
      if (sm[1].length > enc.length) enc = sm[1];
    }
    if (enc === "") continue;
    seen[key] = true;
    var rm = /numresolution=(\d+)/i.exec(body);
    var res = rm ? toInt(rm[1], 1080) : (/1080/.test(key) || /1080/.test(body) ? 1080 : (/480/.test(key) || /480/.test(body) ? 480 : 720));
    out.push({ key: key, enc: enc, res: res });
  }
  var reObj = /mvarr\[['"]?([\w.]+)['"]?\]\s*=\s*\{([\s\S]*?)\};/g;
  while ((m = reObj.exec(text)) !== null) {
    var okey = m[1];
    var obody = m[2] || "";
    if (seen[okey]) continue;
    var oenc = "";
    var osr = /['"]([0-9A-Za-z]{20,})['"]/g;
    var osm;
    while ((osm = osr.exec(obody)) !== null) {
      if (osm[1].length > oenc.length) oenc = osm[1];
    }
    if (oenc === "") continue;
    seen[okey] = true;
    var orm = /numresolution=(\d+)/i.exec(obody);
    out.push({ key: okey, enc: oenc, res: orm ? toInt(orm[1], 1080) : 1080 });
  }
  out.sort(function (a, b) { return b.res - a.res; });
  return out;
}

function clDecrypto(enc, base, xor) {
  if (base > 25) base = base % 25;
  if (base < 2) base = 11;
  var sep = String.fromCharCode(base + 97);
  var parts = String(enc).split(sep);
  var out = "";
  for (var i = 0; i < parts.length; i++) {
    if (parts[i] === "") continue;
    var v = parseInt(parts[i], base);
    if (isNaN(v)) return "";
    var ch = (v ^ xor) & 255;
    if (ch < 32 || ch > 126) return "";
    out += String.fromCharCode(ch);
  }
  return out;
}

function clDecodePlayId(enc, consts) {
  var candidates = [];
  var primary = clDecrypto(enc, consts.base, consts.xor);
  if (primary !== "" && /^[A-Za-z0-9+/]+={0,2}$/.test(primary)) candidates.push(primary);
  if (candidates.length === 0) {
    throw SourceError("parse_error", "潮流AV 播放参数解码失败");
  }
  for (var i = 0; i < candidates.length; i++) {
    try {
      var plain = crypto.aesDecrypt(consts.key, consts.iv, candidates[i], "cbc");
      var id = String(plain || "").replace(/[^A-Za-z0-9\-_.]/g, "");
      if (id.length >= 8) return id;
    } catch (e) {}
  }
  throw SourceError("parse_error", "潮流AV 播放地址解密失败");
}

function clExtractTagUrls(html, pageUrl) {
  var text = String(html || "");
  var found = [];
  var seen = {};
  var re = /<(?:video|source)\b[^>]*?(?:src|data-src)\s*=\s*["']([^"']+)["'][^>]*>/gi;
  var m;
  while ((m = re.exec(text)) !== null) {
    var raw = decodeEntities(clTrim(m[1]));
    if (raw === "") continue;
    if (raw.indexOf("//") === 0) raw = "https:" + raw;
    var abs = joinURL(pageUrl || (CL_BASE + "/"), raw);
    if (!/^https?:\/\//i.test(abs)) continue;
    if (!/\.(?:m3u8|mp4)(?:$|[?#])/i.test(abs)) continue;
    if (seen[abs]) continue;
    seen[abs] = true;
    found.push(abs);
  }
  return found;
}

function clExtractUrls(html, pageUrl) {
  var text = String(html || "").replace(/\\\//g, "/");
  var found = [];
  var seen = {};
  function add(raw) {
    var val = decodeEntities(clTrim(raw));
    if (val === "") return;
    if (val.indexOf("//") === 0) val = "https:" + val;
    var abs = joinURL(pageUrl || (CL_BASE + "/"), val);
    if (!/^https?:\/\//i.test(abs)) return;
    if (!/\.(?:m3u8|mp4)(?:$|[?#])/i.test(abs)) return;
    if (seen[abs]) return;
    seen[abs] = true;
    found.push(abs);
  }
  var re1 = /https?:\/\/[^"'\s<>\\]+?\.(?:m3u8|mp4)(?:\?[^"'\s<>]*)?/gi;
  var m;
  while ((m = re1.exec(text)) !== null) add(m[0]);
  var re2 = /["']([^"']+\.(?:m3u8|mp4)(?:\?[^"']*)?)["']/gi;
  while ((m = re2.exec(text)) !== null) add(m[1]);
  return found;
}

defineSource({
  categories: function () {
    var out = [];
    for (var i = 0; i < CL_CATS.length; i++) {
      out.push({ id: CL_CATS[i].id, name: CL_CATS[i].name });
    }
    return out;
  },

  list: function (params) {
    var p = params || {};
    return clCatalog(p.page, p.category, "");
  },

  search: function (params) {
    var p = params || {};
    var query = clTrim(p.query);
    if (query === "") {
      return { items: [], page: 1, totalPages: 1, hasMore: false };
    }
    return clCatalog(p.page, "chinese", query);
  },

  detail: function (params) {
    var p = params || {};
    var id = clTrim(p.id);
    if (!clValidId(id)) {
      throw SourceError("parse_error", "潮流AV 视频 ID 无效");
    }
    var html = clDetailHtml(id);
    return clParseDetail(id, html);
  },

  resolve: function (params) {
    var p = params || {};
    var drama = p.drama || {};
    var id = clTrim(drama.dramaId != null ? drama.dramaId : p.id);
    if (!clValidId(id)) {
      throw SourceError("parse_error", "潮流AV 视频 ID 无效");
    }
    var detailUrl = CL_BASE + "/zh/" + id + ".html";
    var html = clDetailHtml(id);
    var direct = clExtractTagUrls(html, detailUrl);
    var entries = clParseMvarr(html);
    if (entries.length === 0) {
      if (direct.length > 0) {
        return {
          url: direct[0],
          format: /\.m3u8(?:$|\?)/i.test(direct[0]) ? "hls" : "mp4",
          headers: { "Referer": detailUrl }
        };
      }
      throw SourceError("parse_error", "潮流AV 未找到播放信息，可能需要刷新详情");
    }
    var consts = clParseConsts(html);
    var wanted = toInt(p.quality, 0);
    var order = entries.slice(0);
    if (wanted > 0) {
      order.sort(function (a, b) {
        var da = Math.abs(a.res - wanted);
        var db = Math.abs(b.res - wanted);
        if (da !== db) return da - db;
        return b.res - a.res;
      });
    }
    var lastError = null;
    for (var i = 0; i < order.length; i++) {
      var entry = order[i];
      try {
        var playId = clDecodePlayId(entry.enc, consts);
        var playerUrl = CL_BASE + "/js/player/play.php?numresolution=" + entry.res + "&id=" + encodeURIComponent(playId);
        var playerHtml = clGet(playerUrl, detailUrl);
        var urls = clExtractUrls(playerHtml, playerUrl);
        if (urls.length > 0) {
          var chosen = urls[0];
          return {
            url: chosen,
            format: /\.m3u8(?:$|\?)/i.test(chosen) ? "hls" : "mp4",
            quality: entry.res,
            headers: { "Referer": detailUrl }
          };
        }
        lastError = SourceError("parse_error", "潮流AV 播放器未返回有效地址");
      } catch (e) {
        lastError = e;
      }
    }
    if (direct.length > 0) {
      return {
        url: direct[0],
        format: /\.m3u8(?:$|\?)/i.test(direct[0]) ? "hls" : "mp4",
        headers: { "Referer": detailUrl }
      };
    }
    if (lastError && lastError.code) throw lastError;
    throw SourceError("parse_error", "潮流AV 播放地址解析失败");
  }
});
