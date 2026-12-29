# 红果发现页换批状态机（模块 1.3.0）

本设计只存在于 `modules/public/hongguo/main.js`，不新增协议字段，不修改摘要签名格式；旧版 1.0.5 客户端按原方式调用 `list({category, page})` 即可继续使用。

## 目标

- 分类列表（真人剧 / 漫剧 / AI剧）：每次 `page=1`（首次、切分类、刷新、重新进入）生成新的随机页序并换一批；连续翻页不重复。
- 「全部」（`category` 为空）：混合三个分类，按 8/8/8 轮流取条目，每 app 页最多 24 条；每次 `page=1` 重开一批，三个分类的起始页都与上一批不同（站点页数 > 1 时）。
- 排行榜不参与换批，严格按官方排名顺序。
- 不抛解析异常：缓存损坏、过期、缺字段都自动重建；上游网络/结构错误按既有 `SourceError` 抛出，且不破坏已保存状态。

## 缓存键与结构（`cache.get/set`，随模块 `state.json` 持久化）

- 分类键：`hg.b1.cat.<categoryId>`。
- 全部键：`hg.b1.all`。
- 所有缓存 JSON 带 `v: 1`；读取时校验版本、类型与字段，失败返回 `null` 后走首次加载流程。
- 元数据保留在状态中（不设 TTL），`updatedAt` 超过 24h 只在下一次 `page=1` 时用实际响应中的 `pagination.totalPages/total/pageSize` 校正。

### 分类状态

```json
{
  "v": 1,
  "order": [2, 1],
  "pos": 1,
  "totalPages": 2,
  "total": 48,
  "pageSize": 24,
  "lastFirst": 2,
  "updatedAt": 0
}
```

- `order`：1..totalPages 的无重复随机排列。
- `pos`：已服务到的页序位置（`order[pos]` 是下一张未取的上游页）。
- `lastFirst`：上一批的首页上游页码；新页序首元素在 `totalPages > 1` 时必须不等于它。

### 全部状态

```json
{
  "v": 1,
  "batchId": "<randomHex>",
  "meta": {
    "short_play": { "totalPages": 34, "total": 800, "pageSize": 24, "lastFirst": 2 }
  },
  "genres": {
    "short_play": { "order": [2, 17, 1], "pos": 1, "buffer": [] },
    "comic_series": { "order": [5, 3, 1], "pos": 1, "buffer": [] },
    "ai_series": { "order": [1, 2], "pos": 0, "buffer": [] }
  },
  "seen": { "<dramaId>": true }
}
```

- `meta` 跨批次保留，记录每类上一次的 `lastFirst` 与站点页数；某一类本次初始化失败时保留旧 `meta`。
- `genres.<id>.order/pos/buffer` 为当前批次状态；`buffer` 保存已取回但未输出的条目（保持原有顺序）。
- `seen` 为当前批次已输出的 ID，防止跨页/刷新批次内重复；`page=1` 重开时清空。

## 随机页序

- 种子来自 `crypto.randomHex(8)`，回退 `Date.now()`；使用 FNV 哈希 + LCG 的 Fisher–Yates 洗牌（goja 中不依赖 `Math.random`）。
- 首次（无元数据）：先请求上游 `page=1` 获得 `totalPages` 与条目，页序固定 `[1, ...shuffle(2..N)]`，`lastFirst = 1`。
- 后续新批：用缓存的 `totalPages` 洗牌；若 `order[0] === lastFirst && N > 1`，与 `order[1]` 交换，保证首屏不同。
- 若实际响应给出的 `totalPages` 与缓存不一致，以响应为准重建页序；已取到的首页仍作为首元素。

## 分类 `list` 流程

1. `page === 1`：
   - 读状态；首次则请求上游 page 1 建序；
   - 非首次则按上述规则生成新页序，请求 `order[0]`；
   - 成功后替换保存 `{order, pos:1, totalPages, total, pageSize, lastFirst:order[0], updatedAt}` 并返回该页条目（`totalPages` 为站点页数，`hasMore = totalPages > 1`）。
   - 请求失败：不写入新状态，抛出原错误（旧状态保留，重试仍可换批）。
2. `page > 1`：
   - 读状态；若缺失/损坏，请求上游 page 1 重建元数据并生成 `[1, ...]` 页序（再按请求页继续，不抛异常）；
   - 若 `page - 1 >= order.length`：返回空列表、`totalPages` 原值、`hasMore:false`；
   - 否则请求 `order[page - 1]`；位置前进时保存 `pos = max(pos, page)`；`hasMore = page < order.length`。
   - 旧客户端/旧刷新序列（page=1 → page=2 → page=3 …，到末页后回绕 page=1）逐步消费同一批页序；请求回绕 page=1 时直接进入新批。

## 全部 `list` 流程

1. `page === 1`（新批）：
   - 清空 `seen` 与各类 `buffer`，生成新 `batchId`；
   - 依次初始化三个分类：沿用 `meta.lastFirst` 生成新页序并请求 `order[0]`（首次为 page 1）；将响应条目装入 `buffer`，`pos=1`，更新该类 `meta.lastFirst/totalPages/total`；某一类请求失败则跳过该类（保留旧 `meta`），三类都失败时抛出最后一个错误，不保存新批状态；
   - 按 8/8/8 回合轮流从缓冲取条目，填满 24 条；不足 24 时按需为缓冲空且仍有未取页面的分类请求下一张 `order[pos]`（最多补齐到 24 条或全部耗尽）；
   - 输出条目的 `category` 来自其真实分类；保存状态并返回 `page=1`、`totalPages = max(1, ceil(sum(total)/24))`、`hasMore = 仍有缓冲或未取页序`。
2. `page > 1`：
   - 读取状态；缺失/损坏时自动按 `page=1` 重建一批（返回当前请求页号，不抛异常）；
   - 复用上一批缓冲与页序，按同样 8/8/8 回合取满 24 条；仅在缓冲为空时请求该分类的下一张未取页面（平均每 3 个 app 页约 3 次上游请求，即约 1 次/页）；
   - 每取出一张上游页面，过滤 `seen` 内与缓冲内重复的 ID；返回条目写入 `seen`；
   - 若输出为空且没有任何缓冲/未取页序：`hasMore=false`、`totalPages` 保持估算值、返回空列表。
   - 上游请求失败：在克隆状态上操作失败时不保存，直接抛错，旧状态可供重试。

## 排行榜与搜索

- `hgRankings` 完全保持现状：官方排名、排序、`rank`、`metric` 不变。
- `hgSearch` 保持现状（单页）。

## 旧客户端兼容

- 协议保持不变：`category`、`page`、`query`、`board` 参数，返回 `{items, page, totalPages, hasMore}`（排行榜结构不变）。
- 旧 1.0.5 的 Android `recentRecommendations/newBatch` 与桌面 `home/newBatch` 逻辑可能请求：
  - 首屏 `page=1` → 模块返回 `totalPages=N`；
  - 刷新时请求 `page=2`/`page+1` → 模块作为同一批的下一页返回（内容与首屏无重复）；
  - 末页后再刷新回绕 `page=1` → 新批次。
- 新版客户端统一 `page=1` 刷新，模块每次 `page=1` 必换新批。
- `force` 等客户端附加字段模块不读取、不依赖。

## 测试矩阵（step 2 实现并验证）

- 分类：首次 page1 = 基准页；第二次 page=1 换到不同上游页（N=2 时到 page2）；第三次 page=1 回到另一页；连续 page 1→2 不重复；耗尽后 `hasMore=false`。
- 全部：首屏包含三类且无重复；连续翻页无重复；刷新 page=1 后首批不同；全部耗尽 `hasMore=false`；单类初始化失败时其他类仍能返回（降级）。
- 排行榜：四个榜单存在、排名与热度不变、分页 rank offset 不变。
- 损坏缓存：写入非法 JSON/版本号后调用 list 不抛异常并重建。
- 旧客户端序列：page1 → page2 → 刷新 page2/回绕 page1 兼容。
