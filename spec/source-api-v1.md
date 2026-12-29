# Playlet 站源 API v1

每个站源目录包含 `manifest.json` 和 `main.js`。脚本在 Playlet 的 Go/JavaScript 沙箱中同步运行，无法直接使用文件系统、网络、定时器或 Node.js。所有请求必须通过宿主注入的 `http` 对象，且目标须符合 `manifest.hosts` 白名单。

## manifest.json

```json
{
  "id": "example",
  "name": "示例站源",
  "version": "1.0.0",
  "apiVersion": 1,
  "minAppVersion": "1.0.0",
  "adult": false,
  "continuousFeed": false,
  "description": "站源简介",
  "hosts": ["example.com", "*.example.com"],
  "capabilities": ["search"]
}
```

- `id` 全局唯一，须匹配 `[a-z0-9][a-z0-9-]{1,31}`。`version` 格式为 `主版本.次版本.修订号`，`apiVersion` 固定为 `1`。
- `hosts` 必填，包含 1 至 32 项。通配符仅允许出现在开头的 `*.` 中，`*.example.com` 同时匹配主域名和子域名。
- `capabilities` 为可选能力列表。`search` 表示支持搜索，`account` 表示提供账户界面并实现 `account`、`login`、`logout`。
- `dynamicHosts` 允许通过 `host.allowHost(pattern)` 添加运行时发现的域名。`danmaku` 要求 `resolve` 返回 `danmakuId` 且 `danmaku()` 返回弹幕列表。`continuousFeed` 要求清单中的同名字段为 `true`，客户端可启用滑动切剧。
- `adult` 必须是布尔值。公开站源位于 `modules/public/`。限制级站源位于 `modules/adult/`，标记为 `true`，不随默认公开快照分发。

## 入口

`main.js` 必须且只能调用一次 `defineSource({...})`。所有回调都要同步返回，不能返回 Promise。

| 回调 | 参数 | 返回值 |

| --- | --- | --- |
| `categories()` | `{}` | `[{id, name}]` or `{items:[...]}` |
| `list(params)` | `{category, page}` | `{items:[Drama], page, totalPages, hasMore}` |
| `rankings(params)` 可选 | `{board?, page?}` | 无 `board` 时为 `{boards:[{id, name}]}`，指定 `board` 时为 `{items:[{rank, drama:Drama, metric?}], totalPages?, hasMore?, warning?}` |
| `search(params)` | `{query, page}` | `{items:[Drama], page, totalPages, hasMore}` |
| `detail(params)` | `{id}` | `{drama: Drama, chapters: [Chapter], warning?}` |
| `resolve(params)` | `{drama, chapter, quality}` | `{url, headers?, format?, quality?, qualities?, routes?, cencKey?, danmakuId?, warning?}` |
| `danmaku(params)` | `{drama, chapter, durationMs?}` | `{items:[{timeMs, text, color?, mode?}]}` |
| `account()` | `{}` | `{loggedIn, label?, message?, fields?, image?}` |
| `login(params)` | `{...formFields}` | `{message?}` or account state |
| `logout()` | `{}` | `{message?}` |

榜单 `id` 在本站源内唯一。`rank` 是榜单中的绝对名次，`metric` 可显示原站提供的热度文字。剧目 ID 用字符串保留完整精度。旧版客户端可照常安装包含此回调的模块，并使用分类、搜索、详情和播放。

### Drama

```js
{
  dramaId: '123',          // 站源内唯一
  title: '剧名',
  episodes: 24,            // 可选
  description: '简介',      // 可选
  category: 'cat-id',      // 可选
  categoryName: '分类名',   // 可选
  tags: ['悬疑'],           // 可选
  badge: '更新至 12 集',    // 可选
  cover: 'https://...'     // 可选封面地址
}
```

宿主会添加 `source` 和全局唯一的 `id`，格式为 `<source>:<dramaId>`。

### Chapter

```js
{ id: 'ep-1', title: '第 1 集', number: 1, pageUrl: 'https://...' }
```

`pageUrl` 可省略，供解析器从剧集页面提取播放信息。`id` 必须非空且稳定。

### resolve 返回值

- `url` 为可直接播放的 HTTP(S) 地址，支持 MP4 或 HLS。可选 `format` 为 `mp4` 或 `hls`，省略时由宿主探测。`headers` 指定媒体网关的请求头。
- `quality` 为当前清晰度数值，例如 360、540、720、1080。`qualities` 列出可选数值。多线路或多清晰度可提供 `routes`，格式为 `[{url, headers?, format?, quality?}]`，宿主优先选择匹配请求清晰度的线路。
- `cencKey` 可提供 AES-CTR 加密的 CENC MP4 所需的字节数组或 Base64 字符串。启用 `danmaku` 后必须提供非空的 `danmakuId`。可选 `warning` 用于显示“已切换备用线路”等提示。

## 宿主 API

所有宿主调用均同步执行。

### `http.request({method, url, headers, body, timeoutMs, responseType})`

返回 `{status, headers, body, url}` 或 `{code, error}`。SDK 遇到 `error` 时抛出 `SourceError`。响应上限为 8 MiB，请求体上限为 1 MiB，默认超时为 20 秒。只允许 HTTP(S)，禁止 URL 中携带凭据。域名须匹配白名单，或由具备 `dynamicHosts` 能力的站源调用 `host.allowHost()` 添加。

### 自动注入的 SDK 函数

- `getText(url, headers?, opts?)`, `getJSON(url, headers?, opts?)`,
  `postForm(url, form, headers?)`
- `decodeEntities(html)`, `stripTags(html)`, `cleanText(html)`,
  `joinURL(base, href)`, `absoluteURL(base, href)`, `attr(tag, name)`
- `firstMatch(text, re)`, `matchAll(text, re)`, `toInt(v, fallback?)`,
  `trimText(s)`, `dedupe(list, keyFn?)`, `pageOf(params, totalPages?)`

### 其他宿主对象

- `crypto`: `md5`, `sha1`, `sha256`, `hmac(alg, key, msg)`,
  `base64Encode`, `base64Decode`, `base64UrlEncode`, `base64UrlDecode`,
  `aesEncrypt`, `aesDecrypt`, `rsaEncrypt`, `randomHex`, `uuid`.
  字节安全的扩展原语（输入/输出用十六进制字符串表示原始字节，避免二进制串被 UTF-8 改写）：
  `md5Hex(hex)`, `sha256Hex(hex)`, `sha512Hex(hex)`, `sm3Hex(hex)` 返回小写十六进制摘要；
  `hexToUtf8(hex)`, `utf8ToHex(text)`, `base64ToHex(base64)`, `hexToBase64(hex)`；
  `aesCbcEncryptRawHex(keyHex, ivHex, dataHex)` 与 `aesCbcDecryptRawHex(keyHex, ivHex, dataHex)`
  执行无填充 AES-CBC（输入须为 16 字节倍数，非法输入返回空串）。
  新增原语不引入新的网络权限：请求仍须经 `http.request`、`manifest.hosts` 与 `dynamicHosts` 校验。
- `cookie.get(host)`, `cookie.set(host, value)`, `cookie.clear(host)`.
- `cache.get(key)`, `cache.set(key, value, ttlSeconds?)`, `cache.delete(key)`.
- `host.allowHost(pattern)`, `host.now()`, `host.log(...)`.

Cookie 和缓存保存在模块的 `state.json` 中，重启后仍有效。每类最多 128 条、2 MiB，可用于保存跨域名的登录状态。

## 错误处理

抛出 `SourceError(code, message)` 或 `new Error(message)`。客户端显示错误文本，并在收到 `auth_required` 时打开站源账户界面。

当站点返回人机验证或 Cloudflare 403 挑战页时，站源应抛出 `challenge_required`，不要把它当成空列表或解析失败。支持的客户端（1.0.6 及以上的个人版）会在详情、播放和站源管理页显示“验证官网”入口，打开独立 WebView 由用户完成验证。完成后的 Cookie 与 User-Agent 由宿主自动附加到该站源 `manifest.hosts` 白名单内的请求；验证会话仅保存在本机，不跨站源共享，用户可随时清除。旧版客户端会按普通错误展示提示，不影响站源加载和使用其他功能。

| 错误码 | 含义 |

| --- | --- |
| `network_error` | DNS、TCP、TLS、超时或代理故障 |
| `rate_limited` | HTTP 429 或站点要求降低频率 |
| `forbidden_host` | 域名未列入白名单 |
| `unsupported` | 未实现该回调或能力 |
| `parse_error` | 响应解析失败 |
| `auth_required` | 需要登录或登录已过期 |
| `challenge_required` | 站点要求人机验证，需在客户端打开站源官网 WebView 验证后重试 |
| `blocked` | 验证码、防火墙或地区限制 |
| `not_found` | 剧集或章节已下架 |
| `upstream_changed` | 站点页面或 API 已改变 |

## 安全限制

- 每次请求及重定向都检查目标域名。仅声明 `dynamicHosts` 后才能调用 `host.allowHost`。
- 清单上限为 64 KiB，脚本上限为 2 MiB。回调总时限为 20 秒，网络请求只能使用剩余时间。
- 禁止用 `eval` 执行远程代码。通过签名目录分发时，分别用 `sha256` 和 `manifestSha256` 核对 `main.js` 和 `manifest.json`。用户也可显式选择本地 ZIP 安装。
