var IK_ORIGIN = "https://www.ikanbot.com";
var IK_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36";
var IK_PER_PAGE = 36;
var IK_MAX_LINES = 40;
var IK_CACHE_SECONDS = 600;
var IK_CATEGORIES = [
  { id: "movie-热门", name: "热门电影" },
  { id: "tv-热门", name: "热门剧集" },
  { id: "tv-国产剧", name: "国产剧" },
  { id: "tv-日剧", name: "日剧" },
  { id: "tv-韩剧", name: "韩剧" },
  { id: "tv-美剧", name: "美剧" },
  { id: "tv-英剧", name: "英剧" },
  { id: "tv-港剧", name: "港剧" },
  { id: "tv-日本动画", name: "日本动画" },
  { id: "tv-综艺", name: "综艺" },
  { id: "tv-纪录片", name: "纪录片" }
];

function ikClip(value, limit) {
  var text = trimText(String(value == null ? "" : value));
  return text.length <= limit ? text : text.slice(0, limit);
}

function ikText(value) {
  return trimText(stripTags(String(value == null ? "" : value)));
}

function ikNumeric(value) {
  return /^[1-9]\d{0,11}$/.test(trimText(String(value == null ? "" : value)));
}

function ikLocalId(value) {
  var text = trimText(String(value == null ? "" : value));
  var at = text.indexOf(":");
  if (at >= 0) text = text.slice(at + 1);
  return trimText(text);
}

function ikCategoryName(id) {
  for (var i = 0; i < IK_CATEGORIES.length; i++) {
    if (IK_CATEGORIES[i].id === id) return IK_CATEGORIES[i].name;
  }
  return "";
}

function ikHasClass(tag, name) {
  var value = attr(tag, "class");
  if (!value) return false;
  var parts = value.split(/\s+/);
  for (var i = 0; i < parts.length; i++) {
    if (parts[i] === name) return true;
  }
  return false;
}

function ikBlocked(html) {
  var text = String(html || "").toLowerCase();
  return text.indexOf("just a moment") >= 0 ||
    text.indexOf("cf-chl") >= 0 ||
    text.indexOf("__cf_chl") >= 0 ||
    text.indexOf("attention required") >= 0 ||
    text.indexOf("security verification") >= 0 ||
    text.indexOf("安全验证") >= 0 ||
    text.indexOf("验证码") >= 0;
}

function ikRequest(url, extraHeaders, missingMessage) {
  var headers = {
    "User-Agent": IK_UA,
    "Referer": IK_ORIGIN + "/",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
  };
  var key;
  if (extraHeaders) {
    for (key in extraHeaders) {
      if (Object.prototype.hasOwnProperty.call(extraHeaders, key)) headers[key] = extraHeaders[key];
    }
  }
  var body;
  try {
    body = getText(url, headers, { timeoutMs: 20000 });
  } catch (err) {
    var code = err && err.code ? err.code : "network_error";
    var message = String(err && err.message ? err.message : err || "");
    var statusMatch = /HTTP\s+(\d+)/i.exec(message);
    var status = statusMatch ? parseInt(statusMatch[1], 10) : 0;
    if (code === "network_error") {
      throw SourceError("network_error", "网络请求失败，请检查网络后重试");
    }
    if (code === "rate_limited") {
      if (status === 403) throw SourceError("blocked", "站点拒绝访问，请稍后重试");
      throw SourceError("rate_limited", "访问过于频繁，请稍后重试");
    }
    if (status === 404) {
      if (missingMessage) throw SourceError("not_found", missingMessage);
      throw SourceError("upstream_changed", "站点页面不存在或已调整");
    }
    if (status === 403 || status === 412 || status === 503) {
      throw SourceError("blocked", "站点安全校验未通过，请稍后重试");
    }
    if (code === "parse_error") {
      throw SourceError("parse_error", "站点返回内容无法解析");
    }
    throw SourceError("upstream_changed", "站点响应异常，请稍后重试");
  }
  if (ikBlocked(body)) throw SourceError("blocked", "站点安全校验未通过，请稍后重试");
  return body;
}

function ikAssetUrl(raw) {
  var value = trimText(decodeEntities(String(raw == null ? "" : raw)));
  if (!value || value.indexOf("data:") === 0) return "";
  var url = joinURL(IK_ORIGIN, value);
  if (!/^https?:\/\//i.test(url)) return "";
  return url.replace(/img9\.doubanio\.com/i, "img3.doubanio.com");
}

function ikMediaUrl(raw) {
  var value = trimText(decodeEntities(String(raw == null ? "" : raw))).replace(/\\\//g, "/");
  if (value.indexOf("//") === 0) value = "https:" + value;
  if (!/^https?:\/\//i.test(value)) return "";
  var matched = /^(https?):\/\/([^\/?#]+)/i.exec(value);
  if (!matched || matched[2].indexOf("@") >= 0) return "";
  if (!/\.(m3u8|mp4|ts)(\?|#|$)/i.test(value) && value.toLowerCase().indexOf(".m3u8") < 0) return "";
  return value;
}

function ikFormat(url) {
  var lower = String(url || "").toLowerCase();
  if (lower.indexOf(".m3u8") >= 0) return "hls";
  if (/\.mp4(\?|#|$)/i.test(lower)) return "mp4";
  return "";
}

function ikLineQuality(flag) {
  var matched = /(2160|1440|1080|720|540|480|360)/.exec(String(flag || "").toLowerCase());
  if (!matched) return 0;
  var value = parseInt(matched[1], 10);
  return value >= 360 && value <= 2160 ? value : 0;
}

function ikParseList(html, category) {
  var items = [];
  var seen = {};
  var anchors = matchAll(html, /<a\b([^>]*)>([\s\S]*?)<\/a>/gi);
  for (var i = 0; i < anchors.length; i++) {
    var open = "<a " + anchors[i][1] + ">";
    if (!ikHasClass(open, "item")) continue;
    var href = attr(open, "href");
    var idMatch = /\/play\/(\d+)(?:[/?#]|$)/.exec(href);
    if (!idMatch) continue;
    var id = idMatch[1];
    if (!ikNumeric(id) || seen[id]) continue;
    var inner = anchors[i][2];
    var imageTag = firstMatch(inner, /<img\b[^>]*>/i);
    var title = imageTag ? ikText(attr(imageTag, "alt")) : "";
    if (!title) {
      var paragraph = firstMatch(inner, /<p\b[^>]*>([\s\S]*?)<\/p>/i);
      title = ikText(paragraph);
    }
    if (!title) title = ikText(inner);
    if (!title) continue;
    var coverRaw = "";
    if (imageTag) {
      coverRaw = attr(imageTag, "data-src") || attr(imageTag, "data-original") || attr(imageTag, "src");
      if (coverRaw.indexOf("data:") === 0) coverRaw = "";
    }
    seen[id] = true;
    items.push({
      dramaId: id,
      title: ikClip(title, 512),
      cover: ikAssetUrl(coverRaw),
      category: category,
      categoryName: ikCategoryName(category)
    });
    if (items.length >= 500) break;
  }
  return items;
}

function ikMaxPage(html, current, count) {
  var maxPage = current;
  var links = matchAll(html, /-p-(\d+)\.html/gi);
  for (var i = 0; i < links.length; i++) {
    var value = parseInt(links[i][1], 10);
    if (value > maxPage && value > 0 && value < 100000) maxPage = value;
  }
  if (maxPage > current) return maxPage;
  return count >= IK_PER_PAGE ? current + 1 : current;
}

function ikList(params) {
  params = params || {};
  var current = toInt(params.page, 1);
  if (current < 1 || current > 100000) throw SourceError("not_found", "页码无效");
  var category = params.category == null ? "" : trimText(String(params.category));
  if (!category) category = IK_CATEGORIES[0].id;
  if (!ikCategoryName(category)) throw SourceError("not_found", "分类不存在");
  var encoded = encodeURIComponent(category);
  var url = IK_ORIGIN + "/hot/index-" + encoded + (current > 1 ? "-p-" + current : "") + ".html";
  var html = ikRequest(url, null, "该分类页面不存在");
  var items = ikParseList(html, category);
  if (!items.length) return { items: [], page: current, totalPages: 0, hasMore: false };
  var totalPages = ikMaxPage(html, current, items.length);
  return { items: items, page: current, totalPages: totalPages, hasMore: current < totalPages };
}

function ikTextByClass(html, tagName, className) {
  var pattern = new RegExp("<" + tagName + "\\b([^>]*)>([\\s\\S]*?)<\\/" + tagName + ">", "gi");
  var entries = matchAll(html, pattern);
  for (var i = 0; i < entries.length; i++) {
    var open = "<" + tagName + " " + entries[i][1] + ">";
    if (ikHasClass(open, className)) {
      var value = ikText(entries[i][2]);
      if (value) return value;
    }
  }
  return "";
}

function ikSearchItem(id, title, chunk) {
  var imageTag = firstMatch(chunk, /<img\b[^>]*>/i);
  var coverRaw = "";
  if (imageTag) {
    coverRaw = attr(imageTag, "data-src") || attr(imageTag, "data-original") || attr(imageTag, "src");
    if (coverRaw.indexOf("data:") === 0) coverRaw = "";
  }
  var label = ikTextByClass(chunk, "span", "label");
  var note = ikTextByClass(chunk, "p", "small");
  if (!note) note = ikTextByClass(chunk, "div", "small");
  var item = {
    dramaId: id,
    title: ikClip(title, 512),
    cover: ikAssetUrl(coverRaw)
  };
  if (label) item.badge = ikClip(label, 64);
  if (note) item.description = ikClip(note, 512);
  return item;
}

function ikParseSearch(html) {
  var items = [];
  var seen = {};
  var starts = [];
  var divs = matchAll(html, /<div\b([^>]*)>/gi);
  for (var d = 0; d < divs.length; d++) {
    var divTag = "<div " + divs[d][1] + ">";
    if (ikHasClass(divTag, "media")) starts.push(divs[d].index + divs[d][0].length);
  }
  if (!starts.length) {
    var anchors = matchAll(html, /<a\b([^>]*)>([\s\S]*?)<\/a>/gi);
    for (var a = 0; a < anchors.length; a++) {
      var open = "<a " + anchors[a][1] + ">";
      if (!ikHasClass(open, "title-text")) continue;
      var href = attr(open, "href");
      var idMatch = /\/play\/(\d+)(?:[/?#]|$)/.exec(href);
      if (!idMatch) continue;
      var id = idMatch[1];
      if (!ikNumeric(id) || seen[id]) continue;
      var title = ikText(anchors[a][2]) || ikText(attr(open, "title"));
      if (!title) continue;
      seen[id] = true;
      var endAt = anchors[a].index + 1400;
      if (endAt > html.length) endAt = html.length;
      items.push(ikSearchItem(id, title, html.slice(anchors[a].index, endAt)));
      if (items.length >= 100) break;
    }
    return items;
  }
  for (var s = 0; s < starts.length; s++) {
    var start = starts[s];
    var end = s + 1 < starts.length ? starts[s + 1] : html.length;
    var block = html.slice(start, end);
    var links = matchAll(block, /<a\b([^>]*)>([\s\S]*?)<\/a>/gi);
    var found = null;
    for (var l = 0; l < links.length; l++) {
      var linkOpen = "<a " + links[l][1] + ">";
      if (!ikHasClass(linkOpen, "title-text")) continue;
      var linkHref = attr(linkOpen, "href");
      var linkId = /\/play\/(\d+)(?:[/?#]|$)/.exec(linkHref);
      if (!linkId) continue;
      var linkTitle = ikText(links[l][2]) || ikText(attr(linkOpen, "title"));
      if (!linkTitle) continue;
      found = { id: linkId[1], title: linkTitle };
      break;
    }
    if (!found || !ikNumeric(found.id) || seen[found.id]) continue;
    seen[found.id] = true;
    items.push(ikSearchItem(found.id, found.title, block));
    if (items.length >= 100) break;
  }
  return items;
}

function ikSearch(params) {
  params = params || {};
  var query = trimText(params.query == null ? "" : String(params.query));
  var current = toInt(params.page, 1);
  if (current < 1) current = 1;
  if (!query || query.length > 256) {
    return { items: [], page: current, totalPages: 0, hasMore: false };
  }
  if (current > 1) return { items: [], page: current, totalPages: 0, hasMore: false };
  var url = IK_ORIGIN + "/search?q=" + encodeURIComponent(query);
  var html = ikRequest(url, null, "搜索页面不存在");
  var items = ikParseSearch(html);
  var totalPages = items.length ? 1 : 0;
  return { items: items, page: 1, totalPages: totalPages, hasMore: false };
}

function ikReadPlayPage(sourceId) {
  var url = IK_ORIGIN + "/play/" + sourceId;
  var html = ikRequest(url, {
    "Referer": "https://www.google.com/",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
  }, "影片不存在或已下架");

  var title = "";
  var firstHeading = "";
  var headings = matchAll(html, /<h1\b([^>]*)>([\s\S]*?)<\/h1>/gi);
  for (var h = 0; h < headings.length; h++) {
    var headingOpen = "<h1 " + headings[h][1] + ">";
    var headingText = ikText(headings[h][2]);
    if (!firstHeading) firstHeading = headingText;
    if (attr(headingOpen, "id") === "video_title" && headingText) {
      title = headingText;
      break;
    }
  }
  if (!title) title = firstHeading;
  if (!title) {
    if (/影片不存在|页面不存在|404/i.test(html)) throw SourceError("not_found", "影片不存在或已下架");
    throw SourceError("upstream_changed", "详情页缺少影片标题");
  }

  var coverRaw = "";
  var fallbackCover = "";
  var images = matchAll(html, /<img\b[^>]*>/gi);
  for (var m = 0; m < images.length; m++) {
    var imageTag = images[m][0];
    var src = attr(imageTag, "data-src") || attr(imageTag, "data-original") || attr(imageTag, "src");
    if (!src || src.indexOf("data:") === 0) continue;
    if (!fallbackCover) fallbackCover = src;
    if (ikHasClass(imageTag, "cover")) {
      coverRaw = src;
      break;
    }
  }
  if (!coverRaw) coverRaw = fallbackCover;

  var metaTexts = [];
  var metas = matchAll(html, /<h3\b([^>]*)>([\s\S]*?)<\/h3>/gi);
  for (var k = 0; k < metas.length; k++) {
    var metaOpen = "<h3 " + metas[k][1] + ">";
    if (!ikHasClass(metaOpen, "meta")) continue;
    var metaValue = ikText(metas[k][2]);
    if (metaValue) metaTexts.push(metaValue);
  }

  var values = {};
  var inputs = matchAll(html, /<input\b[^>]*>/gi);
  for (var n = 0; n < inputs.length; n++) {
    var inputTag = inputs[n][0];
    var inputId = attr(inputTag, "id");
    if (!inputId) continue;
    values[inputId] = attr(inputTag, "value");
  }
  var currentId = trimText(String(values.current_id || "")) || sourceId;
  var token = trimText(String(values.e_token || ""));
  var mType = trimText(String(values.mtype || "")) || "1";
  if (!token) throw SourceError("upstream_changed", "详情页缺少播放凭证，请稍后重试");

  return {
    title: title,
    cover: ikAssetUrl(coverRaw),
    metaTexts: metaTexts,
    description: metaTexts.join(" · "),
    currentId: currentId,
    token: token,
    mType: mType
  };
}

function ikComputeToken(currentId, pageToken) {
  var videoKey = String(currentId == null ? "" : currentId);
  var secret = String(pageToken == null ? "" : pageToken);
  if (videoKey.length < 4 || secret.length < 16) return "";
  var suffix = videoKey.slice(videoKey.length - 4);
  var cursor = 0;
  var output = "";
  for (var i = 0; i < suffix.length; i++) {
    var digit = parseInt(suffix.charAt(i), 10);
    if (isNaN(digit)) return "";
    var jump = digit % 3 + 1;
    if (cursor + jump + 8 > secret.length) return "";
    output += secret.slice(cursor + jump, cursor + jump + 8);
    cursor += jump + 8;
  }
  return output;
}

function ikSplitPairs(raw) {
  var pieces = String(raw == null ? "" : raw).split("#");
  var pairs = [];
  for (var i = 0; i < pieces.length; i++) {
    var piece = trimText(pieces[i]);
    if (!piece) continue;
    var sep = piece.indexOf("$");
    if (sep < 0) continue;
    var name = trimText(piece.slice(0, sep));
    var link = piece.slice(sep + 1);
    var extra = link.indexOf("$");
    if (extra >= 0) link = link.slice(0, extra);
    link = trimText(link);
    if (!link) continue;
    pairs.push({ name: name, link: link });
  }
  return pairs;
}

function ikParseLines(payload) {
  var data = payload && payload.data ? payload.data : {};
  var rows = data.list && data.list.length ? data.list : [];
  var lines = [];
  var signatures = {};
  for (var i = 0; i < rows.length; i++) {
    var entries = rows[i].resData;
    if (typeof entries === "string") {
      try {
        entries = JSON.parse(entries);
      } catch (err) {
        continue;
      }
    }
    if (!entries || !entries.length) continue;
    for (var j = 0; j < entries.length; j++) {
      var entry = entries[j];
      var flag = trimText(String(entry.flag == null ? "" : entry.flag));
      var pairs = ikSplitPairs(entry.url);
      var episodes = [];
      var orders = {};
      var signature = "";
      for (var p = 0; p < pairs.length; p++) {
        var address = ikMediaUrl(pairs[p].link);
        if (!address) continue;
        var label = ikText(pairs[p].name);
        var order = p + 1;
        var numberMatch = /(\d+)/.exec(label);
        if (numberMatch) {
          var parsed = parseInt(numberMatch[1], 10);
          if (parsed > 0 && parsed <= 100000) order = parsed;
        }
        if (orders[order]) continue;
        orders[order] = true;
        episodes.push({ name: label, url: address, order: order });
        signature += address + "\n";
      }
      if (!episodes.length || signatures[signature]) continue;
      signatures[signature] = true;
      lines.push({ flag: flag, episodes: episodes });
    }
  }
  lines.sort(function (left, right) {
    return right.episodes.length - left.episodes.length;
  });
  if (lines.length > IK_MAX_LINES) lines = lines.slice(0, IK_MAX_LINES);
  return lines;
}

function ikFetchLines(sourceId, meta) {
  var currentId = meta && meta.currentId ? meta.currentId : sourceId;
  var token = meta && meta.token ? meta.token : "";
  var mType = meta && meta.mType ? meta.mType : "1";
  if (!token) {
    var fresh = ikReadPlayPage(sourceId);
    currentId = fresh.currentId;
    token = fresh.token;
    mType = fresh.mType;
  }
  var signed = ikComputeToken(currentId, token);
  if (!signed) throw SourceError("upstream_changed", "播放凭证无效，请刷新详情重试");
  var apiUrl = IK_ORIGIN + "/api/getResN?videoId=" + encodeURIComponent(currentId) +
    "&mtype=" + encodeURIComponent(mType) + "&token=" + encodeURIComponent(signed);
  var raw = ikRequest(apiUrl, {
    "Referer": IK_ORIGIN + "/play/" + sourceId,
    "Accept": "application/json, text/plain, */*"
  }, null);
  var payload;
  try {
    payload = JSON.parse(raw);
  } catch (err) {
    throw SourceError("parse_error", "线路接口返回无法解析");
  }
  if (!payload || toInt(payload.state, 0) !== 1) {
    var message = payload && payload.message ? trimText(String(payload.message)) : "";
    if (/401|unauthor|token/i.test(message)) {
      throw SourceError("upstream_changed", "播放凭证失效，请刷新详情重试");
    }
    if (/429|rate|频繁|limit/i.test(message)) {
      throw SourceError("rate_limited", "线路接口请求过于频繁，请稍后重试");
    }
    throw SourceError("upstream_changed", "线路接口返回异常：" + (message || "未知错误"));
  }
  var lines = ikParseLines(payload);
  if (!lines.length) throw SourceError("parse_error", "暂未找到可播放线路");
  return lines;
}

function ikLoadLines(sourceId, meta) {
  var key = "ikanbot:lines:" + sourceId;
  var cached = cache.get(key);
  if (cached) {
    try {
      var saved = typeof cached === "string" ? JSON.parse(cached) : cached;
      if (saved && saved.length) return saved;
    } catch (err) {
      cache.delete(key);
    }
  }
  var lines = ikFetchLines(sourceId, meta);
  cache.set(key, JSON.stringify(lines), IK_CACHE_SECONDS);
  return lines;
}

function ikPickEpisode(line, order) {
  for (var i = 0; i < line.episodes.length; i++) {
    if (line.episodes[i].order === order) return line.episodes[i];
  }
  if (line.episodes.length === 1 && order === 1) return line.episodes[0];
  return null;
}

function ikBuildTags(metaTexts) {
  var tags = [];
  function addTag(value, limit) {
    var text = ikClip(value, limit);
    if (!text || tags.length >= 16) return;
    for (var i = 0; i < tags.length; i++) {
      if (tags[i] === text) return;
    }
    tags.push(text);
  }
  for (var m = 0; m < metaTexts.length; m++) {
    var text = trimText(metaTexts[m]);
    if (!text) continue;
    if (m === 0) continue;
    if (text.indexOf("/") >= 0) {
      var parts = text.split("/");
      for (var p = 0; p < parts.length; p++) addTag(parts[p], 48);
    } else {
      addTag(text, 48);
    }
  }
  return tags;
}

function ikDetail(params) {
  params = params || {};
  var sourceId = ikLocalId(params.id != null ? params.id : params.dramaId);
  if (!ikNumeric(sourceId)) throw SourceError("not_found", "影片 ID 无效");
  var page = ikReadPlayPage(sourceId);
  var lines = ikLoadLines(sourceId, page);
  var primary = lines[0];
  var chapters = [];
  var orders = {};
  for (var i = 0; i < primary.episodes.length; i++) {
    var episode = primary.episodes[i];
    var order = episode.order > 0 ? episode.order : i + 1;
    if (orders[order]) continue;
    orders[order] = true;
    var chapterTitle = episode.name || ("第 " + order + " 集");
    chapters.push({
      id: "ep-" + order,
      title: ikClip(chapterTitle, 128),
      number: order,
      pageUrl: IK_ORIGIN + "/play/" + sourceId
    });
  }
  chapters.sort(function (left, right) { return left.number - right.number; });
  if (!chapters.length) throw SourceError("parse_error", "暂无可播放分集");
  var drama = {
    dramaId: sourceId,
    title: ikClip(page.title, 512),
    cover: page.cover,
    description: ikClip(page.description, 12000),
    tags: ikBuildTags(page.metaTexts),
    episodes: chapters.length
  };
  return { drama: drama, chapters: chapters };
}

function ikResolve(params) {
  params = params || {};
  var drama = params.drama || {};
  var rawId = drama.dramaId != null ? drama.dramaId : (drama.id != null ? drama.id : params.dramaId);
  var sourceId = ikLocalId(rawId);
  if (!ikNumeric(sourceId)) throw SourceError("not_found", "播放信息无效，请刷新详情");
  var chapter = params.chapter || {};
  var order = toInt(chapter.number, 0);
  if (!order) {
    var chapterId = String(chapter.id == null ? "" : chapter.id);
    var exactMatch = /^ep-(\d+)$/.exec(chapterId);
    if (exactMatch) {
      order = parseInt(exactMatch[1], 10);
    } else {
      var tailMatch = /(\d+)$/.exec(chapterId);
      if (tailMatch) order = parseInt(tailMatch[1], 10);
    }
  }
  if (!(order > 0) || order > 100000) {
    throw SourceError("not_found", "播放分集信息无效，请刷新详情");
  }
  var lines = ikLoadLines(sourceId, null);
  var routes = [];
  var routeIndex = {};
  for (var i = 0; i < lines.length; i++) {
    var episode = ikPickEpisode(lines[i], order);
    if (!episode) continue;
    var quality = ikLineQuality(lines[i].flag);
    if (Object.prototype.hasOwnProperty.call(routeIndex, episode.url)) {
      var existing = routes[routeIndex[episode.url]];
      if (quality > 0 && quality > toInt(existing.quality, 0)) existing.quality = quality;
      continue;
    }
    var route = {
      url: episode.url,
      headers: {
        "Referer": IK_ORIGIN + "/",
        "User-Agent": IK_UA
      }
    };
    var format = ikFormat(episode.url);
    if (format) route.format = format;
    if (quality > 0) route.quality = quality;
    routeIndex[episode.url] = routes.length;
    routes.push(route);
  }
  if (!routes.length) throw SourceError("not_found", "该集暂无可播放线路，请刷新详情");

  var wanted = toInt(params.quality, 0);
  var chosen = routes[0];
  var matchedQuality = false;
  if (wanted > 0) {
    for (var r = 0; r < routes.length; r++) {
      if (toInt(routes[r].quality, 0) === wanted) {
        chosen = routes[r];
        matchedQuality = true;
        break;
      }
    }
  }
  var qualities = [];
  for (var q = 0; q < routes.length; q++) {
    var value = toInt(routes[q].quality, 0);
    if (value > 0 && qualities.indexOf(value) < 0) qualities.push(value);
  }
  qualities.sort(function (left, right) { return right - left; });

  var result = {
    url: chosen.url,
    headers: chosen.headers,
    routes: routes,
    qualities: qualities
  };
  if (chosen.format) result.format = chosen.format;
  var chosenQuality = toInt(chosen.quality, 0);
  if (chosenQuality > 0) result.quality = chosenQuality;
  if (wanted > 0 && !matchedQuality) result.warning = "未找到所选清晰度，已切换其他线路";
  return result;
}

defineSource({
  categories: function () { return IK_CATEGORIES; },
  list: ikList,
  search: ikSearch,
  detail: ikDetail,
  resolve: ikResolve
});
