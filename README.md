# Playlet 站源目录

Playlet 通过两个独立的签名目录分发站源。每个站源包含 `manifest.json` 和 `main.js`。客户端先验签，再按目录中的相对路径下载文件并核对摘要。

![Playlet 站源签名与热更新流程：模块仓库经构建和 Ed25519 签名后发布目录，客户端验签、核对摘要并原子替换，个人版解锁后安装限制级，家庭版只接受公开目录](docs/assets/catalog-flow.svg)

当前发布：目录 `updatedAt` 为 `2026-12-29T00:39:00Z`，公开目录 6 个站源，限制级目录 13 个站源。公开站源版本：`guipian 1.0.0`、`hanxiaoquan 1.0.2`、`hongguo 1.1.0`、`ikanbot 1.0.0`、`sorani 1.0.1`、`taiquan 1.0.1`。

签名目录随仓库 `main` 分支热更新，历史版本与对应目录快照见 [Releases](https://github.com/Serendipity404/playlet-sources/releases)。

| 频道 | 目录入口 | 范围 |
| --- | --- | --- |
| 公开 | [catalogs/public.json](catalogs/public.json) | 默认提供 6 个站源，分别为 guipian、hanxiaoquan、hongguo、ikanbot、sorani、taiquan |
| 限制级 | [catalogs/adult.json](catalogs/adult.json) | 13 个站源，均标记 `adult: true`。默认不内置，仅限个人构建在本地解锁后安装 |

## 本地验证

在仓库根目录使用 Python 3.10 及以上版本、Node.js 22 及以上版本和 OpenSSL 3。无需安装第三方 Python 或 npm 包，也无需私钥。

```sh
python3 scripts/verify_catalog.py
python3 tests/run_fixtures.py
```

第一条命令使用固定的 Ed25519 公钥检查两个目录，按 `modules/` 与 [发布元数据](spec/release.json) 重算签名内容，核对所有文件副本和 `catalogs/SHA256SUMS`。第二条命令用 [测试工具](tests/harness.mjs) 运行全部 19 份离线样例，不访问站点。发布前同样执行这两项检查。离线样例通过不能证明站点当前可用。公开站源近期实测与 1.0.4 交付验收见 [tests/availability.md](tests/availability.md)。

## 修改站源与记录变更

1. 修改 `modules/<频道>/<id>/` 中的文件。遵循 [站源 API v1](spec/source-api-v1.md) 和 [清单规范](spec/manifest.schema.json)，保持目录名与 `id` 一致。变更站源时递增 `version`，同步更新 `tests/fixtures/<id>.json`。增删站源还需更新 `scripts/build_catalog.py` 的频道名单及上表。
2. 在该站源的 `CHANGELOG.md` 顶部记录版本、日期、修复内容和兼容性影响。构建会复制完整文件，并把去除首尾空白后的前 2000 个字符作为 `changelog` 写入签名目录。
3. 运行 `python3 tests/run_fixtures.py`。调试单个站源可用 `node tests/harness.mjs modules/public/guipian`。

## 构建、签名与发布

发布负责人将 `spec/release.json` 的 `updatedAt` 改为本次发布的 UTC 时间，格式为 `YYYY-MM-DDTHH:MM:SSZ`。同一批发布复用这个时间，构建不会读取系统时间。核对变更后，在可信的签名环境中执行以下命令。将示例路径替换为仓库外的 Ed25519 PKCS#8 PEM 私钥路径。

```sh
python3 scripts/build_catalog.py
PLAYLET_SIGNING_KEY=/secure/playlet.pem python3 scripts/sign_catalog.py
python3 scripts/verify_catalog.py
python3 tests/run_fixtures.py
(cd catalogs && sha256sum -c SHA256SUMS)
```

- 构建会重建 `catalogs/sources/`，清除旧副本，并输出 `build/*.payload.json`。请只编辑 `modules/` 下的原件。
- 签名脚本默认处理两个频道，先用预置公钥验签，再写入 `public.json`、`adult.json` 和 `SHA256SUMS`。仅支持 PEM 文件，勿将私钥内容写入环境变量、仓库、CI 或发布包。
- 检查通过后，将源文件、样例、发布元数据及整个 `catalogs/` 一同纳入发布版本。按版本创建标签，在发布说明中按频道汇总站源变更，并标明对应的 `updatedAt`。发布时保留 `catalogs/` 目录结构，整批切换，避免新旧文件混用。回滚时恢复同一版本的整套目录与副本。

## 签名格式

外层 JSON 仅含 `payload` 与 `signature`，均为标准 Base64 字符串。Ed25519 签名针对解码后的原始 `payload` 字节，验签前不能重新序列化 JSON。公钥为 `Zb7jgKVUVnEd/UYwetSTBrUsDYVewV2L3G2zveuiMtc=`。

[目录规范](spec/catalog.schema.json) 描述解码后的内容。`schemaVersion` 与 `apiVersion` 均为 `1`。每个 `entries` 条目保留完整清单字段，`path` 相对于目录入口，`sha256` 对应 `main.js`，`manifestSha256` 对应 `manifest.json`，均为文件原始字节的 SHA-256 小写十六进制摘要。`SHA256SUMS` 用于核对整套下载文件，不能替代公钥验签。

## 变更记录

- 目录 v1 新增频道、固定发布时间和清单摘要，保留显式的 `false` 值。发布流程增加离线验签、副本核对及全部站源样例检查。

许可证为 [MIT](LICENSE)。
