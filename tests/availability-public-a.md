# 公开站源可用性实测记录

日期：2026-12-29（本机联网环境，`tests/harness.mjs --live` 与核心动态库实测）

## 测试工具

- 离线 fixture：`node tests/harness.mjs modules/public/<id> tests/fixtures/<id>.json`，全部 19 个模块通过（6 公开 + 13 限制级，不访问网络）。
- 真实联网：`node tests/harness.mjs modules/public/<id> --live --noproxy`（或取消 HTTP_PROXY/HTTPS_PROXY）；harness 的 curl 适配器现会把二进制响应按 `responseType=base64` 返回，并支持 `resolve` 使用 fixture 的 `live.detailId` / `live.chapterId`。`--noproxy` 仅用于本地探测，应用内由代理路由配置决定。
- 离线通过不代表站点当前可用，以下为本次实测结论。

## hongguo（红果短剧）v1.1.0

- 端点：`https://hongguoduanju.com` 公开页降级；完整数据走 App 接口 `api5-normal-sinfonlineb.fqnovel.com`（设备注册 `log.snssdk.com`），播放资源经 `qznovelvod` 等动态域名（模块声明 `dynamicHosts` 并动态放行）。
- 结果：**可用**。categories、list、search 保持公开接口；detail 通过 App 接口返回完整剧集（实测《一品布衣5：入蜀篇》99 集，公开页仅 3 集）；resolve 由 App 多清晰度模型返回 1080/720/540/480/360 多档 CENC MP4 线路并随线路返回 `cencKey`；官网公开页仍作为注册/接口失败时的降级路径（此时仅预览集与 360P）；danmaku 分页取回有效弹幕。全片 CENC 解密经 ffmpeg 校验通过。
- 依赖：无需账号；设备号按模块缓存持久化，签名算法属公开接口协议的独立实现，不含上游脚本代码；接口字段变化时自动降级并在客户端提示可切换其他线路。

## taiquan（泰圈）v1.0.1

- 端点：`https://www.taiquan.tv` 等模块声明域名。
- 结果：**可用**。修复会话签名参数顺序与自定义 Base64 解码后，categories、list、search、detail、resolve 均通过实时请求；代码 4020「加密会话过期」不再出现。列表/搜索/详情解析成功，resolve 返回可播放 HLS/MP4 线路。

## hanxiaoquan（韩小圈）

- 端点：`https://www.jennyhow.com`。
- 结果：**基本可用**。categories、list、detail、resolve 实时通过；list 解析出剧集卡片，detail 返回标题/封面/简介/分集，resolve 返回 HLS 地址。search 站点先返回浏览器校验页（`idc_search_browser`），模块携带 Cookie 二次请求；本次实时搜索返回空列表，可能与站点限流/校验波动或关键词有关，失败时返回可读错误。fixture 全部通过。
- 备注：简介可能残留站点广告占位文字，模块已做基础清理。

## ikanbot（爱看机器人）v1.0.0

- 端点：`https://www.ikanbot.com`。
- 结果：**可用**。categories、list、search、detail、resolve 实时通过；列表与搜索解析正常，resolve 使用 `current_id` 末四位与 `e_token` 签名调用线路接口，返回多线路 HLS 与清晰度。

## sorani（青空）v1.0.0

- 端点：模块声明的青空站点域名。
- 结果：**部分可用**。categories、list 实时通过并解析番剧列表（如 `dramaId=4543`）；`detail` 依赖完整剧集 ID，本次 live 测试使用的 fixture `live.detailId` 已过期导致「剧集 ID 为空」，`search` 亦返回空；离线 fixture 覆盖 categories/list/search/detail/resolve 并通过。需要在客户端通过最新列表/详情页取有效 ID，部分资源可能需要登录（`account` 能力）。
- 后续：更新 fixture 的 live 样例并在可用网络下复测 detail/search。

## guipian（鬼片）v1.0.0

- 端点：`https://guipianwu.com` / `http://guipianwu.com`。
- 结果：**当前不可用**。HTTPS 握手被重置（TLS unexpected eof），HTTP 返回 502；模块 categories 为静态分类，list/search/detail 在线请求失败为 `network_error`，无法验证真实页面结构是否迁移。fixture 全部通过。站点恢复或迁移后需更新 hosts 与解析逻辑。

## 结论

6 个公开站源的离线样例均通过；实时探测中 hongguo、taiquan、ikanbot 完整可用，hanxiaoquan 除搜索波动外可用，sorani 需要有效 ID/可能登录，guipian 站点当前网络层不可达。限制级 13 个站源仅完成离线 fixture 与审核，未逐站做实时可用性承诺；其中部分站点可能受地区、验证码或 Cloudflare 影响。
