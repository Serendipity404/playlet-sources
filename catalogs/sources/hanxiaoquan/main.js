var HXQ_BASE = "https://www.jennyhow.com";
var HXQ_UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
var HXQ_NAME = "韩小圈";
var HXQ_PAGE_SIZE = 24;

var HXQ_CATEGORIES = [
  { id: "1", name: "最新韩剧" },
  { id: "2", name: "韩国电影" },
  { id: "3", name: "韩国综艺" },
  { id: "4", name: "韩国动漫" }
];

function hxqTrim(value) {
  return String(value == null ? "" : value).replace(/^\s+|\s+$/g, "");
}

function hxqTruncate(value, limit) {
  var text = hxqTrim(value);
  if (text.length <= limit) return text;
  if (limit <= 3) return text.slice(0, limit);
  return text.slice(0, limit - 3) + "...";
}

function hxqClean(value) {
  return cleanText(value);
}

function hxqNumericId(value) {
  var text = hxqTrim(value);
  if (!/^\d{1,12}$/.test(text)) return false;
  return parseInt(text, 10) > 0;
}

function hxqFixUrl(raw) {
  var value = hxqTrim(raw);
  if (value === "") return "";
  if (value.indexOf("//") === 0) value = "https:" + value;
  else if (value.charAt(0) === "/") value = HXQ_BASE + value;
  if (!/^https?:\/\//i.test(value)) return "";
  if (/^https?:\/\/[^\/?#]*@/.test(value)) return "";
  return value;
}

function hxqPlayUrl(href) {
  var value = hxqTrim(href);
  if (value === "") return "";
  if (!/^https?:\/\//i.test(value)) value = HXQ_BASE + "/" + value.replace(/^\/+/, "");
  var match = /^https?:\/\/([^\/?#]+)([^?#]*)/i.exec(value);
  if (!match) return "";
  var host = match[1].toLowerCase();
  var path = match[2].toLowerCase();
  if (host !== "www.jennyhow.com" && host !== "jennyhow.com") return "";
  if (path.indexOf("/play/") < 0 || !/\.html$/.test(path)) return "";
  return value;
}

function hxqRequest(path, headers) {
  var url = /^https?:\/\//i.test(path) ? path : HXQ_BASE + path;
  var requestHeaders = {
    "User-Agent": HXQ_UA,
    "Accept-Language": "zh-CN,zh;q=0.9",
    "Referer": HXQ_BASE + "/"
  };
  if (headers) {
    for (var key in headers) {
      if (Object.prototype.hasOwnProperty.call(headers, key)) requestHeaders[key] = headers[key];
    }
  }
  var res = request({ url: url, headers: requestHeaders, timeoutMs: 20000 });
  if (!res || typeof res.status !== "number") {
    throw SourceError("network_error", "韩小圈请求失败");
  }
  if (res.status === 403 || res.status === 429) {
    throw SourceError("rate_limited", "韩小圈访问受限，请稍后再试");
  }
  if (res.status === 404) {
    throw SourceError("not_found", "韩小圈页面不存在");
  }
  if (res.status < 200 || res.status >= 400) {
    throw SourceError("network_error", "韩小圈请求失败（HTTP " + res.status + "）");
  }
  return String(res.body == null ? "" : res.body);
}

function hxqValidCategory(category) {
  if (category === "") return true;
  for (var i = 0; i < HXQ_CATEGORIES.length; i++) {
    if (HXQ_CATEGORIES[i].id === category) return true;
  }
  return false;
}

function hxqDrama(id, title, extra) {
  var drama = {
    dramaId: id,
    title: hxqTruncate(title, 512)
  };
  if (extra) {
    if (extra.cover) drama.cover = extra.cover;
    if (extra.description) drama.description = extra.description;
    if (extra.categoryName) drama.categoryName = extra.categoryName;
    if (extra.tags && extra.tags.length > 0) drama.tags = extra.tags;
    if (extra.badge) drama.badge = extra.badge;
    if (extra.episodes > 0) drama.episodes = extra.episodes;
  }
  return drama;
}

function hxqParseCards(body) {
  var anchorRe = /<a\b[^>]*href="\/hanxiaoquan\/(\d+)\.html"[^>]*>/gi;
  var items = [];
  var seen = {};
  var match;
  while ((match = anchorRe.exec(body)) !== null) {
    var id = match[1];
    if (!hxqNumericId(id) || seen[id]) continue;
    var tag = match[0];
    var title = hxqClean(attr(tag, "title"));
    var chunk = body.slice(anchorRe.lastIndex, anchorRe.lastIndex + 600);
    var coverMatch = /<img[^>]*data-src="([^"]+)"/i.exec(chunk);
    if (!coverMatch) coverMatch = /<img[^>]*data-original="([^"]+)"/i.exec(chunk);
    var remarkMatch = /class="module-item-text"[^>]*>([^<]*)</i.exec(chunk);
    var fallbackMatch = /class="module-item-title"[^>]*>([^<]*)</i.exec(chunk);
    if (title === "" && fallbackMatch) title = hxqClean(fallbackMatch[1]);
    if (title === "") continue;
    seen[id] = true;
    var cover = coverMatch ? hxqFixUrl(coverMatch[1]) : "";
    var remark = remarkMatch ? hxqClean(remarkMatch[1]) : "";
    items.push(hxqDrama(id, title, {
      cover: cover,
      badge: remark,
      categoryName: "影视"
    }));
    if (items.length >= 500) break;
  }
  return items;
}

function hxqPageCount(body, category, page, count) {
  var re = new RegExp("/hxq/" + category + "-(\\d+)\\.html", "gi");
  var maxPage = page;
  var match;
  while ((match = re.exec(body)) !== null) {
    var value = parseInt(match[1], 10);
    if (value > maxPage && value < 100000) maxPage = value;
  }
  if (maxPage > page) return maxPage;
  return count >= HXQ_PAGE_SIZE ? page + 1 : page;
}

function hxqFields(body) {
  var fields = {};
  var re = /<span class="video-info-itemtitle">([^<]*)<\/span>\s*<div class="video-info-item[^"]*">([\s\S]*?)<\/div>/gi;
  var match;
  while ((match = re.exec(body)) !== null) {
    var key = hxqClean(match[1]);
    if (key === "") continue;
    fields[key] = hxqClean(match[2]);
  }
  return fields;
}

function hxqPickPlaylist(body, sourceId) {
  var lineRe = /href="#playlist(\d+)"[^>]*>\s*<i[^>]*><\/i>\s*([^<]+)/gi;
  var lineNumbers = [];
  var lineMatch;
  while ((lineMatch = lineRe.exec(body)) !== null) {
    if (lineNumbers.indexOf(lineMatch[1]) < 0) lineNumbers.push(lineMatch[1]);
  }
  if (lineNumbers.length === 0) {
    throw SourceError("upstream_changed", "韩小圈未找到可用播放线路");
  }
  var best = [];
  for (var i = 0; i < lineNumbers.length; i++) {
    var marker = 'id="playlist' + lineNumbers[i] + '"';
    var start = body.indexOf(marker);
    if (start < 0) continue;
    var segment = body.slice(start + marker.length);
    var boundary = segment.search(/<div\s+(?:id="playlist|class="playlist)/i);
    if (boundary >= 0) segment = segment.slice(0, boundary);
    var sectionEnd = segment.indexOf("</section>");
    if (sectionEnd >= 0) segment = segment.slice(0, sectionEnd);
    var chapters = [];
    var seenUrls = {};
    var index = 0;
    var epRe = /<a title="([^"]*)" href="(\/play\/\d+-\d+-\d+\.html)"/gi;
    var epMatch;
    while ((epMatch = epRe.exec(segment)) !== null) {
      index++;
      var title = hxqClean(epMatch[1]);
      var url = hxqPlayUrl(epMatch[2]);
      if (url === "" || seenUrls[url]) continue;
      seenUrls[url] = true;
      var order = index;
      var numberMatch = /(\d+)/.exec(title);
      if (numberMatch && numberMatch[1].length <= 6) {
        var parsed = parseInt(numberMatch[1], 10);
        if (parsed > 0 && parsed <= 100000) order = parsed;
      }
      if (title === "") title = "第 " + order + " 集";
      chapters.push({
        id: url,
        title: hxqTruncate(title, 128),
        number: order,
        pageUrl: url,
        _index: index
      });
    }
    if (chapters.length > best.length) best = chapters;
  }
  if (best.length === 0) {
    throw SourceError("not_found", "韩小圈线路暂无可播放分集");
  }
  best.sort(function (left, right) {
    if (left.number !== right.number) return left.number - right.number;
    return left._index - right._index;
  });
  var result = [];
  for (var j = 0; j < best.length; j++) {
    result.push({
      id: best[j].id,
      title: best[j].title,
      number: best[j].number,
      pageUrl: best[j].pageUrl
    });
  }
  return result;
}

function hxqPlaybackRoutes(body, pageUrl) {
  var headers = { "Referer": HXQ_BASE + "/", "User-Agent": HXQ_UA };
  var routes = [];
  var byUrl = Object.create(null);
  function add(raw, mime) {
    var value = hxqTrim(raw).replace(/\\\//g, "/");
    if (value === "" || (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https?:\/\//i.test(value))) return;
    var url = joinURL(pageUrl, value);
    if (!/^https?:\/\/[^/?#\s]+/i.test(url) || /^https?:\/\/[^/?#]*@/i.test(url)) return;
    var format = "";
    if (/mpegurl/i.test(mime) || /\.m3u8(?:[?#]|$)/i.test(url)) format = "hls";
    else if (/^video\/mp4\b/i.test(mime) || /\.mp4(?:[?#]|$)/i.test(url)) format = "mp4";
    if (byUrl[url]) {
      if (format && !byUrl[url].format) byUrl[url].format = format;
      return;
    }
    var route = { url: url, headers: headers, format: format };
    byUrl[url] = route;
    routes.push(route);
  }
  var now = /var\s+now\s*=\s*["']([^"']+)["']/i.exec(body);
  if (now) add(now[1], "");
  var video = /<video\b[^>]*>[\s\S]*?<\/video>/i.exec(body);
  if (video) {
    var tags = video[0].match(/<(?:video|source)\b[^>]*>/gi) || [];
    for (var i = 0; i < tags.length; i++) add(attr(tags[i], "src"), attr(tags[i], "type"));
  }
  if (routes.length === 0) {
    var direct = /https?:\/\/[^"'\s<>\\]+\.(?:m3u8|mp4)(?:\?[^"'\s<>\\]*)?/i.exec(body);
    if (direct) add(direct[0], "");
  }
  return routes;
}

defineSource({
  categories: function () {
    var out = [];
    for (var i = 0; i < HXQ_CATEGORIES.length; i++) {
      out.push({ id: HXQ_CATEGORIES[i].id, name: HXQ_CATEGORIES[i].name });
    }
    return out;
  },

  list: function (params) {
    var p = params || {};
    var page = toInt(p.page, 1);
    if (page < 1 || page > 100000) {
      throw SourceError("parse_error", "韩小圈目录页码无效");
    }
    var category = hxqTrim(p.category);
    if (!hxqValidCategory(category)) {
      throw SourceError("parse_error", "韩小圈内容分类无效");
    }
    if (category === "") category = HXQ_CATEGORIES[0].id;
    var path = page > 1
      ? "/hxq/" + category + "-" + page + ".html"
      : "/hxq/" + category + ".html";
    var body = hxqRequest(path);
    var items = hxqParseCards(body);
    if (items.length === 0) {
      return { items: [], page: page, totalPages: page, hasMore: false };
    }
    var totalPages = hxqPageCount(body, category, page, items.length);
    return {
      items: items,
      page: page,
      totalPages: totalPages,
      hasMore: page < totalPages
    };
  },

  search: function (params) {
    var p = params || {};
    var query = hxqTrim(p.query);
    if (query === "" || query.length > 256) {
      throw SourceError("parse_error", "韩小圈搜索关键词无效");
    }
    var page = toInt(p.page, 1);
    if (page < 1 || page > 100000) {
      throw SourceError("parse_error", "韩小圈目录页码无效");
    }
    if (page > 1) {
      return { items: [], page: page, totalPages: 1, hasMore: false };
    }
    var url = HXQ_BASE + "/search.php?searchword=" + encodeURIComponent(query).replace(/%20/g, "+");
    var body = hxqRequest(url);
    var check = /document\.cookie="(idc_search_browser=[0-9a-f]+)/i.exec(body);
    if (check) {
      var pass = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      body = hxqRequest(url + "&_idc_pass=" + pass, {
        "Referer": url,
        "Cookie": check[1]
      });
    }
    var items = hxqParseCards(body);
    return {
      items: items,
      page: 1,
      totalPages: items.length > 0 ? 1 : 0,
      hasMore: false
    };
  },

  detail: function (params) {
    var p = params || {};
    var id = hxqTrim(p.id);
    if (!hxqNumericId(id)) {
      throw SourceError("parse_error", "韩小圈视频 ID 无效");
    }
    var body = hxqRequest("/hanxiaoquan/" + id + ".html");
    var titleMatch = /<h1 class="page-title"[^>]*>([\s\S]*?)<\/h1>/i.exec(body);
    var name = titleMatch ? hxqClean(titleMatch[1]) : "";
    if (name === "") {
      var tagMatch = /<title>([\s\S]*?)<\/title>/i.exec(body);
      var rawTitle = tagMatch ? hxqClean(tagMatch[1]) : "";
      if (rawTitle.indexOf("提示信息") >= 0 || rawTitle.indexOf("影片不存在") >= 0) {
        throw SourceError("not_found", "韩小圈影片不存在");
      }
      name = hxqTrim(rawTitle.replace(/《([\s\S]*?)》[\s\S]*/, "$1"));
    }
    if (name === "") {
      throw SourceError("parse_error", "韩小圈详情缺少视频名称");
    }
    var cover = "";
    var ogMatch = /property="og:image"\s+content="([^"]+)"/i.exec(body);
    if (!ogMatch) ogMatch = /content="([^"]+)"\s+property="og:image"/i.exec(body);
    if (ogMatch) cover = hxqFixUrl(ogMatch[1]);
    if (cover === "") {
      var videoCover = /<div class="video-cover">[\s\S]*?<img[^>]*data-src="([^"]+)"/i.exec(body);
      cover = videoCover ? hxqFixUrl(videoCover[1]) : "";
    }
    var fields = hxqFields(body);
    var description = hxqTruncate(hxqTrim(String(fields["剧情"] || fields["简介"] || "").replace(/@ad@/gi, "")), 12000);
    var tags = [];
    function addTag(value) {
      value = hxqTrim(value);
      if (value === "" || value.length > 48 || tags.length >= 16) return;
      if (tags.indexOf(value) < 0) tags.push(value);
    }
    var year = hxqTrim(fields["上映"]);
    var director = hxqTrim(fields["导演"]);
    var cast = hxqTrim(fields["主演"]);
    if (year !== "") addTag(year + "年");
    if (director !== "") addTag("导演 " + hxqTruncate(director, 32));
    if (cast !== "") addTag("主演 " + hxqTruncate(cast, 48));
    var chapters = hxqPickPlaylist(body, id);
    var drama = hxqDrama(id, name, {
      cover: cover,
      description: description,
      categoryName: "影视",
      tags: tags,
      episodes: chapters.length
    });
    return { drama: drama, chapters: chapters };
  },

  resolve: function (params) {
    var p = params || {};
    var drama = p.drama || {};
    var chapter = p.chapter || {};
    var id = hxqTrim(drama.dramaId);
    if (!hxqNumericId(id)) {
      throw SourceError("parse_error", "韩小圈播放分集信息无效，请刷新详情");
    }
    var pageUrl = hxqTrim(chapter.pageUrl);
    if (pageUrl === "" && /^https?:\/\//i.test(hxqTrim(chapter.id))) pageUrl = hxqTrim(chapter.id);
    pageUrl = hxqPlayUrl(pageUrl);
    if (pageUrl === "") {
      throw SourceError("parse_error", "韩小圈播放页地址无效");
    }
    var body = hxqRequest(pageUrl);
    var routes = hxqPlaybackRoutes(body, pageUrl);
    if (routes.length === 0) {
      throw SourceError("not_found", "韩小圈该集暂无可用播放地址");
    }
    if (routes.length === 1) return routes[0];
    return { url: routes[0].url, format: routes[0].format, headers: routes[0].headers, routes: routes };
  }
});
