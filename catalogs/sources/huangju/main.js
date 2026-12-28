var PAGE_SITE = 'https://huangju.net';
var API_SITE = 'https://api.huangju.net';
var UA = 'Mozilla/5.0 (Linux; Android 11; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/90.0.4430.91 Mobile Safari/537.36';
var TOKEN_KEY = 'hj:guest-token';
var DEVICE_KEY = 'hj:device-id';
var NEWEST = '@new';
var SIGNED_NAMES = ['CloudFront-Policy', 'CloudFront-Signature', 'CloudFront-Key-Pair-Id'];

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

function textOf(v) {
  if (typeof v === 'string') return trimText(v);
  if (typeof v === 'number' && isFinite(v)) return String(v);
  return '';
}

function validKey(v) {
  if (typeof v !== 'string') return false;
  if (!v || trimText(v) !== v) return false;
  if (v === '.' || v === '..') return false;
  if (v.length > 256) return false;
  if (/[\/\\:?#%|"<>]/.test(v)) return false;
  if (/[\u0000-\u001f\u007f-\u009f]/.test(v)) return false;
  return true;
}

function validCategory(v) {
  if (v === '' || v === NEWEST) return true;
  if (v.length > 128 || /[|\/\\\x00\r\n]/.test(v)) return false;
  if (v.charAt(0) === '@') return false;
  return validKey(v);
}

function validToken(v) {
  return typeof v === 'string' && v.length >= 8 && v.length <= 8192 && /^[A-Za-z0-9._~+\/-]+$/.test(v);
}

function encodePairs(map) {
  var keys = Object.keys(map).sort();
  var parts = [];
  for (var i = 0; i < keys.length; i++) {
    parts.push(encodeURIComponent(keys[i]) + '=' + encodeURIComponent(String(map[keys[i]])));
  }
  return parts.join('&');
}

function baseHeaders(token, hasBody) {
  var h = {
    'User-Agent': UA,
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'zh-CN,zh;q=0.9',
    'Referer': PAGE_SITE + '/',
    'Origin': PAGE_SITE
  };
  if (hasBody) h['Content-Type'] = 'application/json';
  if (token) h['Authorization'] = 'Bearer ' + token;
  return h;
}

function parseReply(res) {
  var value;
  try {
    value = JSON.parse(res.body || '');
  } catch (e) {
    throw SourceError('parse_error', '剧果返回的数据格式无效');
  }
  return { value: value, headers: res.headers || {} };
}

function rawCall(method, route, query, bodyText, token, hasBody) {
  var url = API_SITE + route;
  if (query && Object.keys(query).length) url += '?' + encodePairs(query);
  var headers = baseHeaders(token, hasBody);
  var res;
  try {
    res = http.request({ method: method, url: url, headers: headers, body: bodyText, timeoutMs: 15000 });
  } catch (e) {
    throw e;
  }
  if (res.status === 401 || res.status === 403) {
    var err = SourceError('auth_required', '剧果访客授权已失效，请重试');
    err.guestExpired = true;
    throw err;
  }
  if (res.status === 404) throw SourceError('not_found', '剧果内容不存在或已下架');
  if (res.status === 429) throw SourceError('rate_limited', '剧果接口请求过于频繁，请稍后再试');
  if (res.status < 200 || res.status >= 300) throw SourceError('upstream_changed', '剧果接口返回 HTTP ' + res.status);
  return parseReply(res);
}

function deviceIdentifier() {
  var saved = cache.get(DEVICE_KEY);
  if (saved && /^[A-Za-z0-9-]{8,64}$/.test(saved)) return saved;
  var id = '';
  try {
    if (typeof crypto.uuid === 'function') id = crypto.uuid();
  } catch (e) {}
  if (!id) {
    try {
      var hex = crypto.randomHex(32);
      if (hex && hex.length === 32) {
        id = hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20, 32);
      }
    } catch (e) {}
  }
  if (!id) {
    var base = Date.now().toString(16) + Math.floor(Math.random() * 0xffffffff).toString(16);
    while (base.length < 32) base += Math.floor(Math.random() * 16).toString(16);
    base = base.slice(0, 32);
    id = base.slice(0, 8) + '-' + base.slice(8, 12) + '-4' + base.slice(13, 16) + '-' + base.slice(16, 20) + '-' + base.slice(20, 32);
  }
  cache.set(DEVICE_KEY, id, 0);
  return id;
}

function guestToken() {
  var cached = cache.get(TOKEN_KEY);
  if (cached && validToken(cached)) return cached;
  var deviceId = deviceIdentifier();
  var res = rawCall('POST', '/auth/guest', null, JSON.stringify({ deviceId: deviceId }), '', true);
  var row = isObj(res.value) ? res.value : {};
  var token = '';
  if (isObj(row.data) && typeof row.data.token === 'string') token = row.data.token;
  if (!token && typeof row.token === 'string') token = row.token;
  if (!validToken(token)) throw SourceError('auth_required', '剧果未返回有效的访客授权');
  cache.set(TOKEN_KEY, token, 0);
  return token;
}

function authGet(route, query) {
  var lastErr = null;
  for (var attempt = 0; attempt < 2; attempt++) {
    var token = guestToken();
    try {
      return rawCall('GET', route, query, '', token, false);
    } catch (e) {
      lastErr = e;
      if (attempt === 0 && e && e.guestExpired) {
        cache.delete(TOKEN_KEY);
        continue;
      }
      throw e;
    }
  }
  throw lastErr || SourceError('auth_required', '剧果访客授权失败');
}

function unwrap(v) {
  if (isObj(v) && v.data !== undefined && v.data !== null && v.id === undefined && v.items === undefined && v.url === undefined) return v.data;
  return v;
}

function tagNames(row) {
  var out = [];
  function pushVal(val) {
    var name = '';
    if (isObj(val)) name = textOf(val.name);
    else if (typeof val === 'string') name = trimText(val);
    if (name && name.length <= 48 && out.indexOf(name) < 0 && out.length < 24) out.push(name);
  }
  if (isObj(row)) {
    pushVal(row.category);
    if (Array.isArray(row.categories)) {
      for (var i = 0; i < row.categories.length; i++) pushVal(row.categories[i]);
    }
    var region = textOf(row.region);
    if (region && out.indexOf(region) < 0) out.push(region);
    var year = toInt(row.year, 0);
    if (year >= 1000 && year <= 9999) {
      var ys = year + '年';
      if (out.indexOf(ys) < 0) out.push(ys);
    }
  }
  return out;
}

function buildDrama(row, forcedId) {
  if (!isObj(row)) throw SourceError('parse_error', '剧果返回的剧集信息不完整');
  var rawId = textOf(row.id);
  var slug = textOf(row.slug);
  var title = typeof row.title === 'string' ? trimText(row.title) : '';
  if (!title) throw SourceError('parse_error', '剧果返回的剧集信息不完整');
  var dramaId = '';
  if (forcedId) {
    dramaId = forcedId;
  } else {
    if (!validKey(rawId) || !validKey(slug)) throw SourceError('parse_error', '剧果返回的剧集地址无效');
    dramaId = slug + '-' + rawId;
  }
  if (!validKey(dramaId)) throw SourceError('parse_error', '剧果返回的剧集地址无效');
  var drama = { dramaId: dramaId, title: title.length > 256 ? title.slice(0, 256) : title };
  var desc = typeof row.description === 'string' ? trimText(row.description) : '';
  if (desc) drama.description = desc.length > 12000 ? desc.slice(0, 12000) : desc;
  var coverRaw = textOf(row.coverUrl) || textOf(row.coverHUrl);
  if (coverRaw) drama.cover = joinURL(PAGE_SITE + '/', coverRaw);
  var eps = toInt(row.totalEpisodes, 0);
  if (eps > 0) drama.episodes = eps;
  var tags = tagNames(row);
  if (tags.length) drama.tags = tags;
  var status = textOf(row.status);
  if (status === 'completed') status = 'finished';
  if (status === 'finished' || status === 'ongoing') {
    if (eps > 0) drama.badge = status === 'finished' ? '全' + eps + '集' : '更新至 ' + eps + ' 集';
  }
  return drama;
}

function rowsToItems(rows) {
  if (!Array.isArray(rows)) throw SourceError('parse_error', '剧果目录数据格式无效');
  var items = [];
  var seen = {};
  for (var i = 0; i < rows.length; i++) {
    var d = buildDrama(rows[i], '');
    if (seen[d.dramaId]) continue;
    seen[d.dramaId] = true;
    items.push(d);
  }
  return items;
}

function catalog(params, searchQuery) {
  var page = params && params.page ? toInt(params.page, 1) : 1;
  if (page < 1) page = 1;
  var category = searchQuery === null ? trimText(String((params && params.category) || '')) : '';
  if (!searchQuery && !validCategory(category)) throw SourceError('unsupported', '剧果目录查询参数无效');
  var query = { page: String(page) };
  if (searchQuery !== null) query.q = searchQuery;
  else if (category === NEWEST) query.sort = 'new';
  else if (category === '') query.sort = 'hot';
  else query.category = category;
  var reply = authGet('/dramas', query);
  var row = unwrap(reply.value);
  if (!isObj(row) || !Array.isArray(row.items)) throw SourceError('parse_error', '剧果目录数据格式无效');
  var items = rowsToItems(row.items);
  var pageSize = toInt(row.pageSize, 0);
  if (pageSize < 1) pageSize = 20;
  var hasMore;
  var totalPages;
  if (row.total !== undefined && row.total !== null) {
    var total = toInt(row.total, -1);
    if (total < items.length) throw SourceError('parse_error', '剧果分页总数无效');
    totalPages = Math.floor((total + pageSize - 1) / pageSize);
    hasMore = page < totalPages;
  } else {
    hasMore = row.items.length >= pageSize;
    totalPages = hasMore ? page + 1 : page;
  }
  return { items: items, page: page, totalPages: totalPages, hasMore: hasMore };
}

function pickEpisodeId(dramaId, chapter) {
  var raw = trimText(String((chapter && chapter.id) || ''));
  if (raw.indexOf(':') >= 0) raw = raw.slice(raw.lastIndexOf(':') + 1);
  if (validKey(raw)) return raw;
  var num = toInt(chapter && chapter.number, 0);
  var reply = authGet('/dramas/' + encodeURIComponent(dramaId), null);
  var row = unwrap(reply.value);
  if (!isObj(row) || !Array.isArray(row.episodes)) throw SourceError('not_found', '剧果播放分集信息无效');
  var fallback = '';
  for (var i = 0; i < row.episodes.length; i++) {
    var ep = row.episodes[i];
    if (!isObj(ep) || ep.playable === false) continue;
    var eid = textOf(ep.id);
    if (!validKey(eid)) continue;
    if (!fallback) fallback = eid;
    if (num > 0 && toInt(ep.epNo, 0) === num) return eid;
  }
  if (fallback) return fallback;
  throw SourceError('not_found', '剧果播放分集信息无效');
}

function collectCookies(headers) {
  var found = {};
  if (!headers || typeof headers !== 'object') return found;
  var keys = Object.keys(headers);
  for (var i = 0; i < keys.length; i++) {
    if (keys[i].toLowerCase() !== 'set-cookie') continue;
    var raw = headers[keys[i]];
    var lines = Array.isArray(raw) ? raw : [String(raw || '')];
    for (var j = 0; j < lines.length; j++) {
      var line = String(lines[j] || '');
      var re = /(?:^|[,;\s])(CloudFront-(?:Policy|Signature|Key-Pair-Id))\s*=\s*([^;,\s"']+)/g;
      var m;
      while ((m = re.exec(line)) !== null) {
        found[m[1]] = m[2];
      }
    }
  }
  return found;
}

function expiryMillis(v) {
  if (typeof v === 'number' && isFinite(v)) return v < 1000000000000 ? v * 1000 : v;
  if (typeof v === 'string') {
    var s = trimText(v);
    if (!s) return 0;
    if (/^\d+$/.test(s)) {
      var n = parseInt(s, 10);
      return n < 1000000000000 ? n * 1000 : n;
    }
    var parsed = Date.parse(s);
    return isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

defineSource({
  categories: function () {
    var reply = authGet('/categories', null);
    var rows = unwrap(reply.value);
    if (!Array.isArray(rows)) throw SourceError('parse_error', '剧果分类数据格式无效');
    var out = [{ id: NEWEST, name: '最新' }];
    var seen = {};
    seen[NEWEST] = true;
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (!isObj(row)) continue;
      var id = textOf(row.slug);
      var name = textOf(row.name);
      if (!id || !name || id === 'hot' || !validCategory(id) || seen[id]) continue;
      if (name.length > 48) continue;
      seen[id] = true;
      out.push({ id: id, name: name });
    }
    return out;
  },

  list: function (params) {
    return catalog(params || {}, null);
  },

  search: function (params) {
    var q = trimText(String((params && params.query) || ''));
    var page = params && params.page ? toInt(params.page, 1) : 1;
    if (page < 1) page = 1;
    if (!q) return { items: [], page: page, totalPages: 0, hasMore: false };
    if (q.length > 100) throw SourceError('unsupported', '剧果搜索关键词过长');
    return catalog({ page: page }, q);
  },

  detail: function (params) {
    var id = trimText(String((params && params.id) || ''));
    if (!validKey(id)) throw SourceError('not_found', '剧果剧集地址无效');
    var reply = authGet('/dramas/' + encodeURIComponent(id), null);
    var row = unwrap(reply.value);
    if (!isObj(row)) throw SourceError('not_found', '剧果剧集不存在');
    var drama = buildDrama(row, id);
    if (!Array.isArray(row.episodes)) throw SourceError('parse_error', '剧果分集目录格式无效');
    var chapters = [];
    var usedIds = {};
    var usedNums = {};
    for (var i = 0; i < row.episodes.length; i++) {
      var ep = row.episodes[i];
      if (!isObj(ep) || ep.playable === false) continue;
      var eid = textOf(ep.id);
      if (!validKey(eid) || usedIds[eid]) throw SourceError('parse_error', '剧果分集目录包含无效或重复分集');
      var num = toInt(ep.epNo, 0);
      if (num < 1) num = i + 1;
      if (usedNums[num]) throw SourceError('parse_error', '剧果分集编号重复，请刷新目录');
      usedIds[eid] = true;
      usedNums[num] = true;
      chapters.push({ id: eid, title: '第 ' + num + ' 集', number: num });
    }
    chapters.sort(function (a, b) { return a.number - b.number; });
    if (!chapters.length) throw SourceError('parse_error', '剧果分集目录为空');
    if (!drama.episodes) drama.episodes = chapters.length;
    return { drama: drama, chapters: chapters };
  },

  resolve: function (params) {
    var drama = (params && params.drama) || {};
    var chapter = (params && params.chapter) || {};
    var dramaId = trimText(String(drama.dramaId || ''));
    if (dramaId && !validKey(dramaId)) throw SourceError('not_found', '剧果播放剧集信息无效，请刷新详情');
    var episodeId = pickEpisodeId(dramaId, chapter);
    var reply = authGet('/play/' + encodeURIComponent(episodeId), null);
    var row = unwrap(reply.value);
    if (!isObj(row)) throw SourceError('parse_error', '剧果播放接口返回异常');
    var rawUrl = textOf(row.url);
    if (!rawUrl) throw SourceError('parse_error', '剧果未返回播放地址');
    var url = rawUrl.indexOf('//') === 0 ? 'https:' + rawUrl : joinURL(PAGE_SITE + '/', rawUrl);
    if (!/^https?:\/\//i.test(url)) throw SourceError('parse_error', '剧果播放地址无效');
    var cookies = collectCookies(reply.headers);
    var cookieParts = [];
    for (var i = 0; i < SIGNED_NAMES.length; i++) {
      var name = SIGNED_NAMES[i];
      var val = cookies[name] || '';
      if (!val || val.length > 8192 || /[,;"\\\s]/.test(val)) {
        throw SourceError('parse_error', '剧果未返回完整的媒体凭证，请重试');
      }
      cookieParts.push(name + '=' + val);
    }
    var expires = expiryMillis(row.expiresAt);
    if (expires > 0 && Date.now() >= expires) {
      throw SourceError('parse_error', '剧果返回的媒体凭证已过期，请重试；反复出现时请检查设备时间');
    }
    var headers = {
      'Cookie': cookieParts.join('; '),
      'Referer': PAGE_SITE + '/',
      'User-Agent': UA
    };
    var out = { url: url, headers: headers };
    if (/\.m3u8(?:[?#]|$)/i.test(url)) out.format = 'hls';
    else if (/\.mp4(?:[?#]|$)/i.test(url)) out.format = 'mp4';
    return out;
  }
});
