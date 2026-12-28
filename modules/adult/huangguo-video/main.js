var SITE_BASE = 'https://huangguo.video';
var UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.6 Mobile/15E148 Safari/604.1';
var PREVIEW_CACHE_KEY = 'hgw:preview';

function headersFor(referer) {
  var h = {
    'User-Agent': UA,
    'Accept': 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
    'Accept-Language': 'zh-CN,zh;q=0.9'
  };
  if (referer) h['Referer'] = referer;
  return h;
}

function lookBlocked(status, text) {
  if (status === 403 || status === 429) return true;
  return /访问已被限制|访问受限|Just a moment|cf-browser-verification|challenge-platform/i.test(text || '');
}

function loadHtml(url, referer) {
  var r = http.request({ method: 'GET', url: url, headers: headersFor(referer), timeoutMs: 15000 });
  if (r.status === 404) throw SourceError('not_found', '黄果视频内容不存在或已下架');
  if (lookBlocked(r.status, r.body)) throw SourceError('blocked', '黄果视频当前访问受限，请稍后再试');
  if (r.status < 200 || r.status >= 400) throw SourceError('upstream_changed', '黄果视频返回 HTTP ' + r.status);
  return r.body || '';
}

function resolveLink(path) {
  if (!path) return '';
  return joinURL(SITE_BASE + '/', trimText(decodeEntities(path)));
}

function normalizeKey(raw) {
  var s = trimText(String(raw == null ? '' : raw));
  if (!s) throw SourceError('not_found', '黄果视频剧集 ID 无效');
  var cut = s.search(/[?#]/);
  if (cut >= 0) s = s.slice(0, cut);
  s = s.replace(/^\/+|\/+$/g, '');
  var parts = s.split('/');
  var kind = '';
  var code = '';
  if (parts.length === 1) {
    kind = 'series';
    code = parts[0];
  } else if (parts.length === 2 && (parts[0] === 'series' || parts[0] === 'video')) {
    kind = parts[0];
    code = parts[1];
  } else {
    throw SourceError('not_found', '黄果视频剧集 ID 无效');
  }
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(code)) throw SourceError('not_found', '黄果视频剧集 ID 无效');
  return { kind: kind, code: code, key: kind + '/' + code };
}

function tagOf(block, name) {
  var m = /<img\b[^>]*>/i.exec(block);
  return m ? attr(m[0], name) : '';
}

function cardTitle(block) {
  var alt = tagOf(block, 'alt');
  if (alt) return cleanText(alt);
  var titleAttr = attr(block, 'title');
  if (titleAttr) return cleanText(titleAttr);
  return cleanText(block);
}

function cardCover(block) {
  var img = /<img\b[^>]*>/i.exec(block);
  if (!img) return '';
  var raw = attr(img[0], 'data-src') || attr(img[0], 'data-original') || attr(img[0], 'src');
  return resolveLink(raw);
}

function cardBadge(block) {
  var m = /<[^>]+class\s*=\s*["'][^"']*(?:bg-black\/55|text-gold-dim)[^"']*["'][^>]*>([\s\S]*?)<\/[^>]+>/i.exec(block);
  return m ? cleanText(m[1]) : '';
}

function extractDescription(block) {
  var d = attr(block, 'data-description');
  if (d) return trimText(d);
  var m = /<meta\b[^>]*(?:name|property)\s*=\s*["'](?:description|og:description)["'][^>]*content\s*=\s*["']([^"']*)["'][^>]*>/i.exec(block);
  return m ? trimText(decodeEntities(m[1])) : '';
}

function articleBlocks(html) {
  var blocks = [];
  var re = /<article\b[^>]*class\s*=\s*["'][^"']*video-card[^"']*["'][^>]*>[\s\S]*?<\/article>/gi;
  var m;
  while ((m = re.exec(html)) !== null) blocks.push(m[0]);
  if (!blocks.length) {
    var any = /<article\b[\s\S]*?<\/article>/gi;
    while ((m = any.exec(html)) !== null) {
      if (m[0].indexOf('video-card') >= 0) blocks.push(m[0]);
    }
  }
  return blocks;
}

function parseDramaBlock(block) {
  var link = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>/i.exec(block);
  if (!link) return null;
  var href = decodeEntities(link[1]);
  var path = href.replace(/^https?:\/\/[^\/]+/i, '').replace(/^\/*/, '');
  var cut = path.search(/[?#]/);
  if (cut >= 0) path = path.slice(0, cut);
  var parts = path.split('/');
  var kind = '';
  var code = '';
  for (var i = 0; i + 1 < parts.length; i++) {
    if (parts[i] === 'series' || parts[i] === 'video') {
      kind = parts[i];
      code = parts[i + 1];
      break;
    }
  }
  if (!code || !/^[A-Za-z0-9_-]{1,100}$/.test(code)) return null;
  var key = kind + '/' + code;
  var title = cardTitle(block);
  if (!title) return null;
  var drama = {
    dramaId: key,
    title: title,
    category: kind,
    categoryName: kind === 'series' ? '剧集' : '视频'
  };
  var cover = cardCover(block);
  if (cover) drama.cover = cover;
  var desc = extractDescription(block);
  if (desc) drama.description = desc;
  var badge = cardBadge(block);
  if (badge) {
    drama.badge = badge.length > 40 ? badge.slice(0, 40) : badge;
    var em = /(?:更新至|全)\s*0*(\d+)\s*集/.exec(badge);
    if (em && toInt(em[1], 0) > 0) drama.episodes = toInt(em[1], 0);
  }
  return drama;
}

function parseDramaList(html) {
  var blocks = articleBlocks(html);
  if (!blocks.length) {
    var anchors = matchAll(html, /<a\b[^>]*href\s*=\s*["'][^"']*\/(?:series|video)\/[^"']*["'][^>]*>[\s\S]*?<\/a>/gi);
    for (var i = 0; i < anchors.length; i++) blocks.push(anchors[i][0]);
  }
  var out = [];
  var seen = {};
  for (var j = 0; j < blocks.length; j++) {
    var item = parseDramaBlock(blocks[j]);
    if (!item || seen[item.dramaId]) continue;
    seen[item.dramaId] = true;
    out.push(item);
  }
  return out;
}

function pageResult(items, page) {
  var hasMore = items.length >= 20;
  return { items: items, page: page, totalPages: hasMore ? page + 1 : page, hasMore: hasMore };
}

function pageNumber(params) {
  var p = params && params.page ? toInt(params.page, 1) : 1;
  return p < 1 ? 1 : p;
}

function extractMeta(html, name) {
  var re = new RegExp('<meta\\b[^>]*(?:name|property)\\s*=\\s*["\']' + name + '["\'][^>]*content\\s*=\\s*["\']([^"\']*)["\']', 'i');
  var m = re.exec(html);
  if (!m) {
    re = new RegExp('<meta\\b[^>]*content\\s*=\\s*["\']([^"\']*)["\'][^>]*(?:name|property)\\s*=\\s*["\']' + name + '["\']', 'i');
    m = re.exec(html);
  }
  return m ? trimText(decodeEntities(m[1])) : '';
}

function pageHeading(html) {
  var m = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  var t = m ? cleanText(m[1]) : '';
  if (t) return t;
  var og = extractMeta(html, 'og:title');
  if (og) return og;
  var title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return title ? cleanText(title[1]) : '';
}

function pageTags(html) {
  var out = [];
  var re = /<[^>]+class\s*=\s*["'][^"']*hg-tag[^"']*["'][^>]*>([\s\S]*?)<\/[^>]+>/gi;
  var m;
  while ((m = re.exec(html)) !== null) {
    var t = cleanText(m[1]);
    if (t && out.indexOf(t) < 0) out.push(t);
  }
  return out;
}

function pageBadge(html) {
  var m = /<[^>]+class\s*=\s*["'][^"']*hg-web-detail__meta[^"']*["'][^>]*>([\s\S]*?)<\/[^>]+>/i.exec(html);
  if (!m) return '';
  var t = cleanText(m[1]);
  if (!t) return '';
  var bm = /(?:更新至\s*\d+\s*集|全\s*\d+\s*集|已完结|连载中)/.exec(t);
  return bm ? bm[0] : (t.length > 60 ? t.slice(0, 60) : t);
}

function episodeLinks(html, pageUrl) {
  var out = [];
  var seen = {};
  var re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  var m;
  while ((m = re.exec(html)) !== null) {
    var href = attr('<a ' + m[1] + '>', 'href');
    if (!href) continue;
    var code = '';
    var clean = href.replace(/[?#].*$/, '');
    var parts = clean.split('/');
    for (var i = 0; i + 1 < parts.length; i++) {
      if (parts[i] === 'video' && /^[A-Za-z0-9_-]{1,100}$/.test(parts[i + 1])) {
        code = parts[i + 1];
        break;
      }
    }
    if (!code || seen[code]) continue;
    var full = joinURL(pageUrl, href);
    var title = cleanText(attr('<a ' + m[1] + '>', 'title')) || cleanText(m[2]);
    var num = 0;
    var nm = /第\s*0*(\d+)\s*[集话期]/.exec(title) || /\bEP?\s*0*(\d+)\b/i.exec(title);
    if (nm) num = toInt(nm[1], 0);
    seen[code] = true;
    out.push({ code: code, href: full, title: title, number: num, order: out.length });
  }
  return out;
}

function firstDataHls(html) {
  var m = /\bdata-hls\s*=\s*["']([^"']+)["']/i.exec(html);
  if (m) return decodeEntities(m[1]);
  var u = /https?:\/\/[^\s"'<>\\]+\.(?:m3u8|mp4)(?:\?[^\s"'<>\\]*)?/i.exec(html);
  return u ? decodeEntities(u[0]) : '';
}

function previewToken(referer) {
  var cached = cache.get(PREVIEW_CACHE_KEY);
  if (cached) {
    try {
      var saved = JSON.parse(cached);
      if (saved && saved.token && saved.expires > Date.now() + 15000) return saved.token;
    } catch (e) {}
  }
  var h = headersFor(referer);
  h['Accept'] = 'application/json';
  h['Origin'] = SITE_BASE;
  var r;
  try {
    r = http.request({ method: 'GET', url: SITE_BASE + '/api/preview-token', headers: h, timeoutMs: 10000 });
  } catch (e) {
    return '';
  }
  if (!r || r.status !== 200) return '';
  var data;
  try { data = JSON.parse(r.body || '{}'); } catch (e) { return ''; }
  if (!data || data.ok !== true || typeof data.token !== 'string' || !data.token) return '';
  if (!/^[^\s\r\n\t]{1,4096}$/.test(data.token)) return '';
  var now = Date.now();
  var expires = now + 30000;
  if (typeof data.expires_at === 'number' && data.expires_at > 0) expires = data.expires_at * 1000;
  else if (typeof data.expires_in === 'number' && data.expires_in > 0) expires = now + Math.min(data.expires_in, 1800) * 1000;
  if (expires <= now) return '';
  cache.set(PREVIEW_CACHE_KEY, JSON.stringify({ token: data.token, expires: expires }), 0);
  return data.token;
}

defineSource({
  categories: function () {
    var html = loadHtml(SITE_BASE + '/videos', SITE_BASE + '/');
    var out = [];
    var seen = {};
    var re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = re.exec(html)) !== null) {
      var href = attr('<a ' + m[1] + '>', 'href');
      if (!href) continue;
      var clean = href.replace(/^https?:\/\/[^\/]+/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
      if (clean && clean !== '/videos') continue;
      var cm = /[?&]category=([^&#]+)/.exec(href);
      if (!cm) continue;
      var id = decodeEntities(cm[1]);
      if (!/^\d{1,12}$/.test(id) || toInt(id, 0) <= 0) continue;
      var name = cleanText(m[2]);
      if (!name || name.length > 24 || seen[id]) continue;
      seen[id] = true;
      out.push({ id: id, name: name });
    }
    if (!out.length) throw SourceError('parse_error', '黄果视频分类解析失败');
    return out;
  },

  list: function (params) {
    var page = pageNumber(params);
    var category = trimText(String((params && params.category) || ''));
    if (category && !/^\d{1,12}$/.test(category)) throw SourceError('unsupported', '黄果视频分类无效');
    var url = SITE_BASE + '/videos?page=' + page;
    if (category) url += '&category=' + encodeURIComponent(category);
    var items = parseDramaList(loadHtml(url, SITE_BASE + '/'));
    return pageResult(items, page);
  },

  search: function (params) {
    var page = pageNumber(params);
    var q = trimText(String((params && params.query) || ''));
    if (!q) return { items: [], page: page, totalPages: 0, hasMore: false };
    if (q.length > 80) q = q.slice(0, 80);
    var url = SITE_BASE + '/search?keyword=' + encodeURIComponent(q);
    var items = parseDramaList(loadHtml(url, SITE_BASE + '/'));
    return pageResult(items, page);
  },

  detail: function (params) {
    var info = normalizeKey(params && params.id);
    var pageUrl = SITE_BASE + '/' + info.key;
    var html = loadHtml(pageUrl, SITE_BASE + '/');
    var title = pageHeading(html);
    if (!title) title = '短剧';
    var drama = {
      dramaId: info.key,
      title: title,
      category: info.kind,
      categoryName: info.kind === 'series' ? '剧集' : '视频'
    };
    var cover = extractMeta(html, 'og:image');
    if (cover) drama.cover = resolveLink(cover);
    var desc = extractMeta(html, 'description') || extractMeta(html, 'og:description');
    if (desc) drama.description = desc;
    var tags = pageTags(html);
    if (tags.length) drama.tags = tags;
    var badge = pageBadge(html);
    if (badge) drama.badge = badge;

    var chapters = [];
    if (info.kind === 'video') {
      chapters.push({ id: info.key, title: title, number: 1, pageUrl: pageUrl });
    } else {
      var eps = episodeLinks(html, pageUrl);
      if (eps.length) {
        var numbered = true;
        var used = {};
        for (var i = 0; i < eps.length; i++) {
          if (!eps[i].number || used[eps[i].number]) numbered = false;
          else used[eps[i].number] = true;
        }
        var sorted = eps.slice(0);
        sorted.sort(function (a, b) {
          var an = numbered ? a.number : a.order;
          var bn = numbered ? b.number : b.order;
          return an - bn || a.order - b.order;
        });
        for (var j = 0; j < sorted.length; j++) {
          var ep = sorted[j];
          var num = numbered ? ep.number : j + 1;
          var epTitle = ep.title;
          if (!epTitle || epTitle.length > 40 || /[。！？\n]/.test(epTitle)) epTitle = '第' + num + '集';
          chapters.push({
            id: info.key + ':video/' + ep.code,
            title: epTitle,
            number: num,
            pageUrl: ep.href
          });
        }
      }
    }
    if (!chapters.length && firstDataHls(html)) {
      chapters.push({ id: info.key + ':ep:1', title: title, number: 1, pageUrl: pageUrl });
    }
    if (!chapters.length) throw SourceError('parse_error', '黄果视频详情未找到剧集列表');
    if (!drama.episodes && chapters.length) drama.episodes = chapters.length;
    return { drama: drama, chapters: chapters };
  },

  resolve: function (params) {
    var chapter = (params && params.chapter) || {};
    var drama = (params && params.drama) || {};
    var pageUrl = trimText(String(chapter.pageUrl || ''));
    if (!/^https?:\/\//i.test(pageUrl)) {
      var key = '';
      if (chapter.id) {
        var cid = String(chapter.id);
        var idx = cid.indexOf(':video/');
        if (idx >= 0) key = cid.slice(idx + 1);
        else if (cid.indexOf('/') >= 0) key = cid;
      }
      if (!key && drama.dramaId) key = String(drama.dramaId);
      if (key) {
        try {
          var info = normalizeKey(key);
          var code = info.kind === 'video' ? info.code : '';
          if (code) pageUrl = SITE_BASE + '/video/' + code;
        } catch (e) {}
      }
    }
    if (!/^https?:\/\//i.test(pageUrl)) throw SourceError('not_found', '缺少可解析的剧集播放页');
    var html = loadHtml(pageUrl, SITE_BASE + '/');
    var raw = firstDataHls(html);
    if (!raw) throw SourceError('parse_error', '黄果视频播放页未找到 m3u8/mp4 地址');
    var url = joinURL(pageUrl, raw);
    if (!/^https?:\/\//i.test(url)) throw SourceError('parse_error', '黄果视频播放地址无效');
    var headers = { 'Referer': pageUrl, 'User-Agent': UA };
    var token = previewToken(pageUrl);
    var result = { url: url, headers: headers };
    if (token) {
      headers['X-Preview-Token'] = token;
    } else {
      result.warning = '未获取到播放凭证，若无法播放请稍后重试';
    }
    if (/\.m3u8(?:[?#]|$)/i.test(url)) result.format = 'hls';
    else if (/\.mp4(?:[?#]|$)/i.test(url)) result.format = 'mp4';
    return result;
  }
});
