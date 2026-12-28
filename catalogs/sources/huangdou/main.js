var HD_SITES = [
  "https://ferncider.cc",
  "https://onyxripple.cc",
  "https://reeflumen.cc",
  "https://niniharbor.top",
  "https://halomeadow.top",
  "https://larksummit.icu"
];
var HD_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36";
var HD_PAGE_SIZE = 30;

function hdTrim(value) {
  return String(value == null ? "" : value).replace(/^\s+|\s+$/g, "");
}

function hdIsObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hdText(row, keys) {
  if (!hdIsObject(row)) return "";
  for (var i = 0; i < keys.length; i++) {
    var value = row[keys[i]];
    if (typeof value === "string" && hdTrim(value) !== "") return hdTrim(value);
    if (typeof value === "number" || typeof value === "boolean") return String(value);
  }
  return "";
}

function hdFirst(values) {
  for (var i = 0; i < values.length; i++) {
    var value = hdTrim(values[i]);
    if (value !== "") return value;
  }
  return "";
}

function hdTags(value) {
  var out = [];
  function add(raw) {
    var tag = hdTrim(raw);
    if (tag !== "" && out.indexOf(tag) < 0) out.push(tag);
  }
  if (Array.isArray(value)) {
    for (var i = 0; i < value.length; i++) {
      var item = value[i];
      if (hdIsObject(item)) add(hdText(item, ["name", "title", "label", "tag"]));
      else if (item != null) add(item);
    }
  } else if (typeof value === "string") {
    var parts = value.split(/[,，\/、;；]/);
    for (var j = 0; j < parts.length; j++) add(parts[j]);
  }
  return out;
}

function hdRows(value) {
  if (Array.isArray(value)) return value;
  if (hdIsObject(value)) {
    var keys = ["list", "items", "rows", "data"];
    for (var i = 0; i < keys.length; i++) {
      if (Array.isArray(value[keys[i]])) return value[keys[i]];
    }
  }
  return [];
}

function hdData(parsed) {
  if (!hdIsObject(parsed)) return {};
  if (hdIsObject(parsed.data)) return parsed.data;
  return parsed;
}

function hdDrama(row, site) {
  if (!hdIsObject(row)) return null;
  var id = hdText(row, ["id", "drama_id"]).replace(/^rp_/, "");
  if (id === "") return null;
  var title = hdFirst([hdText(row, ["name", "title", "t"]), id]);
  var drama = {
    dramaId: id,
    title: title.slice(0, 200)
  };
  var cover = hdText(row, ["img_y", "img_x", "img", "cover", "pic"]);
  if (cover !== "") {
    cover = cover.replace(/\\\//g, "/");
    var coverUrl = joinURL(site + "/", cover);
    if (/^https?:\/\//i.test(coverUrl)) drama.cover = coverUrl;
  }
  var desc = hdText(row, ["description", "summary", "intro"]);
  if (desc !== "") drama.description = desc.slice(0, 500);
  var tags = hdTags(row.tags);
  if (tags.length > 0) drama.tags = tags;
  var category = hdText(row, ["category", "category_name", "categoryName"]);
  if (category !== "") drama.categoryName = category.slice(0, 40);
  var remark = hdText(row, ["update_label", "corner", "remark"]);
  var count = toInt(hdText(row, ["episode_count", "episodeCount", "episodes_count"]), 0);
  if (count <= 0 && Array.isArray(row.episodes)) count = row.episodes.length;
  if (count > 0) drama.episodes = count;
  if (remark !== "") drama.badge = remark.slice(0, 40);
  else if (count > 0) drama.badge = "全" + count + "集";
  return drama;
}

function hdHeaders(site) {
  return {
    "User-Agent": HD_UA,
    "Accept": "application/json, text/plain, */*",
    "Content-Type": "application/json",
    "Origin": site,
    "Referer": site + "/"
  };
}

function hdPost(site, path, payload) {
  var res = http.request({
    method: "POST",
    url: site + path,
    headers: hdHeaders(site),
    body: JSON.stringify(payload || {}),
    timeoutMs: 15000
  });
  var status = res && res.status ? res.status : 0;
  if (status === 404) throw SourceError("not_found", "黄豆接口不存在（HTTP 404）");
  if (status === 429) throw SourceError("rate_limited", "黄豆访问过于频繁（HTTP 429）");
  if (status === 401 || status === 403) throw SourceError("blocked", "黄豆访问被拦截（HTTP " + status + "）");
  if (status < 200 || status >= 300) {
    var httpError = new Error("黄豆请求失败（HTTP " + status + "）");
    httpError.code = "network_error";
    throw httpError;
  }
  var body = String(res.body || "");
  if (body.indexOf("Just a moment") >= 0 || body.indexOf("cf-chl-") >= 0) {
    throw SourceError("blocked", "黄豆被站点防护拦截");
  }
  var parsed;
  try {
    parsed = JSON.parse(body);
  } catch (e) {
    throw SourceError("parse_error", "黄豆接口返回的不是有效 JSON");
  }
  if (!hdIsObject(parsed)) throw SourceError("parse_error", "黄豆接口返回格式异常");
  var state = parsed.status != null ? String(parsed.status) : "";
  if (state !== "" && state !== "y" && state !== "ok" && state !== "success" && state !== "200") {
    var code = hdFirst([hdText(parsed, ["errorCode", "error_code", "code"]), state]);
    var message = hdFirst([hdText(parsed, ["msg", "message", "error"]), "接口拒绝请求"]);
    var apiError;
    if (code === "404") apiError = SourceError("not_found", "黄豆" + message);
    else if (code === "429") apiError = SourceError("rate_limited", "黄豆" + message);
    else apiError = SourceError("upstream_changed", "黄豆" + message + "（" + code + "）");
    apiError.apiError = true;
    throw apiError;
  }
  return parsed;
}

function hdApi(path, payload) {
  var lastError = null;
  for (var i = 0; i < HD_SITES.length; i++) {
    var site = HD_SITES[i];
    try {
      return { json: hdPost(site, path, payload), site: site };
    } catch (e) {
      if (e && e.apiError) throw e;
      lastError = e;
    }
  }
  if (lastError && lastError.code && lastError.name === "SourceError") throw lastError;
  throw SourceError("network_error", "黄豆站点连接失败：" + String(lastError && lastError.message ? lastError.message : lastError || "未知错误"));
}

function hdCatalog(page, query) {
  var payload = { page: String(page), page_size: String(HD_PAGE_SIZE) };
  if (query !== "") payload.keywords = query;
  var response = hdApi("/api/drama/list", payload);
  var root = hdData(response.json);
  var rows = hdRows(root);
  var items = [];
  var seen = {};
  for (var i = 0; i < rows.length; i++) {
    var drama = hdDrama(rows[i], response.site);
    if (!drama || seen[drama.dramaId]) continue;
    if (query !== "") {
      var haystack = [
        drama.title,
        drama.description || "",
        (drama.tags || []).join(" "),
        drama.categoryName || ""
      ].join(" ").toLowerCase();
      if (haystack.indexOf(query.toLowerCase()) < 0) continue;
    }
    seen[drama.dramaId] = true;
    items.push(drama);
    if (items.length >= 100) break;
  }
  var total = toInt(hdText(root, ["total", "total_count", "count"]), 0);
  var totalPages = total > 0 ? Math.ceil(total / HD_PAGE_SIZE) : (rows.length >= HD_PAGE_SIZE ? page + 1 : page);
  if (totalPages < page) totalPages = page;
  return {
    items: items,
    page: page,
    totalPages: totalPages,
    hasMore: page < totalPages
  };
}

function hdChapters(row, id) {
  var episodes = Array.isArray(row.episodes) ? row.episodes : [];
  var count = toInt(hdText(row, ["episode_count", "episodeCount"]), 0);
  if (count <= 0) count = episodes.length;
  if (count <= 0 || count > 10000) throw SourceError("parse_error", "黄豆返回了无效集数");
  var source = episodes.length > 0 ? episodes : [];
  var total = source.length > 0 ? source.length : count;
  var chapters = [];
  var seen = {};
  for (var i = 0; i < total; i++) {
    var episode = i < source.length && hdIsObject(source[i]) ? source[i] : {};
    var sequence = toInt(hdText(episode, ["seq", "episode", "ep", "number"]), i + 1);
    if (sequence <= 0) sequence = i + 1;
    var chapterId = String(sequence);
    if (seen[chapterId]) continue;
    seen[chapterId] = true;
    var title = hdFirst([hdText(episode, ["name", "title"]), "第" + sequence + "集"]);
    chapters.push({
      id: chapterId,
      title: title.slice(0, 100),
      number: sequence
    });
  }
  chapters.sort(function (a, b) { return a.number - b.number; });
  return chapters;
}

function hdValidId(value) {
  return /^[A-Za-z0-9_-]{1,100}$/.test(value);
}

defineSource({
  categories: function () {
    return [{ id: "all", name: "全部" }];
  },

  list: function (params) {
    var p = params || {};
    var page = toInt(p.page, 1);
    if (page < 1) page = 1;
    return hdCatalog(page, "");
  },

  search: function (params) {
    var p = params || {};
    var query = hdTrim(p.query);
    var page = toInt(p.page, 1);
    if (page < 1) page = 1;
    if (query === "") {
      return { items: [], page: page, totalPages: page, hasMore: false };
    }
    return hdCatalog(page, query);
  },

  detail: function (params) {
    var p = params || {};
    var id = hdTrim(p.id).replace(/^rp_/, "");
    if (!hdValidId(id)) throw SourceError("parse_error", "黄豆剧集 ID 无效");
    var response = hdApi("/api/drama/detail", { id: id });
    var root = hdData(response.json);
    if (!hdIsObject(root)) throw SourceError("not_found", "黄豆短剧不存在或已下架");
    var returnedId = hdText(root, ["id", "drama_id"]).replace(/^rp_/, "");
    if (returnedId !== "" && returnedId !== id) {
      throw SourceError("parse_error", "黄豆详情返回了其他剧集");
    }
    var drama = hdDrama(root, response.site);
    if (!drama) throw SourceError("not_found", "黄豆短剧不存在或已下架");
    var chapters = hdChapters(root, id);
    if (chapters.length === 0) throw SourceError("parse_error", "黄豆未找到可用分集");
    drama.episodes = chapters.length;
    return { drama: drama, chapters: chapters };
  },

  resolve: function (params) {
    var p = params || {};
    var drama = p.drama || {};
    var chapter = p.chapter || {};
    var id = hdTrim(drama.dramaId != null ? drama.dramaId : (p.id != null ? p.id : "")).replace(/^rp_/, "");
    if (!hdValidId(id)) throw SourceError("parse_error", "黄豆剧集 ID 无效");
    var rawSeq = hdTrim(chapter.id != null ? chapter.id : (chapter.number != null ? chapter.number : "1"));
    var seqMatch = /(\d+)/.exec(rawSeq);
    var seq = seqMatch ? toInt(seqMatch[1], 1) : 1;
    if (seq < 1) seq = 1;
    var response = hdApi("/api/drama/play", { id: id, seq: String(seq) });
    var root = hdData(response.json);
    var raw = hdText(root, ["m3u8", "url", "play_url", "playUrl", "video_url", "videoUrl"]);
    if (raw === "") {
      var preview = hdText(root, ["is_preview", "isPreview"]).toLowerCase();
      if (preview === "true" || preview === "1" || preview === "y") {
        throw SourceError("auth_required", "黄豆该集仅提供试看");
      }
      throw SourceError("not_found", "黄豆该集暂无可用播放地址");
    }
    raw = raw.replace(/\\\//g, "/");
    var url = raw;
    if (url.indexOf("//") === 0) url = "https:" + url;
    else if (!/^https?:\/\//i.test(url)) url = joinURL(response.site + "/", url);
    if (!/^https?:\/\//i.test(url)) throw SourceError("parse_error", "黄豆播放地址无效");
    return {
      url: url,
      format: /\.m3u8(?:$|[?#])/i.test(url) ? "hls" : "mp4",
      headers: {
        "User-Agent": HD_UA,
        "Referer": response.site + "/"
      }
    };
  }
});
