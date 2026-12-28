var GUIPIAN_BASE = "https://guipianwu.com";
var GUIPIAN_UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
var GUIPIAN_NAME = "鬼片";
var GUIPIAN_PAGE_SIZE = 24;

var GUIPIAN_CATEGORIES = [
  { id: "3", name: "恐怖片" },
  { id: "6", name: "大陆鬼片" },
  { id: "7", name: "日韩鬼片" },
  { id: "8", name: "林正英鬼片" },
  { id: "9", name: "港台鬼片" },
  { id: "10", name: "泰国鬼片" },
  { id: "11", name: "欧美鬼片" },
  { id: "31", name: "剧情片" },
  { id: "12", name: "国产剧" },
  { id: "13", name: "美剧" },
  { id: "14", name: "韩剧" },
  { id: "15", name: "日剧" },
  { id: "16", name: "泰剧" },
  { id: "17", name: "港台剧" },
  { id: "18", name: "其他剧" },
  { id: "23", name: "日韩动漫" },
  { id: "24", name: "国产动漫" },
  { id: "25", name: "欧美动漫" },
  { id: "26", name: "港台动漫" }
];

function gpTrim(value) {
  return String(value == null ? "" : value).replace(/^\s+|\s+$/g, "");
}

function gpTruncate(value, limit) {
  var text = gpTrim(value);
  if (text.length <= limit) return text;
  if (limit <= 3) return text.slice(0, limit);
  return text.slice(0, limit - 3) + "...";
}

function gpClean(value) {
  return cleanText(value);
}

function gpNumericId(value) {
  var text = gpTrim(value);
  if (!/^\d{1,12}$/.test(text)) return false;
  return parseInt(text, 10) > 0;
}

function gpFixUrl(raw) {
  var value = gpTrim(raw);
  if (value === "") return "";
  if (value.indexOf("//") === 0) value = "https:" + value;
  else if (value.charAt(0) === "/") value = GUIPIAN_BASE + value;
  if (!/^https?:\/\//i.test(value)) return "";
  if (/^https?:\/\/[^\/?#]*@/.test(value)) return "";
  return value;
}

function gpPlayUrl(href) {
  var value = gpTrim(href);
  if (value === "") return "";
  if (!/^https?:\/\//i.test(value)) value = GUIPIAN_BASE + "/" + value.replace(/^\/+/, "");
  var match = /^https?:\/\/([^\/?#]+)([^?#]*)/i.exec(value);
  if (!match) return "";
  var host = match[1].toLowerCase();
  var path = match[2].toLowerCase();
  if (host !== "guipianwu.com" && host !== "www.guipianwu.com") return "";
  if (path.indexOf("/play/") < 0 || !/\.html$/.test(path)) return "";
  return value;
}

function gpRequest(path) {
  var url = /^https?:\/\//i.test(path) ? path : GUIPIAN_BASE + path;
  var res = request({
    url: url,
    headers: {
      "User-Agent": GUIPIAN_UA,
      "Accept-Language": "zh-CN,zh;q=0.9",
      "Referer": GUIPIAN_BASE + "/"
    },
    timeoutMs: 20000
  });
  if (!res || typeof res.status !== "number") {
    throw SourceError("network_error", "鬼片请求失败");
  }
  if (res.status === 403 || res.status === 429) {
    throw SourceError("rate_limited", "鬼片访问受限，请稍后再试");
  }
  if (res.status === 404) {
    throw SourceError("not_found", "鬼片页面不存在");
  }
  if (res.status < 200 || res.status >= 400) {
    throw SourceError("network_error", "鬼片请求失败（HTTP " + res.status + "）");
  }
  return String(res.body == null ? "" : res.body);
}

function gpValidCategory(category) {
  if (category === "") return true;
  for (var i = 0; i < GUIPIAN_CATEGORIES.length; i++) {
    if (GUIPIAN_CATEGORIES[i].id === category) return true;
  }
  return false;
}

function gpDrama(id, title, extra) {
  var drama = {
    dramaId: id,
    title: gpTruncate(title, 512)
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

function gpParseCards(body) {
  var main = /<ul class="row video-list video-film-list[^"]*">([\s\S]*?)<\/ul>/i.exec(body);
  var segment = main ? main[1] : body;
  var re = /<a class="video-link" href="\/nv\/(\d+)\.html"[^>]*title="([^"]*)"([\s\S]*?)<\/a>/gi;
  var items = [];
  var seen = {};
  var match;
  while ((match = re.exec(segment)) !== null) {
    var id = match[1];
    if (!gpNumericId(id) || seen[id]) continue;
    var title = gpClean(match[2]);
    if (title === "") continue;
    seen[id] = true;
    var coverMatch = /data-(?:original|background)="([^"]+)"/i.exec(match[3]);
    var cover = coverMatch ? gpFixUrl(coverMatch[1]) : "";
    var remarkMatch = /<div class="video-duration">([\s\S]*?)<\/div>/i.exec(match[3]);
    var remark = remarkMatch ? gpClean(remarkMatch[1]) : "";
    items.push(gpDrama(id, title, {
      cover: cover,
      badge: remark,
      categoryName: "影视"
    }));
    if (items.length >= 500) break;
  }
  return items;
}

function gpPageCount(body, category, page, count) {
  var re = new RegExp("/list/" + category + "_(\\d+)\\.html", "gi");
  var maxPage = page;
  var match;
  while ((match = re.exec(body)) !== null) {
    var value = parseInt(match[1], 10);
    if (value > maxPage && value < 100000) maxPage = value;
  }
  if (maxPage > page) return maxPage;
  return count >= GUIPIAN_PAGE_SIZE ? page + 1 : page;
}

function gpField(body, pattern) {
  var match = pattern.exec(body);
  return match ? gpClean(match[1]) : "";
}

function gpActors(body) {
  var match = /主演：([\s\S]*?)<\/span>/i.exec(body);
  if (!match) return "";
  var names = [];
  var re = /<a[^>]*>([^<]+)<\/a>/gi;
  var m;
  while ((m = re.exec(match[1])) !== null) {
    var name = gpClean(m[1]);
    if (name !== "" && names.indexOf(name) < 0) names.push(name);
  }
  return names.length > 0 ? names.join(" ") : gpClean(match[1]);
}

function gpPickPlaylist(body, sourceId) {
  var tabRe = /<li class="swiper-slide ewave-tab[^"]*" data-target="#(ewave-playlist-\d+)">([^<]+)<\/li>/gi;
  var tabs = [];
  var tabMatch;
  while ((tabMatch = tabRe.exec(body)) !== null) tabs.push(tabMatch[1]);
  if (tabs.length === 0) {
    throw SourceError("upstream_changed", "鬼片未找到可用播放线路");
  }
  var best = [];
  var seenAnchors = {};
  for (var t = 0; t < tabs.length; t++) {
    var anchor = tabs[t];
    if (seenAnchors[anchor]) continue;
    seenAnchors[anchor] = true;
    var marker = 'id="' + anchor + '"';
    var start = body.indexOf(marker);
    if (start < 0) continue;
    var segment = body.slice(start + marker.length);
    var end = segment.indexOf('<div class="playlist-slide');
    if (end < 0) end = segment.indexOf("</section>");
    if (end >= 0) segment = segment.slice(0, end);
    var chapters = [];
    var seenUrls = {};
    var index = 0;
    var re = /<li><a title='([^']*)' href='([^']+)'/gi;
    var match;
    while ((match = re.exec(segment)) !== null) {
      index++;
      var title = gpClean(match[1]);
      var url = gpPlayUrl(match[2]);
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
        title: gpTruncate(title, 128),
        number: order,
        pageUrl: url,
        _index: index
      });
    }
    if (chapters.length > best.length) best = chapters;
  }
  if (best.length === 0) {
    throw SourceError("not_found", "鬼片线路暂无可播放分集");
  }
  best.sort(function (left, right) {
    if (left.number !== right.number) return left.number - right.number;
    return left._index - right._index;
  });
  var result = [];
  for (var i = 0; i < best.length; i++) {
    result.push({
      id: best[i].id,
      title: best[i].title,
      number: best[i].number,
      pageUrl: best[i].pageUrl
    });
  }
  return result;
}

defineSource({
  categories: function () {
    var out = [];
    for (var i = 0; i < GUIPIAN_CATEGORIES.length; i++) {
      out.push({ id: GUIPIAN_CATEGORIES[i].id, name: GUIPIAN_CATEGORIES[i].name });
    }
    return out;
  },

  list: function (params) {
    var p = params || {};
    var page = toInt(p.page, 1);
    if (page < 1 || page > 100000) {
      throw SourceError("parse_error", "鬼片目录页码无效");
    }
    var category = gpTrim(p.category);
    if (!gpValidCategory(category)) {
      throw SourceError("parse_error", "鬼片内容分类无效");
    }
    if (category === "") category = GUIPIAN_CATEGORIES[0].id;
    var path = page > 1
      ? "/list/" + category + "_" + page + ".html"
      : "/list/" + category + ".html";
    var body = gpRequest(path);
    var items = gpParseCards(body);
    if (items.length === 0) {
      return { items: [], page: page, totalPages: page, hasMore: false };
    }
    var totalPages = gpPageCount(body, category, page, items.length);
    return {
      items: items,
      page: page,
      totalPages: totalPages,
      hasMore: page < totalPages
    };
  },

  search: function (params) {
    var p = params || {};
    var query = gpTrim(p.query);
    if (query === "" || query.length > 256) {
      throw SourceError("parse_error", "鬼片搜索关键词无效");
    }
    var page = toInt(p.page, 1);
    if (page < 1 || page > 100000) {
      throw SourceError("parse_error", "鬼片目录页码无效");
    }
    var needle = query.toLowerCase();
    var body = gpRequest("/xml/rss.xml");
    var itemRe = /<item>([\s\S]*?)<\/item>/gi;
    var matched = [];
    var seen = {};
    var match;
    while ((match = itemRe.exec(body)) !== null) {
      var titleMatch = /<title>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/title>/i.exec(match[1]);
      var idMatch = /\/nv\/(\d+)\.html/i.exec(match[1]);
      if (!titleMatch || !idMatch) continue;
      var title = gpClean(titleMatch[1]);
      var id = idMatch[1];
      if (title === "" || !gpNumericId(id) || seen[id]) continue;
      if (title.toLowerCase().indexOf(needle) < 0) continue;
      seen[id] = true;
      matched.push(gpDrama(id, title, { categoryName: "影视" }));
    }
    var start = (page - 1) * GUIPIAN_PAGE_SIZE;
    var end = Math.min(start + GUIPIAN_PAGE_SIZE, matched.length);
    var items = start < matched.length ? matched.slice(start, end) : [];
    var totalPages = matched.length === 0 ? 0 : Math.ceil(matched.length / GUIPIAN_PAGE_SIZE);
    return {
      items: items,
      page: page,
      totalPages: totalPages,
      hasMore: end < matched.length
    };
  },

  detail: function (params) {
    var p = params || {};
    var id = gpTrim(p.id);
    if (!gpNumericId(id)) {
      throw SourceError("parse_error", "鬼片视频 ID 无效");
    }
    var body = gpRequest("/nv/" + id + ".html");
    var titleMatch = /<h1 class="media-title[^"]*">([\s\S]*?)<\/h1>/i.exec(body);
    var name = titleMatch ? gpClean(titleMatch[1]) : "";
    if (name === "") {
      var tagMatch = /<title>([\s\S]*?)<\/title>/i.exec(body);
      var rawTitle = tagMatch ? gpClean(tagMatch[1]) : "";
      if (rawTitle.indexOf("提示信息") >= 0 || rawTitle.indexOf("影片不存在") >= 0) {
        throw SourceError("not_found", "鬼片影片不存在");
      }
      name = gpTrim(rawTitle.replace(/《([\s\S]*?)》[\s\S]*/, "$1"));
    }
    if (name === "") {
      throw SourceError("parse_error", "鬼片详情缺少视频名称");
    }
    var picture = /<div class="detail-img"><img[^>]+src="([^"]+)"/i.exec(body);
    var cover = picture ? gpFixUrl(picture[1]) : "";
    if (cover === "") {
      var detailCover = /<div class="detail-cover[^"]*"[^>]*data-original="([^"]+)"/i.exec(body);
      cover = detailCover ? gpFixUrl(detailCover[1]) : "";
    }
    var description = gpTruncate(gpField(body, /简介：([\s\S]*?)<\/li>/i), 12000);
    var year = gpField(body, /年份：<span>([\s\S]*?)<\/span>/i);
    var director = gpField(body, /导演：([\s\S]*?)<\/span>/i);
    var area = gpField(body, /地区：<span><a[^>]*>([\s\S]*?)<\/a>/i);
    var cast = gpActors(body);
    var status = gpField(body, /状态：([\s\S]*?)<\/span>/i);
    var tags = [];
    function addTag(value) {
      value = gpTrim(value);
      if (value === "" || value.length > 48 || tags.length >= 16) return;
      if (tags.indexOf(value) < 0) tags.push(value);
    }
    if (year !== "") addTag(year + "年");
    addTag(area);
    if (director !== "") addTag("导演 " + gpTruncate(director, 32));
    if (cast !== "") addTag("主演 " + gpTruncate(cast, 48));
    var chapters = gpPickPlaylist(body, id);
    var drama = gpDrama(id, name, {
      cover: cover,
      description: description,
      categoryName: "影视",
      tags: tags,
      badge: status,
      episodes: chapters.length
    });
    return { drama: drama, chapters: chapters };
  },

  resolve: function (params) {
    var p = params || {};
    var drama = p.drama || {};
    var chapter = p.chapter || {};
    var id = gpTrim(drama.dramaId);
    if (!gpNumericId(id)) {
      throw SourceError("parse_error", "鬼片播放分集信息无效，请刷新详情");
    }
    var pageUrl = gpTrim(chapter.pageUrl);
    if (pageUrl === "" && /^https?:\/\//i.test(gpTrim(chapter.id))) pageUrl = gpTrim(chapter.id);
    if (gpPlayUrl(pageUrl) === "") {
      throw SourceError("parse_error", "鬼片播放页地址无效");
    }
    var body = gpRequest(pageUrl);
    var nowMatch = /var\s+now\s*=\s*["']([^"']+)["']/i.exec(body);
    var address = nowMatch ? gpTrim(nowMatch[1]) : "";
    if (address === "") {
      var mediaMatch = /https?:\/\/[^"'\s<>\\]+\.(?:m3u8|mp4)(?:\?[^"'\s<>\\]*)?/i.exec(body);
      address = mediaMatch ? mediaMatch[0] : "";
    }
    if (address === "") {
      throw SourceError("not_found", "鬼片该集暂无可用播放地址");
    }
    if (address.indexOf("//") === 0) address = "https:" + address;
    if (!/^https?:\/\//i.test(address) || /^https?:\/\/[^\/?#]*@/.test(address)) {
      throw SourceError("parse_error", "鬼片播放地址无效");
    }
    var path = address.replace(/^https?:\/\/[^\/?#]+/i, "").split("?")[0].toLowerCase();
    var result = {
      url: address,
      headers: {
        "Referer": GUIPIAN_BASE + "/",
        "User-Agent": GUIPIAN_UA
      }
    };
    if (/\.m3u8$/.test(path)) result.format = "hls";
    else if (/\.mp4$/.test(path)) result.format = "mp4";
    return result;
  }
});
