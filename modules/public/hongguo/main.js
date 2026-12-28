var HG_BASE = "https://hongguoduanju.com";
var HG_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6 Mobile/15E148 Safari/604.1";
var HG_PAGE_SIZE = 24;
var HG_MAX_TAGS = 16;
var HG_B64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

var HG_GENRES = [
  { id: "short_play", name: "真人剧", slug: "real-drama" },
  { id: "comic_series", name: "漫剧", slug: "comic-drama" },
  { id: "ai_series", name: "AI剧", slug: "ai-drama" }
];

function hgTrim(value) {
  return trimText(String(value == null ? "" : value));
}

function hgStr(value) {
  if (typeof value === "string") return hgTrim(value);
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

function hgFirst() {
  for (var i = 0; i < arguments.length; i++) {
    var value = arguments[i];
    if (value !== null && value !== undefined && hgTrim(String(value)) !== "") {
      return hgTrim(String(value));
    }
  }
  return "";
}

function hgClip(value, limit) {
  var text = hgTrim(value);
  return text.length <= limit ? text : text.slice(0, limit);
}

function hgNumeric(value) {
  return /^[0-9]{1,32}$/.test(hgTrim(String(value == null ? "" : value)));
}

function hgLocalId(value) {
  var text = hgTrim(value);
  if (text.indexOf("hg-series-v1:") === 0) text = text.slice("hg-series-v1:".length);
  var at = text.indexOf(":");
  if (at >= 0) text = text.slice(at + 1);
  return hgTrim(text);
}

function hgGenre(id) {
  for (var i = 0; i < HG_GENRES.length; i++) {
    if (HG_GENRES[i].id === id) return HG_GENRES[i];
  }
  return null;
}

function hgIsBlocked(html) {
  var text = String(html || "").toLowerCase();
  return text.indexOf("just a moment") >= 0 ||
    text.indexOf("cf-chl") >= 0 ||
    text.indexOf("captcha") >= 0 ||
    text.indexOf("安全验证") >= 0 ||
    text.indexOf("验证码") >= 0;
}

function hgHttp(method, url, headers, body, missingMessage) {
  var requestHeaders = {
    "User-Agent": HG_UA,
    "Referer": HG_BASE + "/",
    "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8"
  };
  if (headers) {
    for (var key in headers) {
      if (Object.prototype.hasOwnProperty.call(headers, key)) requestHeaders[key] = headers[key];
    }
  }
  var response;
  try {
    response = http.request({
      method: method || "GET",
      url: url,
      headers: requestHeaders,
      body: body == null ? "" : body,
      timeoutMs: 20000,
      responseType: "text"
    });
  } catch (err) {
    var code = err && err.code ? err.code : "network_error";
    if (code === "forbidden_host") throw SourceError("forbidden_host", "请求域名不在站源白名单内");
    if (code === "rate_limited") throw SourceError("rate_limited", "访问过于频繁，请稍后重试");
    if (code === "blocked") throw SourceError("blocked", "站点安全校验未通过，请稍后重试");
    if (code === "parse_error") throw SourceError("parse_error", "红果返回内容无法解析");
    throw SourceError("network_error", "红果请求失败，请检查网络后重试");
  }
  var status = response && response.status ? response.status : 0;
  if (status === 404) {
    if (missingMessage) throw SourceError("not_found", missingMessage);
    throw SourceError("upstream_changed", "红果页面不存在或已调整");
  }
  if (status === 429) throw SourceError("rate_limited", "访问过于频繁，请稍后重试");
  if (status === 403 || status === 412 || status === 451 || status === 503) {
    throw SourceError("blocked", "站点访问受限，请稍后重试");
  }
  if (status < 200 || status >= 400) {
    throw SourceError("upstream_changed", "红果接口返回 HTTP " + status);
  }
  var text = String(response && response.body != null ? response.body : "");
  if (hgIsBlocked(text) && /<html/i.test(text)) {
    throw SourceError("blocked", "站点安全校验未通过，请稍后重试");
  }
  return text;
}

function hgGetText(url, headers, missingMessage) {
  return hgHttp("GET", url, headers, "", missingMessage);
}

function hgPostJSON(url, payload, headers) {
  var postHeaders = {
    "Content-Type": "application/json; charset=utf-8",
    "Accept": "application/json, text/plain, */*"
  };
  if (headers) {
    for (var key in headers) {
      if (Object.prototype.hasOwnProperty.call(headers, key)) postHeaders[key] = headers[key];
    }
  }
  var raw = hgHttp("POST", url, postHeaders, JSON.stringify(payload || {}), null);
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw SourceError("parse_error", "红果播放接口返回的不是有效 JSON");
  }
}

function hgLeadingObject(text, start) {
  var depth = 0;
  var inString = false;
  var escaped = false;
  var started = false;
  for (var i = start; i < text.length; i++) {
    var ch = text.charAt(i);
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === "\"") {
        inString = false;
      }
      continue;
    }
    if (ch === "\"") {
      inString = true;
    } else if (ch === "{" || ch === "[") {
      depth++;
      started = true;
    } else if (ch === "}" || ch === "]") {
      depth--;
      if (started && depth === 0) {
        var slice = text.slice(start, i + 1);
        try {
          return JSON.parse(slice);
        } catch (err) {
          return null;
        }
      }
    } else if (!started && ch > " ") {
      return null;
    }
  }
  return null;
}

function hgRouterData(html) {
  var match = /(?:window\.)?_ROUTER_DATA\s*=\s*/.exec(html || "");
  if (!match) return null;
  return hgLeadingObject(html, match.index + match[0].length);
}

function hgFindLoader(data, prefixes, predicate) {
  if (!data || !data.loaderData || typeof data.loaderData !== "object") return null;
  var loader = data.loaderData;
  var i;
  var k;
  for (i = 0; i < prefixes.length; i++) {
    var direct = loader[prefixes[i]];
    if (direct && typeof direct === "object" && (!predicate || predicate(direct))) return direct;
  }
  for (k in loader) {
    if (!Object.prototype.hasOwnProperty.call(loader, k)) continue;
    var value = loader[k];
    if (!value || typeof value !== "object") continue;
    for (i = 0; i < prefixes.length; i++) {
      if (k === prefixes[i] || k.indexOf(prefixes[i]) === 0) {
        if (!predicate || predicate(value)) return value;
      }
    }
  }
  if (predicate) {
    for (k in loader) {
      if (!Object.prototype.hasOwnProperty.call(loader, k)) continue;
      var candidate = loader[k];
      if (candidate && typeof candidate === "object" && predicate(candidate)) return candidate;
    }
  }
  return null;
}

function hgDecodeBase64(value) {
  var text = String(value == null ? "" : value).replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (!text) return [];
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(text)) return null;
  while (text.length % 4 !== 0) text += "=";
  var out = [];
  var buffer = 0;
  var bits = 0;
  for (var i = 0; i < text.length; i++) {
    var ch = text.charAt(i);
    if (ch === "=") break;
    var index = HG_B64_ALPHABET.indexOf(ch);
    if (index < 0) return null;
    buffer = (buffer << 6) | index;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 255);
    }
  }
  return out;
}

function hgUtf8Decode(bytes) {
  var out = "";
  var i = 0;
  while (i < bytes.length) {
    var first = bytes[i++];
    if (first < 128) {
      out += String.fromCharCode(first);
    } else if (first >= 192 && first < 224 && i < bytes.length) {
      var second = bytes[i++];
      out += String.fromCharCode(((first & 31) << 6) | (second & 63));
    } else if (first >= 224 && first < 240 && i + 1 < bytes.length) {
      var third = bytes[i++];
      var fourth = bytes[i++];
      out += String.fromCharCode(((first & 15) << 12) | ((third & 63) << 6) | (fourth & 63));
    } else if (first >= 240 && first < 248 && i + 2 < bytes.length) {
      var fifth = bytes[i++];
      var sixth = bytes[i++];
      var seventh = bytes[i++];
      var code = (((first & 7) << 18) | ((fifth & 63) << 12) | ((sixth & 63) << 6) | (seventh & 63)) - 65536;
      out += String.fromCharCode(55296 + (code >> 10), 56320 + (code & 1023));
    } else {
      out += "\ufffd";
    }
  }
  return out;
}

function hgTagsFrom(row) {
  var tags = [];
  var seen = {};
  function add(value) {
    var text = hgClip(value, 48);
    if (!text || seen[text] || tags.length >= HG_MAX_TAGS) return;
    seen[text] = true;
    tags.push(text);
  }
  if (Array.isArray(row.tags)) {
    for (var i = 0; i < row.tags.length; i++) add(hgStr(row.tags[i]));
  }
  if (Array.isArray(row.category_list)) {
    for (var c = 0; c < row.category_list.length; c++) {
      var item = row.category_list[c];
      if (item && typeof item === "object") add(hgFirst(item.name, item.title));
    }
  }
  if (typeof row.category_schema === "string" && row.category_schema !== "") {
    try {
      var schema = JSON.parse(row.category_schema);
      if (Array.isArray(schema)) {
        for (var s = 0; s < schema.length; s++) {
          if (schema[s] && typeof schema[s] === "object") add(hgFirst(schema[s].name, schema[s].title));
        }
      }
    } catch (err) {}
  }
  return tags;
}

function hgDramaFromRow(value, genre) {
  if (!value || typeof value !== "object") return null;
  var row = value.video_data && typeof value.video_data === "object" ? value.video_data : value;
  var seriesId = hgFirst(
    row.series_id_str, value.series_id_str,
    value.keyword, row.keyword,
    row.series_id, value.series_id
  );
  if (!hgNumeric(seriesId)) return null;
  var title = hgFirst(
    row.series_title, row.series_name, row.title,
    value.series_name, value.name, seriesId
  );
  var cover = hgFirst(row.series_cover, row.cover, value.series_cover, value.cover);
  var intro = hgFirst(row.series_intro, row.video_desc, row.description, value.series_intro);
  var info = row.series_episode_info && typeof row.series_episode_info === "object" ? row.series_episode_info : {};
  var episodes = toInt(hgFirst(row.episode_cnt, info.episode_total_cnt, info.episode_cnt, value.episode_cnt), 0);
  var badge = hgFirst(row.episode_right_text, row.remark, value.episode_right_text);
  if (!badge && episodes > 0) badge = "共" + episodes + "集";
  var tags = hgTagsFrom(row);
  var categoryName = hgFirst(row.category_name, row.categoryName, row.category, value.category_name);
  if (!categoryName) categoryName = genre ? genre.name : "短剧";
  var drama = { dramaId: seriesId, title: hgClip(title, 512) };
  if (cover) drama.cover = cover;
  if (intro) drama.description = hgClip(intro, 12000);
  if (episodes > 0) drama.episodes = episodes;
  if (genre) drama.category = genre.id;
  if (categoryName) drama.categoryName = hgClip(categoryName, 64);
  if (tags.length) drama.tags = tags;
  if (badge) drama.badge = hgClip(badge, 64);
  return drama;
}

function hgCategories() {
  var items = [];
  for (var i = 0; i < HG_GENRES.length; i++) {
    items.push({ id: HG_GENRES[i].id, name: HG_GENRES[i].name });
  }
  return items;
}

function hgList(params) {
  params = params || {};
  var page = toInt(params.page, 1);
  if (page < 1 || page > 100000) throw SourceError("not_found", "页码无效");
  var category = params.category == null ? "" : hgTrim(String(params.category));
  var genre = category ? hgGenre(category) : HG_GENRES[0];
  if (!genre) throw SourceError("not_found", "分类不存在");
  var url = HG_BASE + "/category/" + genre.slug + (page > 1 ? "?page=" + page : "");
  var html = hgGetText(url, {
    "Referer": HG_BASE + "/",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
  }, "该分类页面不存在");
  var data = hgRouterData(html);
  var pageData = hgFindLoader(data, ["category_$", "category_page", "category_"], function (value) {
    return value && (value.recommendList || value.pagination);
  });
  if (!pageData || pageData.isSuccess === false) {
    throw SourceError("upstream_changed", "红果分类数据不可用，可能页面结构已变化");
  }
  var rows = Array.isArray(pageData.recommendList) ? pageData.recommendList : [];
  var items = [];
  var seen = {};
  for (var i = 0; i < rows.length; i++) {
    var drama = hgDramaFromRow(rows[i], genre);
    if (!drama || seen[drama.dramaId]) continue;
    seen[drama.dramaId] = true;
    items.push(drama);
  }
  var pagination = pageData.pagination && typeof pageData.pagination === "object" ? pageData.pagination : {};
  var totalPages = toInt(pagination.totalPages, 0);
  if (totalPages <= 0 && items.length > 0) totalPages = page;
  return {
    items: items,
    page: page,
    totalPages: totalPages,
    hasMore: totalPages > 0 && page < totalPages
  };
}

function hgSearch(params) {
  params = params || {};
  var query = hgTrim(params.query == null ? "" : String(params.query));
  var page = toInt(params.page, 1);
  if (page < 1) page = 1;
  if (!query || query.length > 256) {
    return { items: [], page: page, totalPages: 0, hasMore: false };
  }
  if (page > 1) {
    return { items: [], page: page, totalPages: 0, hasMore: false };
  }
  var url = HG_BASE + "/incent_resource/suggestion?app_id=8662&query=" +
    encodeURIComponent(query) + "&count=50";
  var raw = hgGetText(url, {
    "Referer": HG_BASE + "/",
    "Accept": "application/json, text/plain, */*"
  }, "搜索接口不存在");
  var payload;
  try {
    payload = JSON.parse(raw);
  } catch (err) {
    throw SourceError("parse_error", "红果搜索接口返回的不是有效 JSON");
  }
  var list = payload && Array.isArray(payload.suggest_list) ? payload.suggest_list :
    (payload && payload.data && Array.isArray(payload.data.suggest_list) ? payload.data.suggest_list : []);
  var items = [];
  var seen = {};
  for (var i = 0; i < list.length; i++) {
    var record = list[i];
    if (!record || typeof record !== "object") continue;
    if (!record.video_data || typeof record.video_data !== "object") continue;
    var drama = hgDramaFromRow(record, null);
    if (!drama || seen[drama.dramaId]) continue;
    if (drama.title === drama.dramaId) continue;
    seen[drama.dramaId] = true;
    items.push(drama);
  }
  return {
    items: items,
    page: 1,
    totalPages: items.length > 0 ? 1 : 0,
    hasMore: false
  };
}

function hgDetail(params) {
  params = params || {};
  var rawId = params.id != null ? params.id : params.dramaId;
  var seriesId = hgLocalId(rawId);
  if (!hgNumeric(seriesId)) throw SourceError("not_found", "剧集 ID 无效");
  var url = HG_BASE + "/detail?series_id=" + encodeURIComponent(seriesId);
  var html = hgGetText(url, {
    "Referer": HG_BASE + "/",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
  }, "剧集不存在或已下架");
  var data = hgRouterData(html);
  var pageData = hgFindLoader(data, ["detail_page", "detail_$", "detail_"], function (value) {
    return value && value.seriesDetail && typeof value.seriesDetail === "object";
  });
  if (!pageData || !pageData.seriesDetail || typeof pageData.seriesDetail !== "object") {
    throw SourceError("upstream_changed", "红果详情数据为空或页面结构已变化");
  }
  var detailData = pageData.seriesDetail;
  var social = pageData.seriesSocialInfo && typeof pageData.seriesSocialInfo === "object" ? pageData.seriesSocialInfo : {};
  var row = {};
  var key;
  for (key in detailData) {
    if (Object.prototype.hasOwnProperty.call(detailData, key)) row[key] = detailData[key];
  }
  if (!row.score && social.rating) row.score = social.rating;
  row.series_id = seriesId;
  var genre = null;
  var drama = hgDramaFromRow(row, genre);
  if (!drama) throw SourceError("parse_error", "红果详情缺少有效剧集信息");
  var vids = Array.isArray(detailData.vid_list) ? detailData.vid_list : [];
  var chapters = [];
  var seen = {};
  for (var i = 0; i < vids.length; i++) {
    var item = vids[i];
    var videoId = "";
    if (typeof item === "string" || typeof item === "number") {
      videoId = hgTrim(String(item));
    } else if (item && typeof item === "object") {
      videoId = hgFirst(item.vid, item.video_id, item.item_id, item.id);
    }
    if (!videoId || seen[videoId]) continue;
    seen[videoId] = true;
    var number = chapters.length + 1;
    chapters.push({
      id: "ep-" + number + "-" + videoId,
      title: "第 " + number + " 集",
      number: number,
      pageUrl: HG_BASE + "/player/" + encodeURIComponent(seriesId) + "/" + encodeURIComponent(videoId)
    });
  }
  if (!chapters.length) throw SourceError("parse_error", "红果详情没有返回剧集 ID");
  return { drama: drama, chapters: chapters };
}

function hgUrlFormat(url, declared) {
  var declaredText = hgTrim(declared).toLowerCase();
  if (declaredText === "mp4" || declaredText === "hls") return declaredText;
  var lower = String(url || "").toLowerCase();
  if (lower.indexOf(".m3u8") >= 0) return "hls";
  if (lower.indexOf(".mp4") >= 0 || lower.indexOf("mime_type=video_mp4") >= 0) return "mp4";
  return "mp4";
}

function hgUrlQuality(url) {
  var match = /(?:^|[\/_.-])(\d{3,4})p(?:[\/_.?#-]|$)/i.exec(String(url || ""));
  if (!match) return 0;
  var value = parseInt(match[1], 10);
  return value >= 144 && value <= 4320 ? value : 0;
}

function hgQualityOf(media, url, fallback) {
  if (media && typeof media === "object") {
    var meta = media.video_meta && typeof media.video_meta === "object" ? media.video_meta : {};
    var definition = hgFirst(
      media.definition, meta.definition, media.gear_name, meta.gear_name,
      media.quality, meta.quality
    );
    if (definition) {
      var defMatch = /(2160|1440|1080|720|540|480|360)/.exec(definition);
      if (defMatch) return parseInt(defMatch[1], 10);
    }
    var fromUrl = hgUrlQuality(url);
    if (fromUrl > 0) return fromUrl;
    var width = toInt(hgFirst(media.width, meta.width, media.vwidth, meta.vwidth), 0);
    var height = toInt(hgFirst(media.height, meta.height, media.vheight, meta.vheight), 0);
    if (width > 0 && height > 0) {
      var smaller = width < height ? width : height;
      if (smaller >= 144 && smaller <= 4320) return smaller;
    }
    if (height >= 144 && height <= 4320) return height;
    if (width >= 144 && width <= 4320) return width;
  } else if (url) {
    var onlyUrl = hgUrlQuality(url);
    if (onlyUrl > 0) return onlyUrl;
  }
  return fallback || 0;
}

function hgMediaAddress(value) {
  var text = hgTrim(value);
  if (!text || text.length > 8192) return "";
  if (/^https?:\/\//i.test(text)) return text.replace(/\\\//g, "/");
  if (text.indexOf("://") >= 0) return "";
  var bytes = hgDecodeBase64(text);
  if (!bytes || bytes.length < 8) return "";
  var decoded = hgUtf8Decode(bytes);
  if (/^https?:\/\//i.test(decoded)) return decoded;
  return "";
}

function hgAddressesOf(media) {
  var keys = [
    "main_url", "backup_url", "backup_url_1", "backup_url_2",
    "backup_urls", "backup_url_list", "url_list", "play_url", "url", "src"
  ];
  var addresses = [];
  var seen = {};
  function add(value) {
    if (Array.isArray(value)) {
      for (var j = 0; j < value.length; j++) add(value[j]);
      return;
    }
    var address = hgMediaAddress(value);
    if (!address || seen[address]) return;
    seen[address] = true;
    addresses.push(address);
  }
  if (!media || typeof media !== "object") return addresses;
  for (var i = 0; i < keys.length; i++) add(media[keys[i]]);
  return addresses;
}

function hgRequirePublicMedia(media) {
  if (!media || typeof media !== "object") return "";
  var encryption = media.encrypt_info && typeof media.encrypt_info === "object" ? media.encrypt_info : {};
  if (typeof media.encrypt_info === "string" && media.encrypt_info !== "") {
    try {
      var parsed = JSON.parse(media.encrypt_info);
      if (parsed && typeof parsed === "object") encryption = parsed;
    } catch (err) {}
  }
  var spade = hgFirst(
    encryption.spade_a, encryption.spadeA, encryption.spade,
    media.spade_a, media.spadeA, media.spade
  );
  var method = hgFirst(encryption.encryption_method, media.encryption_method).toLowerCase();
  var encrypted = encryption.encrypt === true || media.encrypt === true ||
    method === "cenc-aes-ctr" || spade !== "";
  if (encrypted || encryption.encrypt === 1 || media.encrypt === 1 || media.drm) {
    throw SourceError("auth_required", "本集需要官方播放授权");
  }
}

function hgAddRoute(routes, seen, url, quality, format, referer) {
  var address = hgTrim(url);
  if (!address || !/^https?:\/\//i.test(address)) return;
  var hostMatch = /^https?:\/\/([^\/?#]+)/i.exec(address);
  if (!hostMatch || hostMatch[1].indexOf("@") >= 0) return;
  if (seen[address]) {
    var existing = seen[address];
    if (quality > 0 && quality > toInt(existing.quality, 0)) existing.quality = quality;
    return;
  }
  var route = {
    url: address,
    headers: {
      "Referer": referer || (HG_BASE + "/"),
      "User-Agent": HG_UA
    },
    format: hgUrlFormat(address, format)
  };
  if (quality > 0) route.quality = quality;
  routes.push(route);
  seen[address] = route;
}

function hgRoutesFromMediaItem(item, fallbackQuality, referer, routes, seen) {
  if (!item || typeof item !== "object") return;
  var meta = item.video_meta && typeof item.video_meta === "object" ? item.video_meta : {};
  var codec = hgFirst(item.codec_type, meta.codec_type).toLowerCase();
  var gear = hgFirst(item.gear_des_key, meta.gear_des_key).toLowerCase();
  if (codec === "bytevc2" || gear.indexOf("bytevc2") >= 0) return;
  var addresses = hgAddressesOf(item);
  if (!addresses.length) return;
  hgRequirePublicMedia(item);
  var format = hgFirst(item.format, meta.format).toLowerCase();
  if (format === "dash") return;
  for (var i = 0; i < addresses.length; i++) {
    var quality = hgQualityOf(item, addresses[i], fallbackQuality);
    hgAddRoute(routes, seen, addresses[i], quality, format, referer);
  }
}

function hgDecodeModel(raw) {
  if (!raw) return null;
  if (typeof raw === "object") return raw;
  if (typeof raw !== "string") return null;
  var text = hgTrim(raw);
  if (!text) return null;
  try {
    var direct = JSON.parse(text);
    if (direct && typeof direct === "object") return direct;
  } catch (err) {}
  var bytes = hgDecodeBase64(text);
  if (!bytes || !bytes.length) return null;
  var decoded = hgTrim(hgUtf8Decode(bytes));
  if (!decoded) return null;
  try {
    var parsed = JSON.parse(decoded);
    if (parsed && typeof parsed === "object") return parsed;
  } catch (err2) {}
  return null;
}

function hgIterateCollection(value, visit) {
  if (!value) return;
  if (Array.isArray(value)) {
    for (var i = 0; i < value.length; i++) visit(value[i]);
    return;
  }
  if (typeof value === "object") {
    var keys = Object.keys(value);
    for (var k = 0; k < keys.length; k++) visit(value[keys[k]]);
  }
}

function hgRoutesFromModel(raw, fallbackQuality, referer, routes, seen, keyErrors) {
  var model = hgDecodeModel(raw);
  if (!model) return;
  if (Array.isArray(model)) {
    for (var i = 0; i < model.length; i++) {
      hgRoutesFromModel(model[i], fallbackQuality, referer, routes, seen, keyErrors);
    }
    return;
  }
  var fields = ["video_list", "videoList", "dynamic_video_list", "play_info", "video_player_info"];
  for (var f = 0; f < fields.length; f++) {
    var nestedValue = model[fields[f]];
    if (!nestedValue) continue;
    if (fields[f] === "video_player_info" || fields[f] === "play_info") {
      hgRoutesFromModel(nestedValue, fallbackQuality, referer, routes, seen, keyErrors);
    } else if (Array.isArray(nestedValue)) {
      for (var a = 0; a < nestedValue.length; a++) {
        try {
          hgRoutesFromMediaItem(nestedValue[a], fallbackQuality, referer, routes, seen);
        } catch (err) {
          keyErrors.push(String(err && err.message ? err.message : err));
        }
      }
    } else if (typeof nestedValue === "object") {
      var keys = Object.keys(nestedValue);
      for (var n = 0; n < keys.length; n++) {
        var entry = nestedValue[keys[n]];
        if (!entry || typeof entry !== "object") continue;
        try {
          hgRoutesFromMediaItem(entry, fallbackQuality, referer, routes, seen);
        } catch (err2) {
          keyErrors.push(String(err2 && err2.message ? err2.message : err2));
        }
      }
    }
  }
  if (model.video_model) {
    hgRoutesFromModel(model.video_model, fallbackQuality, referer, routes, seen, keyErrors);
  }
  if (model.dynamic_video && typeof model.dynamic_video === "object") {
    hgRoutesFromModel(model.dynamic_video, fallbackQuality, referer, routes, seen, keyErrors);
  }
  var hasDirect = model.main_url || model.play_url || model.backup_url || model.url ||
    model.url_list || model.backup_urls || model.backup_url_list;
  if (hasDirect) {
    var quality = hgQualityOf(model, hgFirst(model.main_url, model.play_url, model.url), fallbackQuality);
    if (!quality) quality = hgQualityOf({ definition: model.definition, width: model.width, height: model.height }, "", fallbackQuality);
    try {
      hgRoutesFromMediaItem(model, quality, referer, routes, seen);
    } catch (err3) {
      keyErrors.push(String(err3 && err3.message ? err3.message : err3));
    }
  }
}

function hgPlayerPage(html) {
  var data = hgRouterData(html);
  if (!data) return null;
  return hgFindLoader(data, ["player_(series_id)/(vid)/page", "player_", "player_page"], function (value) {
    return value && (value.series_id || value.vid || value.video_player_info ||
      value.publicVideoSeo || value.protectedPlayback || value.videoList || value.video_list);
  });
}

function hgScanJsonLd(node, referer, routes, seen, fallbackQuality) {
  if (!node) return;
  if (Array.isArray(node)) {
    for (var i = 0; i < node.length; i++) hgScanJsonLd(node[i], referer, routes, seen, fallbackQuality);
    return;
  }
  if (typeof node !== "object") return;
  var type = node["@type"];
  var typeText = Array.isArray(type) ? type.join(" ") : String(type || "");
  if (typeText.indexOf("VideoObject") >= 0) {
    var addresses = [];
    if (typeof node.contentUrl === "string") addresses.push(node.contentUrl);
    if (Array.isArray(node.contentUrl)) {
      for (var c = 0; c < node.contentUrl.length; c++) addresses.push(node.contentUrl[c]);
    }
    for (var a = 0; a < addresses.length; a++) {
      var resolved = joinURL(HG_BASE + "/", addresses[a]);
      var quality = hgQualityOf(node, resolved, fallbackQuality);
      hgAddRoute(routes, seen, resolved, quality, "", referer);
    }
  }
  var graph = node["@graph"];
  if (graph) hgScanJsonLd(graph, referer, routes, seen, fallbackQuality);
  var keys = Object.keys(node);
  for (var k = 0; k < keys.length; k++) {
    if (keys[k] === "@graph" || keys[k] === "contentUrl") continue;
    var child = node[keys[k]];
    if (child && typeof child === "object") hgScanJsonLd(child, referer, routes, seen, fallbackQuality);
  }
}

function hgCollectHtmlRoutes(html, referer, routes, seen, fallbackQuality) {
  var tags = matchAll(html, /<(?:video|source)\b[^>]*>/gi);
  for (var i = 0; i < tags.length; i++) {
    var tag = tags[i][0];
    var src = attr(tag, "src") || attr(tag, "data-src");
    if (!src || src.indexOf("blob:") === 0 || src.indexOf("data:") === 0) continue;
    var resolved = joinURL(HG_BASE + "/", src);
    var quality = hgQualityOf(null, resolved, fallbackQuality);
    hgAddRoute(routes, seen, resolved, quality, "", referer);
  }
  var scripts = matchAll(html, /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (var s = 0; s < scripts.length; s++) {
    var raw = scripts[s][1];
    try {
      var parsed = JSON.parse(raw);
      hgScanJsonLd(parsed, referer, routes, seen, fallbackQuality);
    } catch (err) {}
  }
}

function hgFallbackPlayInfo(seriesId, videoId, quality, referer, routes, seen, keyErrors) {
  var definition = quality > 0 ? quality + "p" : "720p";
  var payload = { series_id: seriesId, item_id: videoId, definition: definition };
  var json = hgPostJSON(HG_BASE + "/api/video/protected/fallback-play-info", payload, {
    "Referer": referer,
    "User-Agent": HG_UA
  });
  if (json && json.base_resp && toInt(json.base_resp.StatusCode, 0) !== 0) {
    throw SourceError("upstream_changed", "红果播放接口返回异常状态");
  }
  if (json && json.play_info) hgRoutesFromModel(json.play_info, quality, referer, routes, seen, keyErrors);
  hgRoutesFromModel(json, quality, referer, routes, seen, keyErrors);
}

function hgParseChapter(params) {
  params = params || {};
  var drama = params.drama && typeof params.drama === "object" ? params.drama : {};
  var chapter = params.chapter && typeof params.chapter === "object" ? params.chapter : {};
  var rawDramaId = drama.dramaId != null ? drama.dramaId :
    (drama.id != null ? drama.id : params.dramaId);
  var seriesId = hgLocalId(rawDramaId);
  var videoId = "";
  var pageUrl = hgTrim(chapter.pageUrl != null ? chapter.pageUrl : (chapter.page_url != null ? chapter.page_url : ""));
  var playerMatch = /\/player\/([^\/?#]+)\/([^\/?#]+)/.exec(pageUrl);
  if (playerMatch) {
    if (!seriesId) seriesId = hgLocalId(playerMatch[1]);
    videoId = playerMatch[2];
  }
  if (!videoId && chapter.videoUrl) {
    var rawVideo = hgTrim(chapter.videoUrl);
    if (rawVideo.indexOf("hongguo-cenc://") === 0) videoId = rawVideo.slice("hongguo-cenc://".length);
  }
  if (!videoId) {
    var chapterId = hgTrim(chapter.id != null ? chapter.id : "");
    var idMatch = /^ep-\d+-(.+)$/.exec(chapterId);
    if (idMatch) {
      videoId = idMatch[1];
    } else if (/^(v1_|[0-9])/.test(chapterId)) {
      videoId = chapterId;
    }
  }
  if (videoId) {
    try {
      videoId = decodeURIComponent(videoId);
    } catch (err) {}
  }
  return {
    seriesId: seriesId,
    videoId: videoId,
    pageUrl: pageUrl,
    chapter: chapter
  };
}

function hgResolve(params) {
  params = params || {};
  var parsed = hgParseChapter(params);
  var seriesId = parsed.seriesId;
  var videoId = parsed.videoId;
  if (!hgNumeric(seriesId) || !videoId) {
    throw SourceError("not_found", "播放信息无效，请刷新详情后重试");
  }
  var referer = HG_BASE + "/";
  var playerUrl = parsed.pageUrl;
  if (!/^https?:\/\//i.test(playerUrl) || playerUrl.indexOf("hongguoduanju.com") < 0) {
    playerUrl = HG_BASE + "/player/" + encodeURIComponent(seriesId) + "/" + encodeURIComponent(videoId);
  }
  var requestedQuality = toInt(params.quality, 0);
  var routes = [];
  var seen = {};
  var keyErrors = [];
  var playerError = null;
  try {
    var html = hgGetText(playerUrl, {
      "Referer": HG_BASE + "/",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
    }, "该集页面不存在或已下架");
    var pageData = hgPlayerPage(html);
    var publicQuality = 0;
    if (pageData && pageData.publicVideoSeo && typeof pageData.publicVideoSeo === "object") {
      publicQuality = hgQualityOf({
        width: pageData.publicVideoSeo.width,
        height: pageData.publicVideoSeo.height
      }, "", 0);
    }
    if (pageData) {
      var fields = ["video_player_info", "videoList", "video_list", "play_info", "video_model"];
      for (var f = 0; f < fields.length; f++) {
        if (!pageData[fields[f]]) continue;
        hgRoutesFromModel(pageData[fields[f]], publicQuality, referer, routes, seen, keyErrors);
      }
      if (pageData.publicVideoSeo && typeof pageData.publicVideoSeo === "object") {
        hgRoutesFromModel(pageData.publicVideoSeo, publicQuality, referer, routes, seen, keyErrors);
      }
    }
    hgCollectHtmlRoutes(html, referer, routes, seen, publicQuality);
  } catch (err) {
    playerError = err;
  }
  if (!routes.length) {
    try {
      hgFallbackPlayInfo(seriesId, videoId, requestedQuality, playerUrl, routes, seen, keyErrors);
    } catch (fallbackError) {
      if (!playerError) playerError = fallbackError;
    }
  }
  if (!routes.length) {
    if (keyErrors.length) {
      throw SourceError("auth_required", "本集需要官方播放授权，请在红果官方客户端观看");
    }
    if (playerError) throw playerError;
    throw SourceError("not_found", "红果该集暂未找到可播放线路");
  }

  var qualities = [];
  for (var i = 0; i < routes.length; i++) {
    var q = toInt(routes[i].quality, 0);
    if (q > 0 && qualities.indexOf(q) < 0) qualities.push(q);
  }
  qualities.sort(function (left, right) { return right - left; });

  var chosen = routes[0];
  var matched = false;
  if (requestedQuality > 0) {
    for (var r = 0; r < routes.length; r++) {
      if (toInt(routes[r].quality, 0) === requestedQuality) {
        chosen = routes[r];
        matched = true;
        break;
      }
    }
  } else {
    for (var h = 1; h < routes.length; h++) {
      if (toInt(routes[h].quality, 0) > toInt(chosen.quality, 0)) chosen = routes[h];
    }
  }
  var result = {
    url: chosen.url,
    headers: chosen.headers,
    format: chosen.format || "mp4",
    routes: routes
  };
  if (qualities.length) result.qualities = qualities;
  var chosenQuality = toInt(chosen.quality, 0);
  if (chosenQuality > 0) result.quality = chosenQuality;
  if (videoId) result.danmakuId = videoId;
  if (requestedQuality > 0 && !matched && qualities.length) {
    result.warning = "未找到所选清晰度，已切换其他线路";
  }
  return result;
}

function hgDanmaku(params) {
  params = params || {};
  var parsed = hgParseChapter(params);
  var seriesId = parsed.seriesId;
  var videoId = parsed.videoId || hgTrim(String((params && params.danmakuId) || ""));
  if (!videoId || !hgNumeric(seriesId)) return { items: [] };
  var durationMs = toInt(params.durationMs, 0);
  var duration = durationMs > 0 ? Math.ceil(durationMs / 1000) : 180;
  if (duration < 60) duration = 60;
  if (duration > 900) duration = 900;
  var items = [];
  var seen = {};
  var start = 0;
  var pages = 0;
  while (start < duration && pages < 16) {
    pages++;
    var end = start + 60;
    if (end > duration) end = duration;
    var url = HG_BASE + "/api/pc/danmaku?series_id=" + encodeURIComponent(seriesId) +
      "&item_id=" + encodeURIComponent(videoId) +
      "&start_time=" + encodeURIComponent(String(start)) +
      "&end_time=" + encodeURIComponent(String(end)) +
      "&video_duration=" + encodeURIComponent(String(duration)) +
      "&count=50&offset=0";
    var raw = hgGetText(url, {
      "Referer": HG_BASE + "/",
      "Accept": "application/json, text/plain, */*"
    }, "弹幕接口不存在");
    var payload;
    try {
      payload = JSON.parse(raw);
    } catch (err) {
      throw SourceError("parse_error", "红果弹幕接口返回的不是有效 JSON");
    }
    if (!payload || payload.isSuccess === false || !payload.data || !Array.isArray(payload.data.items)) {
      throw SourceError("upstream_changed", "红果弹幕接口返回异常");
    }
    var source = payload.data.items;
    for (var i = 0; i < source.length; i++) {
      var item = source[i];
      if (!item || typeof item !== "object") continue;
      var text = hgClip(hgFirst(item.content, item.text, item.danmaku_text), 200);
      if (!text) continue;
      var timeMs = toInt(hgFirst(item.offset_time_ms, item.time_ms, item.timeMs, item.offset), 0);
      if (timeMs < 0) timeMs = 0;
      var key = timeMs + "\u0000" + text;
      if (seen[key]) continue;
      seen[key] = true;
      var entry = { timeMs: timeMs, text: text };
      var color = toInt(item.color, -1);
      if (color >= 0) entry.color = color;
      var mode = toInt(item.mode, 0);
      if (mode > 0) entry.mode = mode;
      items.push(entry);
    }
    var hasMore = payload.data.has_more === true;
    var nextMs = toInt(payload.data.next_query_time_ms, 0);
    if (!hasMore || nextMs <= start * 1000 || nextMs >= duration * 1000) break;
    start = Math.max(start + 1, Math.ceil(nextMs / 1000));
  }
  return { items: items };
}

defineSource({
  categories: function () { return hgCategories(); },
  list: hgList,
  search: hgSearch,
  detail: hgDetail,
  resolve: hgResolve,
  danmaku: hgDanmaku
});
