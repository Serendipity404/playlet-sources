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

var HG_BOARDS = [
  { id: "hot-drama", name: "红果热播榜" },
  { id: "new-drama", name: "红果新剧榜" },
  { id: "hot-real-drama", name: "真人剧热播榜" },
  { id: "hot-comic-drama", name: "漫剧热播榜" }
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

var HG_STATE_VERSION = 1;
var HG_STATE_PREFIX = "hg.b1.";

function hgReadState(key) {
  var raw = null;
  try { raw = cache.get(key); } catch (err) { return null; }
  if (raw == null) return null;
  var value = null;
  try { value = JSON.parse(String(raw)); } catch (err2) { return null; }
  if (!value || typeof value !== "object" || toInt(value.v, 0) !== HG_STATE_VERSION) return null;
  return value;
}

function hgWriteState(key, value) {
  try { cache.set(key, JSON.stringify(value)); } catch (err) {}
}

function hgSeedHash(text) {
  var h = 2166136261 >>> 0;
  var str = String(text || "");
  for (var i = 0; i < str.length; i++) {
    h = (h ^ str.charCodeAt(i)) >>> 0;
    h = ((h << 5) - h + 0x9e3779b9) >>> 0;
  }
  return h >>> 0;
}

function hgRandomSeed() {
  try {
    var hex = crypto.randomHex(8);
    if (hex && /^[0-9a-f]+$/i.test(String(hex))) return String(hex);
  } catch (err) {}
  return String(Date.now());
}

function hgShuffleArray(items, seed) {
  var list = items.slice();
  var state = hgSeedHash(seed);
  for (var i = list.length - 1; i > 0; i--) {
    state = (state * 1664525 + 1013904223) >>> 0;
    var j = state % (i + 1);
    var tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

function hgShufflePages(total, seed) {
  var pages = [];
  for (var i = 1; i <= total; i++) pages.push(i);
  return hgShuffleArray(pages, seed);
}

function hgOrderWithFirst(total, first) {
  total = toInt(total, 1);
  if (total < 1) total = 1;
  first = toInt(first, 1);
  if (first < 1 || first > total) first = 1;
  var rest = [];
  for (var i = 1; i <= total; i++) {
    if (i !== first) rest.push(i);
  }
  rest = hgShuffleArray(rest, hgRandomSeed());
  return [first].concat(rest);
}

function hgNewOrder(total, lastFirst) {
  total = toInt(total, 1);
  if (total < 1) total = 1;
  var order = hgShufflePages(total, hgRandomSeed());
  if (total > 1 && toInt(order[0], 0) === toInt(lastFirst, 0)) {
    var tmp = order[0];
    order[0] = order[1];
    order[1] = tmp;
  }
  return order;
}

function hgValidOrder(order, total) {
  if (!Array.isArray(order) || !order.length || order.length !== total) return false;
  var seen = {};
  for (var i = 0; i < order.length; i++) {
    var page = toInt(order[i], 0);
    if (page < 1 || page > total || seen[page]) return false;
    seen[page] = true;
  }
  return true;
}

function hgFetchCategoryPage(genre, page) {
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
    total: toInt(pagination.total, 0),
    pageSize: toInt(pagination.pageSize, 0) || HG_PAGE_SIZE
  };
}

function hgListCategory(genre, page) {
  var key = HG_STATE_PREFIX + "cat." + genre.id;
  var state = hgReadState(key);
  if (page === 1) {
    var total = state ? toInt(state.totalPages, 0) : 0;
    var lastFirst = state ? toInt(state.lastFirst, 0) : 0;
    var order = null;
    var firstPage = 1;
    var result = null;
    if (total < 1) {
      result = hgFetchCategoryPage(genre, 1);
      total = result.totalPages > 0 ? result.totalPages : 1;
      order = hgOrderWithFirst(total, 1);
    } else {
      order = hgNewOrder(total, lastFirst);
      firstPage = order[0];
      result = hgFetchCategoryPage(genre, firstPage);
      if (result.totalPages > 0 && result.totalPages !== total) {
        total = result.totalPages;
        if (firstPage > total) {
          firstPage = total;
          result = hgFetchCategoryPage(genre, firstPage);
        }
        order = hgOrderWithFirst(total, firstPage);
      }
    }
    hgWriteState(key, {
      v: HG_STATE_VERSION,
      order: order,
      pos: 1,
      totalPages: total,
      total: result.total || 0,
      pageSize: result.pageSize || HG_PAGE_SIZE,
      lastFirst: firstPage,
      updatedAt: Date.now()
    });
    return { items: result.items, page: 1, totalPages: total, hasMore: total > 1 };
  }
  if (!state || !hgValidOrder(state.order, toInt(state.totalPages, 0))) {
    var rebuild = hgFetchCategoryPage(genre, 1);
    var rebuildTotal = rebuild.totalPages > 0 ? rebuild.totalPages : 1;
    state = {
      v: HG_STATE_VERSION,
      order: hgOrderWithFirst(rebuildTotal, 1),
      pos: 1,
      totalPages: rebuildTotal,
      total: rebuild.total || 0,
      pageSize: rebuild.pageSize || HG_PAGE_SIZE,
      lastFirst: 1,
      updatedAt: Date.now()
    };
  }
  var index = page - 1;
  if (index < 0 || index >= state.order.length) {
    return { items: [], page: page, totalPages: state.totalPages, hasMore: false };
  }
  var upstreamPage = state.order[index];
  var pageResult = hgFetchCategoryPage(genre, upstreamPage);
  if (index + 1 > toInt(state.pos, 0)) state.pos = index + 1;
  if (pageResult.totalPages > 0) state.totalPages = pageResult.totalPages;
  if (pageResult.total > 0) state.total = pageResult.total;
  if (pageResult.pageSize > 0) state.pageSize = pageResult.pageSize;
  state.v = HG_STATE_VERSION;
  hgWriteState(key, state);
  return {
    items: pageResult.items,
    page: page,
    totalPages: state.totalPages,
    hasMore: index + 1 < state.order.length
  };
}

function hgReadAllState() {
  var state = hgReadState(HG_STATE_PREFIX + "all");
  if (!state || !state.genres || typeof state.genres !== "object" || !state.seen || typeof state.seen !== "object") return null;
  if (!state.meta || typeof state.meta !== "object") state.meta = {};
  return state;
}

function hgAllInitGenre(state, genre) {
  var meta = state.meta && state.meta[genre.id] ? state.meta[genre.id] : null;
  var total = meta ? toInt(meta.totalPages, 0) : 0;
  var lastFirst = meta ? toInt(meta.lastFirst, 0) : 0;
  var order = null;
  var firstPage = 1;
  var result = null;
  if (total < 1) {
    result = hgFetchCategoryPage(genre, 1);
    total = result.totalPages > 0 ? result.totalPages : 1;
    order = hgOrderWithFirst(total, 1);
  } else {
    order = hgNewOrder(total, lastFirst);
    firstPage = order[0];
    result = hgFetchCategoryPage(genre, firstPage);
    if (result.totalPages > 0 && result.totalPages !== total) {
      total = result.totalPages;
      if (firstPage > total) {
        firstPage = total;
        result = hgFetchCategoryPage(genre, firstPage);
      }
      order = hgOrderWithFirst(total, firstPage);
    }
  }
  state.meta[genre.id] = {
    totalPages: total,
    total: result.total || 0,
    pageSize: result.pageSize || HG_PAGE_SIZE,
    lastFirst: firstPage,
    updatedAt: Date.now()
  };
  state.genres[genre.id] = {
    order: order,
    pos: 1,
    buffer: result.items.slice()
  };
}

function hgAllNewBatch(previous) {
  var state = {
    v: HG_STATE_VERSION,
    batchId: hgRandomSeed(),
    meta: previous && previous.meta && typeof previous.meta === "object" ? previous.meta : {},
    genres: {},
    seen: {}
  };
  var failures = 0;
  var lastError = null;
  for (var i = 0; i < HG_GENRES.length; i++) {
    try {
      hgAllInitGenre(state, HG_GENRES[i]);
    } catch (err) {
      failures++;
      lastError = err;
    }
  }
  if (failures === HG_GENRES.length) {
    throw lastError || SourceError("upstream_changed", "红果分类数据暂时不可用，请稍后重试");
  }
  return state;
}

function hgAllFetchInto(state, genre, genreState) {
  if (!genreState || !Array.isArray(genreState.order)) return;
  var pos = toInt(genreState.pos, 0);
  if (pos >= genreState.order.length) return;
  var result = hgFetchCategoryPage(genre, genreState.order[pos]);
  genreState.pos = pos + 1;
  if (!Array.isArray(genreState.buffer)) genreState.buffer = [];
  var pending = {};
  for (var gi = 0; gi < HG_GENRES.length; gi++) {
    var other = state.genres[HG_GENRES[gi].id];
    if (!other || !Array.isArray(other.buffer)) continue;
    for (var b = 0; b < other.buffer.length; b++) {
      var buffered = other.buffer[b];
      if (buffered && buffered.dramaId) pending[buffered.dramaId] = true;
    }
  }
  for (var i = 0; i < result.items.length; i++) {
    var item = result.items[i];
    if (!item || !item.dramaId) continue;
    if (state.seen[item.dramaId] || pending[item.dramaId]) continue;
    pending[item.dramaId] = true;
    genreState.buffer.push(item);
  }
  var meta = state.meta && state.meta[genre.id] ? state.meta[genre.id] : null;
  if (meta && result.totalPages > 0) {
    meta.totalPages = result.totalPages;
    if (result.total > 0) meta.total = result.total;
    if (result.pageSize > 0) meta.pageSize = result.pageSize;
  }
}

function hgAllTake(state, count) {
  var output = [];
  var guard = 0;
  while (output.length < count && guard < 300) {
    guard++;
    var progressed = false;
    for (var gi = 0; gi < HG_GENRES.length && output.length < count; gi++) {
      var genre = HG_GENRES[gi];
      var genreState = state.genres[genre.id];
      if (!genreState) continue;
      if (!Array.isArray(genreState.buffer)) genreState.buffer = [];
      var target = Math.min(8, count - output.length);
      var got = 0;
      var inner = 0;
      while (got < target && inner < 64) {
        inner++;
        var item = null;
        while (genreState.buffer.length && !item) {
          var candidate = genreState.buffer.shift();
          if (candidate && candidate.dramaId && !state.seen[candidate.dramaId]) item = candidate;
        }
        if (!item) {
          if (Array.isArray(genreState.order) && toInt(genreState.pos, 0) < genreState.order.length) {
            var before = genreState.buffer.length;
            hgAllFetchInto(state, genre, genreState);
            if (genreState.buffer.length === 0 && before === 0) continue;
            continue;
          }
          break;
        }
        state.seen[item.dramaId] = true;
        output.push(item);
        got++;
      }
      if (got > 0) progressed = true;
    }
    if (!progressed) break;
  }
  return output;
}

function hgAllHasMore(state) {
  for (var i = 0; i < HG_GENRES.length; i++) {
    var genreState = state.genres[HG_GENRES[i].id];
    if (!genreState) continue;
    if (Array.isArray(genreState.buffer)) {
      for (var b = 0; b < genreState.buffer.length; b++) {
        var item = genreState.buffer[b];
        if (item && item.dramaId && !state.seen[item.dramaId]) return true;
      }
    }
    if (Array.isArray(genreState.order) && toInt(genreState.pos, 0) < genreState.order.length) return true;
  }
  return false;
}

function hgAllTotalPages(state) {
  var total = 0;
  for (var i = 0; i < HG_GENRES.length; i++) {
    var meta = state.meta && state.meta[HG_GENRES[i].id];
    if (!meta) continue;
    var count = toInt(meta.total, 0);
    if (count <= 0) count = toInt(meta.totalPages, 0) * (toInt(meta.pageSize, 0) || HG_PAGE_SIZE);
    total += count;
  }
  return Math.max(1, Math.ceil(total / HG_PAGE_SIZE));
}

function hgListAll(page) {
  var key = HG_STATE_PREFIX + "all";
  var state = hgReadAllState();
  if (page === 1) {
    var fresh = hgAllNewBatch(state);
    var freshItems = hgAllTake(fresh, HG_PAGE_SIZE);
    hgWriteState(key, fresh);
    return {
      items: freshItems,
      page: 1,
      totalPages: hgAllTotalPages(fresh),
      hasMore: hgAllHasMore(fresh)
    };
  }
  if (!state) {
    state = hgAllNewBatch(null);
  }
  var items = hgAllTake(state, HG_PAGE_SIZE);
  var more = hgAllHasMore(state);
  hgWriteState(key, state);
  return {
    items: items,
    page: page,
    totalPages: hgAllTotalPages(state),
    hasMore: more
  };
}

function hgList(params) {
  params = params || {};
  var page = toInt(params.page, 1);
  if (page < 1 || page > 100000) throw SourceError("not_found", "页码无效");
  var category = params.category == null ? "" : hgTrim(String(params.category));
  if (!category) return hgListAll(page);
  var genre = hgGenre(category);
  if (!genre) throw SourceError("not_found", "分类不存在");
  return hgListCategory(genre, page);
}

function hgRankings(params) {
  var id = hgStr(params && params.board);
  if (!id) return { boards: HG_BOARDS };
  var board = HG_BOARDS.find(function (item) { return item.id === id; });
  if (!board) throw SourceError("not_found", "红果没有这个榜单");
  var page = toInt(params.page, 1);
  if (page < 1 || page > 100000) throw SourceError("not_found", "榜单页码无效");
  var url = HG_BASE + "/rank/" + id + (page > 1 ? "?page=" + page : "");
  var html = hgGetText(url, {
    "Referer": HG_BASE + "/",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
  }, "红果榜单页面不存在");
  var data = hgFindLoader(hgRouterData(html), ["rank_" + id + "/page"], function (value) {
    return value.content && Array.isArray(value.content.rankList);
  });
  if (!data || data.content.isSuccess === false) {
    throw SourceError("upstream_changed", "暂时无法读取红果榜单，请重试");
  }
  var genre = id === "hot-real-drama" ? HG_GENRES[0] : id === "hot-comic-drama" ? HG_GENRES[1] : null;
  var items = [];
  var seen = {};
  data.content.rankList.forEach(function (row) {
    if (!row || typeof row !== "object") return;
    var seriesId = typeof row.seriesId === "string" ? row.seriesId : typeof row.id === "string" ? row.id : "";
    var rank = toInt(row.rank, 0);
    if (!seriesId || !hgStr(row.title) || rank < 1 || seen[seriesId]) return;
    var drama = hgDramaFromRow({
      series_id_str: seriesId, title: row.title, cover: row.cover,
      episode_cnt: row.episodeCount, description: row.description, tags: row.tags
    }, genre);
    if (!drama) return;
    seen[seriesId] = true;
    items.push({ rank: rank, drama: drama, metric: hgClip(hgFirst(row.primaryMetricText, row.heatText), 100) });
  });
  var pagination = data.content.pagination || {};
  var total = toInt(pagination.totalPages, 0);
  if (toInt(pagination.pageNum, page) !== page) throw SourceError("not_found", "红果榜单没有这一页");
  return { items: items, totalPages: total, hasMore: total > 0 ? page < total : !!pagination.nextUrl };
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
  if (hgNumeric(seriesId)) {
    try {
      var mobile = hgMobileDetail(seriesId);
      if (mobile && mobile.chapters && mobile.chapters.length) return mobile;
    } catch (errMobile) {}
  }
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
  if (hgNumeric(seriesId) && hgNumeric(videoId)) {
    try {
      var mobileResult = hgMobileResolve(seriesId, videoId, params);
      mobileResult.danmakuId = videoId;
      return mobileResult;
    } catch (errMobile) {}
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

var HG_APP_BASE = "https://api5-normal-sinfonlineb.fqnovel.com";
var HG_REGISTER_URL = "https://log.snssdk.com/service/2/device_register/";
var HG_MOBILE_REFERER = "https://novel.snssdk.com/";
var HG_APP_UA = "com.phoenix.read/74532 (Linux; U; Android 16; zh_CN; 25053RT47C; Build/BP2A.250605.031.A3; Cronet/TTNetVersion:04657795 2026-01-23 QuicVersion:c67e9834 2025-09-08)";
var HG_PLAYBACK_UA = "com.phoenix.read/74532 (Linux; U; Android 12; zh_CN_#Hans; PGT-AN10; Build/V417IR;tt-ok/3.12.13.20)";
var HG_MASK64 = BigInt("0xffffffffffffffff");
var HG_ARGUS = null;
var HG_SPADE_SALT = "4dd4c2e6b83162090e52b3c7a6733ba41cb2462b829ab58a196b39db57177524f49baf7f08e8d68d26a72e37c1a95a2f1f05a51892aef2949732b62a38aadd58";

function hgHexBytes(hex) {
  var text = String(hex == null ? "" : hex);
  if (text.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(text)) return [];
  var out = [];
  for (var i = 0; i < text.length; i += 2) out.push(parseInt(text.slice(i, i + 2), 16));
  return out;
}

function hgBytesHex(bytes) {
  var out = "";
  for (var i = 0; i < bytes.length; i++) {
    var part = (bytes[i] & 255).toString(16);
    out += part.length === 1 ? "0" + part : part;
  }
  return out;
}

function hgUtf8Bytes(text) {
  return hgHexBytes(crypto.utf8ToHex(String(text == null ? "" : text)));
}

function hgUtf8String(bytes) {
  return crypto.hexToUtf8(hgBytesHex(bytes));
}

function hgMd5Bytes(bytes) { return hgHexBytes(crypto.md5Hex(hgBytesHex(bytes))); }
function hgSha512Bytes(bytes) { return hgHexBytes(crypto.sha512Hex(hgBytesHex(bytes))); }
function hgSm3Bytes(bytes) { return hgHexBytes(crypto.sm3Hex(hgBytesHex(bytes))); }
function hgB64Bytes(bytes) { return crypto.hexToBase64(hgBytesHex(bytes)); }
function hgBytesB64(text) { var out = hgDecodeBase64(text); return out === null ? [] : out; }
function hgAesEncryptBytes(key, iv, data) {
  return hgHexBytes(crypto.aesCbcEncryptRawHex(hgBytesHex(key), hgBytesHex(iv), hgBytesHex(data)));
}
function hgAesDecryptBytes(key, iv, data) {
  return hgHexBytes(crypto.aesCbcDecryptRawHex(hgBytesHex(key), hgBytesHex(iv), hgBytesHex(data)));
}

function hgConcat() {
  var out = [];
  for (var i = 0; i < arguments.length; i++) {
    var part = arguments[i];
    for (var j = 0; j < part.length; j++) out.push(part[j] & 255);
  }
  return out;
}

function hgPad16(data) {
  var padding = 16 - (data.length % 16);
  var out = data.slice();
  for (var i = 0; i < padding; i++) out.push(padding);
  return out;
}

function hgU32le(data, offset) {
  return ((data[offset] | (data[offset + 1] << 8) | (data[offset + 2] << 16) | (data[offset + 3] << 24)) >>> 0);
}

function hgReadU64(data, offset) {
  return BigInt(hgU32le(data, offset)) | (BigInt(hgU32le(data, offset + 4)) << BigInt(32));
}

function hgWriteU64(data, offset, value) {
  var low = Number(value & BigInt("0xffffffff"));
  var high = Number(value >> BigInt(32));
  for (var i = 0; i < 4; i++) {
    data[offset + i] = (low >>> (8 * i)) & 255;
    data[offset + 4 + i] = (high >>> (8 * i)) & 255;
  }
}

function hgRotl64(value, bits) {
  var shift = ((bits % 64) + 64) % 64;
  if (shift === 0) return value;
  return ((value << BigInt(shift)) | (value >> BigInt(64 - shift))) & HG_MASK64;
}

function hgRotl8(value, bits) {
  value &= 255;
  return ((value << bits) | (value >>> (8 - bits))) & 255;
}

function hgReverse8(value) {
  var out = 0;
  for (var bit = 0; bit < 8; bit++) out = (out << 1) | ((value >>> bit) & 1);
  return out;
}

function hgPopCount(value) {
  var count = 0;
  for (; value > 0; value >>>= 1) count += value & 1;
  return count;
}

function hgAppendVarint(out, value) {
  var n = Number(value);
  while (n >= 128) {
    out.push((n % 128) | 128);
    n = Math.floor(n / 128);
  }
  out.push(n);
}

function hgVarintField(out, field, value) {
  hgAppendVarint(out, field * 8);
  hgAppendVarint(out, value);
}

function hgBytesField(out, field, value) {
  hgAppendVarint(out, field * 8 + 2);
  hgAppendVarint(out, value.length);
  for (var i = 0; i < value.length; i++) out.push(value[i]);
}

function hgArgusSetup() {
  if (HG_ARGUS !== null) return HG_ARGUS;
  var key = hgHexBytes("ac1adaae95a7af94a5114ab3b3a97dd80050aa0a39314c40528caec95256c28c");
  var derived = hgSm3Bytes(hgConcat(key, [0x3c, 0xcc, 0x56, 0x7b], key));
  var rounds = [];
  for (var i = 0; i < 4; i++) rounds.push(hgReadU64(derived, i * 8));
  var magic = BigInt("0x3dc94c3a046d678b");
  for (var index = 4; index < 72; index++) {
    var mixed = hgRotl64(rounds[index - 1], -3) ^ rounds[index - 3];
    mixed ^= hgRotl64(mixed, -1);
    var bit = (magic >> BigInt((index - 4) % 62)) & BigInt(1);
    rounds.push(((~rounds[index - 4]) & HG_MASK64) ^ mixed ^ bit ^ BigInt(3));
  }
  HG_ARGUS = {
    rounds: rounds,
    aesKeyHex: hgBytesHex(hgMd5Bytes(key.slice(0, 16))),
    ivHex: hgBytesHex(hgMd5Bytes(key.slice(16, 32)))
  };
  return HG_ARGUS;
}

function hgArgusSeal(message) {
  var material = hgArgusSetup();
  var data = hgPad16(message);
  for (var offset = 0; offset < data.length; offset += 16) {
    var left = hgReadU64(data, offset);
    var right = hgReadU64(data, offset + 8);
    for (var r = 0; r < material.rounds.length; r++) {
      var next = left ^ (hgRotl64(right, 1) & hgRotl64(right, 8)) ^ hgRotl64(right, 2) ^ material.rounds[r];
      left = right;
      right = next;
    }
    hgWriteU64(data, offset, left);
    hgWriteU64(data, offset + 8, right);
  }
  var xor = [0xd0, 0x4f, 0xfd, 0xff, 0xd0, 0x4f, 0xfd, 0xff];
  for (var x = 0; x < data.length; x++) data[x] ^= xor[x % 8];
  var reversed = hgConcat(xor, data).reverse();
  var container = hgPad16(hgConcat([0xa6, 0xe7, 0x83, 0xee, 0x70, 0x01, 0x10, 0x09, 0x18], reversed, [0x56, 0x7b]));
  var encrypted = hgHexBytes(crypto.aesCbcEncryptRawHex(material.aesKeyHex, material.ivHex, hgBytesHex(container)));
  return hgB64Bytes(hgConcat([0x3c, 0xcc], encrypted));
}

function hgPlayerArgus(query, body, timestamp, deviceId, nonce) {
  var bodyHash = body === null ? hgSm3Bytes(new Array(16).fill(0)) : hgSm3Bytes(hgMd5Bytes(hgUtf8Bytes(body)));
  var queryHash = hgSm3Bytes(hgUtf8Bytes(query));
  var counters = [];
  hgVarintField(counters, 1, 1);
  hgVarintField(counters, 2, 1);
  hgVarintField(counters, 3, 1);
  hgVarintField(counters, 7, 3348294860);
  var env = [];
  hgBytesField(env, 1, hgUtf8Bytes("25053RT47C"));
  hgBytesField(env, 2, hgUtf8Bytes("16"));
  hgBytesField(env, 3, hgUtf8Bytes("update_64"));
  hgVarintField(env, 4, 2147483648);
  var msg = [];
  hgVarintField(msg, 1, 0x20200929 * 2);
  hgVarintField(msg, 2, 2);
  hgVarintField(msg, 3, hgU32le(nonce, 6) & 0x7fffffff);
  hgBytesField(msg, 4, hgUtf8Bytes("8662"));
  hgBytesField(msg, 5, hgUtf8Bytes(deviceId));
  hgBytesField(msg, 6, hgUtf8Bytes("1611921764"));
  hgBytesField(msg, 7, hgUtf8Bytes("7.4.5.32"));
  hgBytesField(msg, 8, hgUtf8Bytes("v04.07.01-ml-android"));
  hgVarintField(msg, 9, 135135744);
  hgBytesField(msg, 10, new Array(8).fill(0));
  hgVarintField(msg, 11, 0);
  hgVarintField(msg, 12, timestamp * 2);
  hgBytesField(msg, 13, bodyHash.slice(0, 6));
  hgBytesField(msg, 14, queryHash.slice(0, 6));
  hgBytesField(msg, 15, counters);
  hgBytesField(msg, 16, []);
  hgBytesField(msg, 20, hgUtf8Bytes("none"));
  hgVarintField(msg, 21, 738);
  hgBytesField(msg, 23, env);
  hgVarintField(msg, 25, 2);
  return hgArgusSeal(msg);
}

function hgLadon(aid, timestamp, prefix, suffix) {
  var digest = hgUtf8Bytes(hgBytesHex(hgMd5Bytes(hgConcat(prefix, hgUtf8Bytes(aid)))));
  var left = hgReadU64(digest, 0);
  var right = hgReadU64(digest, 8);
  var queue = [hgReadU64(digest, 16), hgReadU64(digest, 24)];
  var keys = [];
  for (var index = 0; index < 34; index++) {
    keys.push(left);
    var mixed = ((hgRotl64(right, -8) + left) & HG_MASK64) ^ BigInt(index);
    queue.push(mixed);
    left = mixed ^ hgRotl64(left, 3);
    right = queue.shift();
  }
  var data = hgPad16(hgUtf8Bytes(timestamp + "-1611921764-" + suffix));
  for (var offset = 0; offset < data.length; offset += 16) {
    var blockLeft = hgReadU64(data, offset);
    var blockRight = hgReadU64(data, offset + 8);
    for (var k = 0; k < keys.length; k++) {
      blockRight = keys[k] ^ ((blockLeft + hgRotl64(blockRight, -8)) & HG_MASK64);
      blockLeft = blockRight ^ hgRotl64(blockLeft, 3);
    }
    hgWriteU64(data, offset, blockLeft);
    hgWriteU64(data, offset + 8, blockRight);
  }
  return hgB64Bytes(hgConcat(prefix, data));
}

function hgSignPlayer(rawQuery, body, aid, deviceId, nowMs, nonce) {
  var stamp = Math.floor(nowMs / 1000) >>> 0;
  var headers = {};
  var queryHash = hgMd5Bytes(hgUtf8Bytes(rawQuery));
  var payload = new Array(20).fill(0);
  for (var i = 0; i < 4; i++) payload[i] = queryHash[i];
  if (body !== null) {
    var bodyHash = hgMd5Bytes(hgUtf8Bytes(body));
    for (var b = 0; b < 4; b++) payload[4 + b] = bodyHash[b];
    headers["X-SS-STUB"] = hgBytesHex(bodyHash).toUpperCase();
  }
  var stamps = [0, 6, 11, 28];
  for (var s = 0; s < stamps.length; s++) payload[12 + s] = stamps[s];
  payload[16] = (stamp >>> 24) & 255;
  payload[17] = (stamp >>> 16) & 255;
  payload[18] = (stamp >>> 8) & 255;
  payload[19] = stamp & 255;
  var key = [0x44, 0xb9, 0xb9, 0xd9, 0xa4, 0xae, 0xf9, 0xfc, 0xa4, 0x93, 0xaa, 0x75, 0x7c, 0xa3, 0xc2, 0xc4, 0xa4, 0x96, 0x93, 0x8f];
  for (var x = 0; x < 20; x++) payload[x] ^= key[x];
  for (var y = 0; y < 20; y++) {
    var mixed = hgRotl8(payload[y], 4) ^ payload[(y + 1) % 20];
    payload[y] = hgReverse8(mixed) ^ 0xff ^ 20;
  }
  headers["X-Khronos"] = String(stamp);
  headers["X-Gorgon"] = "8404401c0000" + hgBytesHex(payload);
  headers["X-SS-Req-Ticket"] = String(nowMs);
  headers["X-Argus"] = hgPlayerArgus(rawQuery, body, stamp, deviceId, nonce);
  headers["X-Ladon"] = hgLadon(String(aid), stamp, nonce.slice(2, 6), String(aid));
  return headers;
}

function hgEncodeQuery(params) {
  var parts = [];
  var keys = Object.keys(params || {});
  for (var i = 0; i < keys.length; i++) {
    parts.push(encodeURIComponent(keys[i]) + "=" + encodeURIComponent(String(params[keys[i]] == null ? "" : params[keys[i]])));
  }
  return parts.join("&");
}

function hgUuid() {
  var raw = crypto.randomHex(16);
  return raw.slice(0, 8) + "-" + raw.slice(8, 12) + "-4" + raw.slice(13, 16) + "-a" + raw.slice(17, 20) + "-" + raw.slice(20, 32);
}

function hgAppQuery(deviceId, installId) {
  return {
    aid: "8662", app_name: "novelread", version_code: "74532", version_name: "7.4.5.32",
    manifest_version_code: "74532", update_version_code: "74532", channel: "update_64",
    device_platform: "android", os: "android", ssmix: "a", device_type: "25053RT47C",
    device_brand: "Redmi", language: "zh", os_api: "36", os_version: "16",
    resolution: "1280*2772", dpi: "520", ac: "wifi", device_id: deviceId, iid: installId
  };
}

function hgDeviceFromCache() {
  try {
    var raw = cache.get("hgMobileDevice");
    if (raw === null || raw === undefined || raw === "") return null;
    var state = JSON.parse(String(raw));
    if (state && hgNumeric(state.deviceId) && hgNumeric(state.installId) && state.deviceId !== "0" && state.installId !== "0") return state;
  } catch (err) {}
  return null;
}

function hgRegisterDevice() {
  var query = hgAppQuery("", "");
  delete query.device_id;
  delete query.iid;
  delete query.aid;
  query.aid = "8662";
  query.req_id = hgUuid();
  var now = Date.now();
  query._rticket = String(now);
  var header = {
    display_name: "红果免费短剧", aid: 8662, app_version: "7.4.5.32", version_code: 74532,
    manifest_version_code: 74532, update_version_code: 74532, channel: "update_64",
    package: "com.phoenix.read", app_language: "zh", os: "Android", os_version: "16", os_api: 36,
    device_model: "25053RT47C", device_brand: "Redmi", device_manufacturer: "Xiaomi", cpu_abi: "arm64-v8a",
    density_dpi: 520, display_density: "xxhdpi", resolution: "2772x1280", language: "zh", timezone: 8,
    access: "wifi", openudid: crypto.randomHex(8), clientudid: hgUuid(), cdid: hgUuid(), region: "CN",
    tz_name: "Asia/Shanghai", tz_offset: 28800, sim_region: "cn", device_platform: "android",
    not_request_sender: 0, is_system_app: 0, sdk_flavor: "china", rom: "OS2.0", rom_version: "BP2A.250605.031.A3"
  };
  var body = JSON.stringify({ magic_tag: "ss_app_log", header: header, _gen_time: now });
  var response;
  try {
    response = http.request({
      method: "POST",
      url: HG_REGISTER_URL + "?" + hgEncodeQuery(query),
      headers: { "User-Agent": HG_APP_UA, "Accept": "application/json", "Content-Type": "application/json; charset=utf-8" },
      body: body, timeoutMs: 20000, responseType: "text", maxRedirects: 5
    });
  } catch (err) {
    throw SourceError("network_error", "红果设备注册请求失败，请检查网络后重试");
  }
  var status = response && response.status ? response.status : 0;
  if (status < 200 || status >= 300) {
    throw SourceError("upstream_changed", "红果设备注册接口返回 HTTP " + status);
  }
  var result;
  try { result = JSON.parse(String(response.body || "")); } catch (err) { throw SourceError("parse_error", "红果设备注册返回内容无效"); }
  var deviceId = hgFirst(result.device_id_str, result.device_id, result.data && result.data.device_id_str, result.data && result.data.device_id);
  var installId = hgFirst(result.install_id_str, result.install_id, result.data && result.data.install_id_str, result.data && result.data.install_id);
  if (!hgNumeric(deviceId) || !hgNumeric(installId) || deviceId === "0" || installId === "0") {
    throw SourceError("upstream_changed", "红果设备注册未返回有效设备号");
  }
  var state = { deviceId: deviceId, installId: installId };
  cache.set("hgMobileDevice", JSON.stringify(state));
  return state;
}

function hgEnsureDevice() {
  var state = hgDeviceFromCache();
  if (state !== null) return state;
  return hgRegisterDevice();
}

function hgAppRequest(method, path, extra, payload) {
  var state = hgEnsureDevice();
  var query = hgAppQuery(state.deviceId, state.installId);
  var extraKeys = Object.keys(extra || {});
  for (var i = 0; i < extraKeys.length; i++) query[extraKeys[i]] = extra[extraKeys[i]];
  var body = payload === null || payload === undefined ? null : JSON.stringify(payload);
  var now = Date.now();
  query._rticket = String(now);
  var rawQuery = hgEncodeQuery(query);
  var address = HG_APP_BASE + path;
  var headers = {
    "User-Agent": HG_APP_UA, "Accept": "application/json",
    "X-XS-From-Web": "0", "Sdk-Version": "2"
  };
  var nonce = hgHexBytes(crypto.randomHex(11));
  var signed = hgSignPlayer(rawQuery, body, "8662", state.deviceId, now, nonce);
  var signedKeys = Object.keys(signed);
  for (var s = 0; s < signedKeys.length; s++) headers[signedKeys[s]] = signed[signedKeys[s]];
  if (body !== null) headers["Content-Type"] = "application/json; charset=utf-8";
  var response;
  try {
    response = http.request({
      method: method, url: address + "?" + rawQuery, headers: headers,
      body: body === null ? "" : body, timeoutMs: 20000, responseType: "text"
    });
  } catch (err) {
    throw SourceError("network_error", "红果 App 接口请求失败，请检查网络后重试");
  }
  var status = response && response.status ? response.status : 0;
  if (status < 200 || status >= 300) {
    throw SourceError("upstream_changed", "红果 App 接口返回 HTTP " + status);
  }
  var text = String(response.body || "");
  if (!text) throw SourceError("upstream_changed", "红果 App 接口返回空响应");
  var result;
  try { result = JSON.parse(text); } catch (err) { throw SourceError("parse_error", "红果 App 接口返回内容无法解析"); }
  var code = hgFirst(result.code, result.Code, result.status_code, result.BaseResp && result.BaseResp.StatusCode);
  if (code !== "" && code !== "0") {
    throw SourceError("upstream_changed", "红果 App 接口错误（" + code + "）");
  }
  return result;
}

function hgU32Bean(value) {
  var out = [value & 255, (value >>> 8) & 255, (value >>> 16) & 255, (value >>> 24) & 255];
  return out;
}

function hgMobileContentKey(value) {
  var raw = hgBytesB64(value);
  if (raw.length < 3 || raw.length > 1024) throw new Error("invalid media key");
  var tagLength = (raw[0] ^ raw[1] ^ raw[2]) - 48;
  var contentLength = raw.length - tagLength - 1;
  if (tagLength < 1 || contentLength < 33 || contentLength >= raw.length) throw new Error("invalid media key layout");
  var seed = raw[raw.length - tagLength - 2] ^ raw[raw.length - tagLength - 1];
  var tag = "";
  for (var i = 0; i < tagLength; i++) tag += String.fromCharCode(raw[raw.length - tagLength + i] ^ seed);
  if (tag === "app_v2" || tag === "web_v2") throw new Error("unsupported media key version");
  var decoded = [];
  var previousEven = 250;
  var previousOdd = 85;
  for (var index = 0; index < contentLength; index++) {
    var current = raw[1 + index];
    var previous = previousEven;
    if (index % 2 === 0) previousEven = current;
    else { previous = previousOdd; previousOdd = current; }
    decoded.push(((previous ^ current) - 21 - hgPopCount(index)) & 255);
  }
  var paddingChar = String.fromCharCode(decoded[0]);
  var padding = /^[0-9a-zA-Z]$/.test(paddingChar) ? parseInt(paddingChar, 36) : NaN;
  if (isNaN(padding) || contentLength - padding - 1 !== 32) throw new Error("invalid media key content");
  var keyHex = "";
  for (var k = 1; k <= 32; k++) keyHex += String.fromCharCode(decoded[k]);
  if (!/^[0-9a-fA-F]{32}$/.test(keyHex)) throw new Error("invalid aes key");
  return crypto.hexToBase64(keyHex.toLowerCase());
}

function hgMobileDecodeSpadeUrl(value, seed) {
  var raw = hgBytesB64(value);
  if (raw.length < 20 || raw[0] !== 0xa8 || raw[2] !== 1 || raw[3] !== 0) throw new Error("invalid spade url");
  var salt = hgHexBytes(HG_SPADE_SALT);
  var seedBytes = hgBytesB64(seed);
  var material = hgSha512Bytes(hgConcat(hgSha512Bytes(seedBytes), salt));
  var size = Math.floor((raw.length - 4) / 16) * 16;
  var plain = hgAesDecryptBytes(material.slice(0, 16), material.slice(16, 32), raw.slice(4, 4 + size));
  var padding = plain[plain.length - 1];
  if (padding >= 1 && padding <= 16) {
    var valid = true;
    for (var p = plain.length - padding; p < plain.length; p++) if (plain[p] !== padding) valid = false;
    if (valid) plain = plain.slice(0, plain.length - padding);
  }
  while (plain.length && plain[plain.length - 1] === 0) plain.pop();
  var address = hgUtf8String(plain).trim();
  if (!/^https?:\/\//i.test(address)) throw new Error("invalid spade url payload");
  return address;
}

function hgMobileMediaAddress(value, seed) {
  if (typeof value !== "string") return "";
  var text = hgTrim(value);
  if (!text || text.length > 8192) return "";
  if (/^https?:\/\//i.test(text)) return text;
  try {
    if (seed) return hgMobileDecodeSpadeUrl(text, seed);
    var decoded = hgUtf8String(hgBytesB64(text)).trim();
    return /^https?:\/\//i.test(decoded) ? decoded : "";
  } catch (err) { return ""; }
}

function hgAllowUrl(url) {
  if (typeof host === "undefined" || !host || typeof host.allowHost !== "function") return;
  var match = /^https?:\/\/([^\/?#]+)/i.exec(hgTrim(url));
  if (!match) return;
  try { host.allowHost(match[1].toLowerCase()); } catch (err) {}
}

function hgMobileAddresses(variant, seed) {
  var fields = ["main_url", "backup_url", "backup_url_1", "backup_url_2", "backup_urls", "backup_url_list", "url_list"];
  var out = [];
  var seen = {};
  function add(value) {
    if (Array.isArray(value)) { for (var i = 0; i < value.length; i++) add(value[i]); return; }
      var address = hgMobileMediaAddress(value, seed);
    if (address && !seen[address]) { seen[address] = true; hgAllowUrl(address); out.push(address); }
  }
  for (var f = 0; f < fields.length; f++) add(variant[fields[f]]);
  return out;
}

function hgMobileQuality(meta, url) {
  var definition = hgFirst(meta.definition, meta.quality);
  var match = /(\d{3,4})/.exec(definition);
  if (match) {
    var def = parseInt(match[1], 10);
    if (def >= 144 && def <= 4320) return def;
  }
  var height = toInt(hgFirst(meta.vheight, meta.height), 0);
  var width = toInt(hgFirst(meta.vwidth, meta.width), 0);
  if (width > 0 && (height === 0 || width < height)) return width;
  if (height > 0) return height;
  return hgUrlQuality(url);
}

function hgSelectMobileMedia(model) {
  var variants = [];
  if (Array.isArray(model.video_list)) variants = model.video_list;
  else if (model.video_list && typeof model.video_list === "object") {
    var keys = Object.keys(model.video_list);
    for (var i = 0; i < keys.length; i++) variants.push(model.video_list[keys[i]]);
  }
  var seed = hgFirst(model.key_seed);
  var durationSeconds = Number(hgFirst(model.video_duration, model.duration));
  var durationMs = isFinite(durationSeconds) && durationSeconds > 0 ? Math.floor(durationSeconds * 1000) : 0;
  var routes = [];
  var seen = {};
  for (var v = 0; v < variants.length; v++) {
    var variant = variants[v];
    if (!variant || typeof variant !== "object") continue;
    var meta = {};
    var metaKeys = Object.keys(variant.video_meta && typeof variant.video_meta === "object" ? variant.video_meta : {});
    for (var m = 0; m < metaKeys.length; m++) meta[metaKeys[m]] = variant.video_meta[metaKeys[m]];
    var ownKeys = Object.keys(variant);
    for (var o = 0; o < ownKeys.length; o++) if (meta[ownKeys[o]] === undefined) meta[ownKeys[o]] = variant[ownKeys[o]];
    var codec = hgFirst(meta.codec_type).toLowerCase();
    var gear = hgFirst(meta.gear_des_key).toLowerCase();
    if (codec === "bytevc2" || gear.indexOf("bytevc2") >= 0) continue;
    var addresses = hgMobileAddresses(variant, seed);
    if (!addresses.length) continue;
    var encryption = {};
    if (variant.encrypt_info && typeof variant.encrypt_info === "object") {
      var encKeys = Object.keys(variant.encrypt_info);
      for (var e = 0; e < encKeys.length; e++) encryption[encKeys[e]] = variant.encrypt_info[encKeys[e]];
    } else if (typeof variant.encrypt_info === "string" && variant.encrypt_info !== "") {
      try { encryption = JSON.parse(variant.encrypt_info) || {}; } catch (err) {}
    }
    var spade = hgFirst(encryption.spade_a, variant.spade_a);
    var method = hgFirst(encryption.encryption_method, variant.encryption_method).toLowerCase();
    var encrypted = encryption.encrypt === true || variant.encrypt === true || method === "cenc-aes-ctr" || spade !== "";
    var cencKey = "";
    if (encrypted) {
      try { cencKey = hgMobileContentKey(spade); } catch (err) { continue; }
    }
    for (var a = 0; a < addresses.length; a++) {
      var url = addresses[a];
      if (seen[url]) continue;
      seen[url] = true;
      var route = {
        url: url,
        headers: { "Referer": HG_MOBILE_REFERER, "User-Agent": HG_UA },
        format: hgUrlFormat(url, hgFirst(meta.format))
      };
      var quality = hgMobileQuality(meta, url);
      if (quality > 0) route.quality = quality;
      if (cencKey) route.cencKey = cencKey;
      if (durationMs > 0) route.durationMs = durationMs;
      routes.push(route);
    }
  }
  if (!routes.length) throw new Error("mobile model has no usable media");
  routes.sort(function (left, right) { return toInt(right.quality, 0) - toInt(left.quality, 0); });
  var qualities = [];
  for (var r = 0; r < routes.length; r++) {
    var q = toInt(routes[r].quality, 0);
    if (q > 0 && qualities.indexOf(q) < 0) qualities.push(q);
  }
  return { routes: routes, qualities: qualities };
}

function hgMobileDetail(seriesId) {
  var result = hgAppRequest("POST", "/novel/player/video_detail/v1/", null, { series_id: seriesId });
  var data = result && result.data && result.data.video_data ? result.data.video_data : null;
  if (!data || typeof data !== "object") throw new Error("mobile detail data empty");
  var rowSeries = hgFirst(data.series_id_str, data.series_id);
  if (rowSeries !== seriesId) throw new Error("mobile detail series mismatch");
  var drama = hgDramaFromRow(data, null);
  if (!drama) throw new Error("mobile detail drama invalid");
  var videos = Array.isArray(data.video_list) ? data.video_list : [];
  var chapters = [];
  var seen = {};
  for (var i = 0; i < videos.length; i++) {
    var video = videos[i];
    if (!video || typeof video !== "object") continue;
    var vid = hgFirst(video.vid);
    var index = toInt(video.vid_index, 0);
    if (!hgNumeric(vid) || index < 1 || seen[vid] || seen["i" + index]) continue;
    seen[vid] = true;
    seen["i" + index] = true;
    chapters.push({
      id: "ep-" + index + "-" + vid,
      title: "第 " + index + " 集",
      number: index,
      pageUrl: HG_BASE + "/player/" + encodeURIComponent(seriesId) + "/" + encodeURIComponent(vid)
    });
  }
  chapters.sort(function (left, right) { return left.number - right.number; });
  if (!chapters.length) throw new Error("mobile detail has no episodes");
  return { drama: drama, chapters: chapters };
}

function hgMobileResolve(seriesId, videoId, params) {
  if (!hgNumeric(seriesId) || !hgNumeric(videoId)) throw new Error("mobile resolve ids invalid");
  var extra = {
    video_id: videoId, video_id_type: "0", device_level: "1", need_all_video_definition: "1",
    need_mp4_align: "0", use_os_player: "0", video_platform: "1024", source: "0", from_video_id: ""
  };
  var result = hgAppRequest("GET", "/reading/bookapi/video_tab/multi_video_model/v1/", extra, null);
  var root = result && result.data && typeof result.data === "object" ? result.data : {};
  var data = root;
  if (root.video_model_data && typeof root.video_model_data === "object" && root.video_model_data[videoId]) {
    data = root.video_model_data[videoId];
  } else if (root[videoId] && typeof root[videoId] === "object") {
    data = root[videoId];
  }
  var model = null;
  if (data && data.video_model) model = hgDecodeModel(data.video_model);
  if (!model && data && Array.isArray(data.video_list)) {
    model = { video_list: data.video_list, video_duration: data.video_duration, duration: data.duration };
  }
  if (!model && data && typeof data === "object") model = hgDecodeModel(data);
  if (!model || typeof model !== "object") throw new Error("mobile play model invalid");
  var selected = hgSelectMobileMedia(model);
  var routes = selected.routes;
  var requested = toInt(params && params.quality, 0);
  var chosen = routes[0];
  var matched = false;
  if (requested > 0) {
    for (var i = 0; i < routes.length; i++) {
      if (toInt(routes[i].quality, 0) === requested) { chosen = routes[i]; matched = true; break; }
    }
  }
  var answer = { url: chosen.url, headers: chosen.headers, format: chosen.format || "mp4", routes: routes };
  if (chosen.cencKey) answer.cencKey = chosen.cencKey;
  if (selected.qualities.length) answer.qualities = selected.qualities;
  var q = toInt(chosen.quality, 0);
  if (q > 0) answer.quality = q;
  if (requested > 0 && !matched && selected.qualities.length) answer.warning = "未找到所选清晰度，已切换其他线路";
  return answer;
}

defineSource({
  categories: function () { return hgCategories(); },
  list: hgList,
  rankings: hgRankings,
  search: hgSearch,
  detail: hgDetail,
  resolve: hgResolve,
  danmaku: hgDanmaku
});
