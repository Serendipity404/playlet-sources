var API_ORIGIN = 'https://huangguoai.com';
var UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6 Mobile/15E148 Safari/604.1';
var CATS_KEY = 'hgai:categories';
var ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
var CAT_RE = /^[A-Za-z0-9_-]{1,64}$/;
var PAGE_SIZE = 24;
var SEARCH_SIZE = 20;

function isDict(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function pick(obj, keys) {
  if (!obj) return '';
  for (var i = 0; i < keys.length; i++) {
    var v = obj[keys[i]];
    if (typeof v === 'string' && trimText(v)) return trimText(v);
    if (typeof v === 'number' && isFinite(v)) return String(v);
    if (typeof v === 'boolean') return v ? 'true' : 'false';
  }
  return '';
}

function apiCall(method, path, payload) {
  var headers = {
    'User-Agent': UA,
    'Accept': 'application/json, text/plain, */*',
    'Referer': API_ORIGIN + '/',
    'X-HG-Public-JSON': '1'
  };
  var body = '';
  if (payload !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(payload);
  }
  var res = http.request({ method: method, url: API_ORIGIN + path, headers: headers, body: body, timeoutMs: 15000 });
  if (res.status === 404) throw SourceError('not_found', '黄果 AI 内容不存在或已下架');
  if (res.status === 403 || res.status === 429) throw SourceError('rate_limited', '黄果 AI 接口访问受限（HTTP ' + res.status + '），请稍后再试');
  if (res.status < 200 || res.status >= 400) throw SourceError('upstream_changed', '黄果 AI 接口返回 HTTP ' + res.status);
  var reply;
  try {
    reply = JSON.parse(res.body || '');
  } catch (e) {
    throw SourceError('parse_error', '黄果 AI 接口返回的不是有效 JSON');
  }
  if (!isDict(reply)) throw SourceError('parse_error', '黄果 AI 接口返回格式异常');
  if (reply.status !== 1) {
    var msg = typeof reply.msg === 'string' ? reply.msg : '';
    if (/频繁|稍后|限流|限制/.test(msg)) throw SourceError('rate_limited', '黄果 AI 请求过于频繁，请稍后再试');
    throw SourceError('upstream_changed', '黄果 AI 接口返回失败：' + (msg || '未知原因'));
  }
  return reply.data === undefined ? null : reply.data;
}

function cleanSourceId(raw) {
  var s = trimText(String(raw == null ? '' : raw));
  if (!s) return '';
  var dm = /\/detail\/([^\/?#]+)/i.exec(s);
  if (dm) s = dm[1];
  var cut = s.search(/[?#]/);
  if (cut >= 0) s = s.slice(0, cut);
  s = s.replace(/^\/+|\/+$/g, '');
  if (s.indexOf('detail/') === 0) s = s.slice(7);
  return s;
}

function normalizeMedia(raw) {
  var s = trimText(String(raw == null ? '' : raw));
  if (!s) return '';
  if (s.indexOf('//') === 0) s = 'https:' + s;
  if (!/^https?:\/\//i.test(s)) return '';
  return s;
}

function parseTags(row) {
  var raw = row ? row.tags : null;
  var out = [];
  if (Array.isArray(raw)) {
    for (var i = 0; i < raw.length; i++) {
      if (typeof raw[i] === 'string') {
        var t = trimText(raw[i]);
        if (t && out.indexOf(t) < 0) out.push(t);
      }
      if (out.length >= 16) break;
    }
  } else if (typeof raw === 'string') {
    var parts = raw.split(/[,，|]/);
    for (var j = 0; j < parts.length; j++) {
      var s = trimText(parts[j]);
      if (s && out.indexOf(s) < 0) out.push(s);
      if (out.length >= 16) break;
    }
  }
  return out;
}

function mapDrama(row, categoryId, categoryName) {
  if (!isDict(row)) return null;
  var id = cleanSourceId(pick(row, ['id', 'videoId', 'video_id', 'vid', 'slug']));
  if (!ID_RE.test(id)) return null;
  var title = pick(row, ['title', 'name', 'videoTitle', 'video_title', 'videoName', 'video_name']);
  if (!title) return null;
  var drama = { dramaId: id, title: title };
  var cover = pick(row, ['cover', 'coverUrl', 'cover_url', 'coverImage', 'cover_image', 'image', 'imageUrl', 'thumbnail', 'poster', 'posterUrl']);
  if (cover) drama.cover = joinURL(API_ORIGIN + '/', decodeEntities(cover));
  var desc = pick(row, ['description', 'desc', 'intro', 'summary']);
  if (desc) drama.description = desc;
  var epCount = toInt(pick(row, ['episode_count', 'episodeCount', 'total_episodes', 'totalEpisodes', 'totalEpisode', 'total_episode', 'total']), 0);
  if (epCount > 0) drama.episodes = epCount;
  var finished = false;
  var fv = row.is_finished;
  if (fv === true || fv === 1 || fv === 'true' || fv === '1') finished = true;
  var badge = pick(row, ['vod_remarks', 'remark', 'remarks']);
  if (!badge && epCount > 0) badge = finished ? '全' + epCount + '集' : '更新至 ' + epCount + ' 集';
  if (badge) drama.badge = badge;
  var tags = parseTags(row);
  if (tags.length) drama.tags = tags;
  if (categoryId) drama.category = categoryId;
  if (categoryName) drama.categoryName = categoryName;
  return drama;
}

function collectItems(data) {
  var rows = [];
  if (Array.isArray(data)) rows = data;
  else if (isDict(data)) {
    if (Array.isArray(data.items)) rows = data.items;
    else if (Array.isArray(data.list)) rows = data.list;
    else if (Array.isArray(data.videos)) rows = data.videos;
  }
  var out = [];
  var seen = {};
  for (var i = 0; i < rows.length; i++) {
    var d = mapDrama(rows[i], '', '');
    if (!d || seen[d.dramaId]) continue;
    seen[d.dramaId] = true;
    out.push(d);
  }
  return out;
}

function buildPage(data, items, page, size) {
  var pages = 0;
  if (isDict(data) && isDict(data.pagination)) pages = toInt(data.pagination.pages, 0);
  if (pages < 0) pages = 0;
  var hasMore = pages > 0 ? page < pages : items.length >= size;
  var totalPages = pages > 0 ? pages : (hasMore ? page + 1 : page);
  return { items: items, page: page, totalPages: totalPages, hasMore: hasMore };
}

function fetchCategories() {
  var cached = cache.get(CATS_KEY);
  if (cached) {
    try {
      var arr = JSON.parse(cached);
      if (Array.isArray(arr) && arr.length) return arr;
    } catch (e) {}
  }
  var data = apiCall('GET', '/api/site/categories/video', undefined);
  var rows = [];
  if (Array.isArray(data)) rows = data;
  else if (isDict(data) && Array.isArray(data.items)) rows = data.items;
  else if (isDict(data) && Array.isArray(data.categories)) rows = data.categories;
  var out = [];
  var seen = {};
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    if (!isDict(row)) continue;
    var id = pick(row, ['route', 'slug', 'id']);
    var name = pick(row, ['name', 'title']);
    if (!id || !name || !CAT_RE.test(id) || seen[id]) continue;
    seen[id] = true;
    out.push({ id: id, name: name });
  }
  if (!out.length) throw SourceError('parse_error', '黄果 AI 分类解析失败');
  cache.set(CATS_KEY, JSON.stringify(out), 600);
  return out;
}

function categoryNameOf(id) {
  var cats = fetchCategories();
  for (var i = 0; i < cats.length; i++) if (cats[i].id === id) return cats[i].name;
  return '';
}

function pageIndex(params) {
  var p = params && params.page ? toInt(params.page, 1) : 1;
  return p < 1 ? 1 : p;
}

function episodeTitle(row, episode) {
  var t = isDict(row) ? pick(row, ['title', 'name']) : '';
  if (t && t.length <= 30 && !/[。！？!?\n]/.test(t)) return t;
  return '第' + episode + '集';
}

defineSource({
  categories: function () {
    return fetchCategories();
  },

  list: function (params) {
    var page = pageIndex(params);
    var category = trimText(String((params && params.category) || ''));
    var path;
    var catName = '';
    if (category) {
      if (!CAT_RE.test(category)) throw SourceError('unsupported', '黄果 AI 分类无效');
      catName = categoryNameOf(category);
      if (!catName) throw SourceError('unsupported', '黄果 AI 分类无效');
      path = '/api/videos/category/' + encodeURIComponent(category) + '?sort=hot&page=' + page + '&size=' + PAGE_SIZE;
    } else {
      path = '/api/videos?sort=hot&page=' + page + '&size=' + PAGE_SIZE;
    }
    var data = apiCall('GET', path, undefined);
    var items = collectItems(data);
    if (category) {
      for (var i = 0; i < items.length; i++) {
        items[i].category = category;
        items[i].categoryName = catName;
      }
    }
    return buildPage(data, items, page, PAGE_SIZE);
  },

  search: function (params) {
    var page = pageIndex(params);
    var q = trimText(String((params && params.query) || ''));
    if (!q) return { items: [], page: page, totalPages: 0, hasMore: false };
    if (q.length > 100) q = q.slice(0, 100);
    var data = apiCall('GET', '/api/search?q=' + encodeURIComponent(q) + '&page=' + page + '&size=' + SEARCH_SIZE, undefined);
    var items = collectItems(data);
    return buildPage(data, items, page, SEARCH_SIZE);
  },

  detail: function (params) {
    var id = cleanSourceId(params && params.id);
    if (!ID_RE.test(id)) throw SourceError('not_found', '黄果 AI 剧集 ID 无效');
    var detail = apiCall('GET', '/api/videos/' + encodeURIComponent(id), undefined);
    if (!isDict(detail)) throw SourceError('not_found', '黄果 AI 详情不存在');
    var drama = mapDrama(detail, '', '');
    if (!drama) throw SourceError('parse_error', '黄果 AI 详情数据异常');
    var rows = Array.isArray(detail.episodes) ? detail.episodes : [];
    var chapters = [];
    var seen = {};
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (!isDict(row)) continue;
      var num = toInt(pick(row, ['ep_num', 'episode', 'number', 'ep']), 0);
      if (num < 1 || seen[num]) continue;
      seen[num] = true;
      var suffix = num > 1 ? 'ep-' + num + '/' : '';
      chapters.push({
        id: 'ep-' + num,
        title: episodeTitle(row, num),
        number: num,
        pageUrl: API_ORIGIN + '/video/' + id + '/' + suffix
      });
    }
    chapters.sort(function (a, b) { return a.number - b.number; });
    if (!chapters.length) {
      chapters.push({ id: 'ep-1', title: '第1集', number: 1, pageUrl: API_ORIGIN + '/video/' + id + '/' });
    }
    if (!drama.episodes) drama.episodes = chapters.length;
    return { drama: drama, chapters: chapters };
  },

  resolve: function (params) {
    var drama = (params && params.drama) || {};
    var chapter = (params && params.chapter) || {};
    var id = cleanSourceId(drama.dramaId);
    if (!ID_RE.test(id)) throw SourceError('not_found', '黄果 AI 剧集 ID 无效');
    var ep = toInt(chapter.number, 0);
    if (ep < 1 && chapter.id) {
      var m = /(?:ep-|auto-|E)(\d+)/i.exec(String(chapter.id));
      if (m) ep = toInt(m[1], 0);
    }
    if (ep < 1) throw SourceError('not_found', '黄果 AI 集数无效');
    var data = apiCall('POST', '/api/videos/' + encodeURIComponent(id) + '/episodes/' + ep + '/playback', {});
    if (!isDict(data) || !isDict(data.streams)) throw SourceError('parse_error', '黄果 AI 未返回可播放地址');
    var main = normalizeMedia(data.streams.main);
    var hevc = normalizeMedia(data.streams.hevc);
    if (!main && !hevc) throw SourceError('parse_error', '黄果 AI 未返回可播放地址（可能已下架或需会员）');

    var headers = {
      'Referer': API_ORIGIN + '/',
      'Origin': API_ORIGIN,
      'User-Agent': UA
    };
    if (isDict(data.cdn)) {
      var key = data.cdn.authKey;
      var val = data.cdn.authValue;
      if (typeof key === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(key) && typeof val === 'string' && /^[\x21-\x7e]{1,512}$/.test(val)) {
        headers[key] = val;
      }
    }
    function fmt(u) {
      if (/\.m3u8(?:[?#]|$)/i.test(u)) return 'hls';
      if (/\.mp4(?:[?#]|$)/i.test(u)) return 'mp4';
      return '';
    }
    var routes = [];
    if (main) {
      var r1 = { url: main, headers: headers };
      var f1 = fmt(main);
      if (f1) r1.format = f1;
      routes.push(r1);
    }
    if (hevc && hevc !== main) {
      var r2 = { url: hevc, headers: headers };
      var f2 = fmt(hevc);
      if (f2) r2.format = f2;
      routes.push(r2);
    }
    var first = routes[0];
    var result = { url: first.url, headers: headers };
    if (first.format) result.format = first.format;
    if (routes.length > 1) result.routes = routes;
    if (!main && hevc) result.warning = '黄果 AI 仅返回 HEVC 备用线路';
    return result;
  }
});
