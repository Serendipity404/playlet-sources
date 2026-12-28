var BX_BASE = "https://bh4066.top";
var BX_UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
var BX_KEY_HEX = "f6322fa1c064370ea40c8cdc20649f8e";
var BX_LIMIT = 20;

function bxTrim(value) {
  return String(value == null ? "" : value).replace(/^\s+|\s+$/g, "");
}

function bxKeyBytes() {
  var out = [];
  for (var i = 0; i < BX_KEY_HEX.length; i += 2) {
    out.push(parseInt(BX_KEY_HEX.substr(i, 2), 16));
  }
  return out;
}

function bxHexBytes(hex) {
  var out = [];
  for (var i = 0; i < hex.length; i += 2) {
    out.push(parseInt(hex.substr(i, 2), 16));
  }
  return out;
}

function bxBase64(bytes) {
  var chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  var out = "";
  for (var i = 0; i < bytes.length; i += 3) {
    var b0 = bytes[i] & 255;
    var b1 = i + 1 < bytes.length ? bytes[i + 1] & 255 : 0;
    var b2 = i + 2 < bytes.length ? bytes[i + 2] & 255 : 0;
    var n = (b0 << 16) | (b1 << 8) | b2;
    out += chars.charAt((n >> 18) & 63);
    out += chars.charAt((n >> 12) & 63);
    out += i + 1 < bytes.length ? chars.charAt((n >> 6) & 63) : "=";
    out += i + 2 < bytes.length ? chars.charAt(n & 63) : "=";
  }
  return out;
}

function bxDecryptHex(hex) {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length < 64 || hex.length % 2 !== 0) {
    throw SourceError("parse_error", "笔盒接口数据格式异常");
  }
  var raw = bxHexBytes(hex);
  if (raw.length < 32 || (raw.length - 16) % 16 !== 0) {
    throw SourceError("parse_error", "笔盒接口数据长度异常");
  }
  var iv = raw.slice(0, 16);
  var body = bxBase64(raw.slice(16));
  var plain = "";
  try {
    plain = crypto.aesDecrypt(bxKeyBytes(), iv, body, "cbc");
  } catch (e) {
    throw SourceError("parse_error", "笔盒接口数据解密失败");
  }
  try {
    return JSON.parse(plain);
  } catch (e2) {
    throw SourceError("parse_error", "笔盒接口数据解析失败");
  }
}

function bxRequest(path, method, payload) {
  var headers = {
    "User-Agent": BX_UA,
    "Accept-Language": "zh-CN,zh;q=0.9",
    "Referer": BX_BASE + "/home"
  };
  var body = "";
  if (method === "POST") {
    headers["Content-Type"] = "application/json";
    headers["Accept"] = "application/json";
    body = JSON.stringify(payload || {});
  }
  var res = http.request({
    method: method || "GET",
    url: BX_BASE + path,
    headers: headers,
    body: body,
    timeoutMs: 15000
  });
  if (!res || res.status < 200 || res.status >= 400) {
    var status = res ? res.status : 0;
    if (status === 403 || status === 429) {
      throw SourceError("rate_limited", "笔盒访问受限，请稍后再试");
    }
    throw SourceError("network_error", "笔盒请求失败（HTTP " + status + "）");
  }
  var text = String(res.body || "");
  if (text.charCodeAt(0) === 31 && text.charCodeAt(1) === 139) {
    throw SourceError("upstream_changed", "笔盒接口返回了压缩数据");
  }
  var envelope;
  try {
    envelope = JSON.parse(text);
  } catch (e) {
    throw SourceError("parse_error", "笔盒接口返回的不是有效 JSON");
  }
  if (!envelope || String(envelope.code) !== "200") {
    throw SourceError("upstream_changed", "笔盒接口提示：" + bxTrim(cleanText(String(envelope && envelope.msg ? envelope.msg : "请求失败"))).slice(0, 100));
  }
  var value = envelope.data;
  if (typeof value === "string" && /^[0-9a-fA-F]{64,}$/.test(value)) {
    value = bxDecryptHex(value);
  }
  return { value: value, site: BX_BASE };
}

function bxAbs(value) {
  var v = bxTrim(value);
  if (v === "") return "";
  return joinURL(BX_BASE + "/", v);
}

function bxPlayGroups(row) {
  var source = null;
  if (row && row.vodPlaySource != null) source = row.vodPlaySource;
  if (source == null && row && row.vodPlay != null) source = row.vodPlay;
  var out = [];
  if (Array.isArray(source)) {
    out.push({ name: "line", entries: source });
    return out;
  }
  if (typeof source === "string" && bxTrim(source) !== "") {
    out.push({ name: "line", entries: [{ url: bxTrim(source), flag: "正片" }] });
    return out;
  }
  if (source && typeof source === "object") {
    var names = Object.keys(source).sort();
    for (var i = 0; i < names.length; i++) {
      var name = names[i];
      var val = source[name];
      if (Array.isArray(val)) {
        out.push({ name: name, entries: val });
      } else if (typeof val === "string" && bxTrim(val) !== "") {
        out.push({ name: name, entries: [{ url: bxTrim(val), flag: "正片" }] });
      } else if (val && typeof val === "object") {
        var keys = Object.keys(val);
        var entries = [];
        for (var j = 0; j < keys.length; j++) {
          var item = val[keys[j]];
          if (item && typeof item === "object") entries.push(item);
          else if (typeof item === "string" && bxTrim(item) !== "") entries.push({ url: bxTrim(item) });
        }
        if (entries.length > 0) out.push({ name: name, entries: entries });
      }
    }
  }
  return out;
}

function bxEntryUrl(entry) {
  if (!entry || typeof entry !== "object") return "";
  var a = bxTrim(entry.url);
  if (a !== "") return a;
  return bxTrim(entry.playUrl);
}

function bxBestGroup(groups) {
  var best = { index: -1, name: "", entries: [] };
  var bestScore = -1;
  for (var i = 0; i < groups.length; i++) {
    var count = 0;
    var entries = groups[i].entries || [];
    for (var j = 0; j < entries.length; j++) {
      if (bxEntryUrl(entries[j]) !== "") count++;
    }
    if (count > bestScore) {
      bestScore = count;
      best.index = i;
      best.name = groups[i].name;
      best.entries = entries;
    }
  }
  return best;
}

function bxChapters(row, id) {
  var groups = bxPlayGroups(row);
  var best = bxBestGroup(groups);
  var chapters = [];
  var sourceEntries = best.entries || [];
  var n = 0;
  for (var i = 0; i < sourceEntries.length; i++) {
    var entry = sourceEntries[i];
    if (bxEntryUrl(entry) === "") continue;
    var label = bxTrim(entry.flag);
    if (label === "") label = bxTrim(entry.name);
    if (label === "") label = bxTrim(entry.title);
    if (label === "") label = "第 " + (n + 1) + " 集";
    n++;
    chapters.push({
      id: "g" + best.index + "-" + (n - 1),
      title: label.slice(0, 128),
      number: n,
      pageUrl: BX_BASE + "/vods/" + encodeURIComponent(id)
    });
  }
  return chapters;
}

function bxDrama(row, fallbackCategory) {
  if (!row || typeof row !== "object") return null;
  var id = bxTrim(row.vodId != null ? row.vodId : row.id);
  if (id === "") return null;
  var title = bxTrim(cleanText(String(row.vodName != null ? row.vodName : row.title != null ? row.title : id)));
  if (title === "") title = id;
  var groups = bxPlayGroups(row);
  var best = bxBestGroup(groups);
  var count = 0;
  for (var i = 0; i < best.entries.length; i++) {
    if (bxEntryUrl(best.entries[i]) !== "") count++;
  }
  var drama = {
    dramaId: id,
    title: title,
    episodes: count
  };
  var cover = bxAbs(row.vodPic != null ? row.vodPic : row.cover);
  if (cover !== "") drama.cover = cover;
  var cls = bxTrim(row.vodClass != null ? row.vodClass : row.category);
  if (cls !== "") {
    var tags = cls.split(/[,、，\/]/);
    var cleanTags = [];
    for (var k = 0; k < tags.length; k++) {
      var tag = bxTrim(tags[k]);
      if (tag !== "" && cleanTags.indexOf(tag) < 0) cleanTags.push(tag);
    }
    if (cleanTags.length > 0) drama.tags = cleanTags;
    if (fallbackCategory) drama.categoryName = fallbackCategory;
    else if (cleanTags.length > 0) drama.categoryName = cleanTags[0];
  }
  var desc = bxTrim(cleanText(String(row.vodBlurb != null ? row.vodBlurb : row.vodContent != null ? row.vodContent : row.description != null ? row.description : "")));
  if (desc !== "") drama.description = desc.slice(0, 500);
  var remark = bxTrim(row.vodRemarks != null ? row.vodRemarks : row.vodTime != null ? row.vodTime : "");
  if (remark !== "") drama.badge = remark.slice(0, 60);
  return drama;
}

function bxCatalog(pageValue, categoryValue, queryValue) {
  var page = toInt(pageValue, 1);
  if (page < 1) page = 1;
  var query = bxTrim(queryValue);
  var category = bxTrim(categoryValue);
  var keyword = query;
  if (keyword === "" && category !== "") {
    if (category.indexOf("tag:") === 0) keyword = bxTrim(category.slice(4));
    else keyword = category;
  }
  var path;
  if (keyword !== "") {
    path = "/api/vod/search?keyword=" + encodeURIComponent(keyword) + "&sort=latest&page=" + page + "&limit=" + BX_LIMIT;
  } else {
    path = "/api/vod/latest?page=" + page + "&limit=" + BX_LIMIT;
  }
  var result = bxRequest(path, "GET", null);
  var value = result.value;
  var rows = [];
  if (Array.isArray(value)) rows = value;
  else if (value && Array.isArray(value.data)) rows = value.data;
  else if (value && Array.isArray(value.list)) rows = value.list;
  else if (value && Array.isArray(value.items)) rows = value.items;
  else throw SourceError("parse_error", "笔盒目录数据格式无效");
  var items = [];
  var seen = {};
  for (var i = 0; i < rows.length && items.length < 100; i++) {
    var drama = bxDrama(rows[i], category.indexOf("tag:") === 0 ? category.slice(4) : "");
    if (!drama || seen[drama.dramaId]) continue;
    seen[drama.dramaId] = true;
    items.push(drama);
  }
  var total = 0;
  if (value && value.totalPages != null) total = toInt(value.totalPages, 0);
  else if (value && value.total_pages != null) total = toInt(value.total_pages, 0);
  if (total < page) total = rows.length >= BX_LIMIT ? page + 1 : page;
  return {
    items: items,
    page: page,
    totalPages: total,
    hasMore: page < total
  };
}

defineSource({
  categories: function () {
    var result = bxRequest("/api/configs?platformType=h5", "GET", null);
    var value = result.value;
    if (!value || typeof value !== "object") {
      throw SourceError("parse_error", "笔盒分类数据格式无效");
    }
    var raw = value.home_tags;
    var names = [];
    if (Array.isArray(raw)) names = raw;
    else if (typeof raw === "string") names = raw.split(",");
    var items = [];
    var seen = {};
    for (var i = 0; i < names.length; i++) {
      var name = bxTrim(cleanText(String(names[i])));
      if (name === "" || name.length > 30) continue;
      var id = "tag:" + name;
      if (seen[id]) continue;
      seen[id] = true;
      items.push({ id: id, name: name });
      if (items.length >= 64) break;
    }
    if (items.length === 0) {
      throw SourceError("parse_error", "笔盒暂未返回内容分类");
    }
    return items;
  },

  list: function (params) {
    var p = params || {};
    return bxCatalog(p.page, p.category, "");
  },

  search: function (params) {
    var p = params || {};
    return bxCatalog(p.page, "", p.query);
  },

  detail: function (params) {
    var p = params || {};
    var id = bxTrim(p.id);
    if (!/^[A-Za-z0-9]{1,64}$/.test(id)) {
      throw SourceError("parse_error", "笔盒视频 ID 无效");
    }
    var result = bxRequest("/api/vod/detail/" + encodeURIComponent(id), "GET", null);
    var row = result.value;
    if (row && row.data && !row.vodId && !row.id) row = row.data;
    if (!row || typeof row !== "object" || Array.isArray(row)) {
      throw SourceError("not_found", "笔盒视频不存在或已下架");
    }
    var rowId = bxTrim(row.vodId != null ? row.vodId : row.id);
    if (rowId !== "" && rowId !== id) {
      throw SourceError("parse_error", "笔盒详情与请求视频不符");
    }
    var chapters = bxChapters(row, id);
    if (chapters.length === 0) {
      throw SourceError("not_found", "笔盒该视频暂无可播放线路");
    }
    var drama = bxDrama(row, "");
    if (!drama) drama = { dramaId: id, title: id, episodes: chapters.length };
    drama.dramaId = id;
    drama.episodes = chapters.length;
    return { drama: drama, chapters: chapters };
  },

  resolve: function (params) {
    var p = params || {};
    var drama = p.drama || {};
    var chapter = p.chapter || {};
    var id = bxTrim(drama.dramaId != null ? drama.dramaId : p.id);
    if (!/^[A-Za-z0-9]{1,64}$/.test(id)) {
      throw SourceError("parse_error", "笔盒视频 ID 无效");
    }
    var match = /^g(\d+)-(\d+)$/.exec(bxTrim(chapter.id));
    if (!match) {
      throw SourceError("parse_error", "笔盒分集标识无效");
    }
    var groupIndex = toInt(match[1], -1);
    var chapterIndex = toInt(match[2], -1);
    var result = bxRequest("/api/vod/detail/" + encodeURIComponent(id), "GET", null);
    var row = result.value;
    if (row && row.data && !row.vodId && !row.id) row = row.data;
    if (!row || typeof row !== "object") {
      throw SourceError("not_found", "笔盒视频不存在或已下架");
    }
    var groups = bxPlayGroups(row);
    if (groupIndex < 0 || groupIndex >= groups.length) {
      throw SourceError("not_found", "笔盒播放线路已变化，请刷新详情");
    }
    var entries = [];
    for (var i = 0; i < groups[groupIndex].entries.length; i++) {
      if (bxEntryUrl(groups[groupIndex].entries[i]) !== "") entries.push(groups[groupIndex].entries[i]);
    }
    if (chapterIndex < 0 || chapterIndex >= entries.length) {
      throw SourceError("not_found", "笔盒分集已变化，请刷新详情");
    }
    var entry = entries[chapterIndex];
    var address = bxEntryUrl(entry);
    var needParse = false;
    var flags = [entry.needParse, row.playNeedParse];
    for (var f = 0; f < flags.length; f++) {
      var flag = flags[f];
      if (flag === true || flag === 1 || String(flag) === "1" || String(flag).toLowerCase() === "true") needParse = true;
    }
    if (needParse || address === "") {
      var playUrl = bxTrim(entry.playUrl != null ? entry.playUrl : address);
      var playerFrom = bxTrim(entry.from != null ? entry.from : entry.playerFrom);
      var parsed = bxRequest("/api/vod/parse-url", "POST", { playUrl: playUrl, playerFrom: playerFrom });
      var pv = parsed.value;
      if (pv && typeof pv === "object" && !pv.url && pv.data && typeof pv.data === "object") pv = pv.data;
      address = bxTrim(pv && pv.url ? pv.url : "");
    }
    if (!/^https?:\/\//i.test(address)) {
      throw SourceError("parse_error", "笔盒未返回有效播放地址");
    }
    var format = /\.m3u8(?:$|\?)/i.test(address) ? "hls" : "mp4";
    return {
      url: address,
      format: format,
      headers: { "Referer": BX_BASE + "/" }
    };
  }
});
