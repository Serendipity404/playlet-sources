#!/usr/bin/env python3
"""Build reproducible Playlet catalog payloads and their downloadable files."""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import tempfile
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CATALOGS = ROOT / "catalogs"
CHANNELS = {
    "public": ("guipian", "hanxiaoquan", "hongguo", "ikanbot", "sorani", "taiquan"),
    "adult": ("beabox", "chaoliu", "dsd", "hanime1", "heitao", "huangdou", "huangguo-old",
              "huangguo-video", "huangguoai", "huangju", "jable", "jinguoduanju", "missav",
              "supjav", "yeguo"),
}


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def validate_manifest(meta: dict, module_id: str, channel: str) -> None:
    if not isinstance(meta, dict) or meta.get("id") != module_id:
        raise SystemExit(f"{module_id}: manifest id 与目录不一致")
    if meta.get("adult") is not (channel == "adult"):
        raise SystemExit(f"{module_id}: adult 必须是与频道匹配的布尔值")
    if type(meta.get("apiVersion")) is not int or meta["apiVersion"] != 1:
        raise SystemExit(f"{module_id}: apiVersion 必须为整数 1")
    if not isinstance(meta.get("name"), str) or not meta["name"].strip():
        raise SystemExit(f"{module_id}: 缺少站源名称")
    for field in ("version", "minAppVersion"):
        if field == "minAppVersion" and field not in meta:
            continue
        if not isinstance(meta.get(field), str) or not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", meta[field]):
            raise SystemExit(f"{module_id}: {field} 格式应为 x.y.z")
    hosts = meta.get("hosts")
    if not isinstance(hosts, list) or not 1 <= len(hosts) <= 32 or not all(
        isinstance(host, str) and 3 <= len(host) <= 253 for host in hosts
    ):
        raise SystemExit(f"{module_id}: hosts 无效")
    if meta.keys() & {"path", "sha256", "manifestSha256", "changelog"}:
        raise SystemExit(f"{module_id}: manifest 包含目录保留字段")


def build_catalogs() -> tuple[dict[str, bytes], dict[str, bytes]]:
    """Return the exact release bytes without touching the generated tree."""
    release = json.loads((ROOT / "spec/release.json").read_text(encoding="utf-8"))
    updated_at = release["updatedAt"]
    if datetime.strptime(updated_at, "%Y-%m-%dT%H:%M:%SZ").strftime("%Y-%m-%dT%H:%M:%SZ") != updated_at:
        raise SystemExit("updatedAt 应为 UTC 时间，如 2026-01-01T00:00:00Z")
    payloads, sources = {}, {}
    for channel, ids in CHANNELS.items():
        base = ROOT / "modules" / channel
        found = {p.name for p in base.iterdir() if p.is_dir()}
        if found != set(ids):
            raise SystemExit(f"{channel}: 站源列表与发布范围不符 {sorted(found ^ set(ids))}")
        entries = []
        for module_id in ids:
            module = base / module_id
            path = f"sources/{module_id}"
            manifest = (module / "manifest.json").read_bytes()
            script = (module / "main.js").read_bytes()
            if not script.strip() or len(script) > 2 * 1024 * 1024 or len(manifest) > 64 * 1024:
                raise SystemExit(f"{module_id}: 脚本为空或文件超出大小限制")
            meta = json.loads(manifest.decode("utf-8"))
            validate_manifest(meta, module_id, channel)
            entry = {**meta, "path": path, "sha256": sha256(script), "manifestSha256": sha256(manifest)}
            sources[f"{path}/manifest.json"] = manifest
            sources[f"{path}/main.js"] = script
            changelog = module / "CHANGELOG.md"
            if changelog.is_file():
                data = changelog.read_bytes()
                entry["changelog"] = data.decode("utf-8").strip()[:2000]
                sources[f"{path}/CHANGELOG.md"] = data
            entries.append(entry)
        payload = {
            "schemaVersion": 1, "apiVersion": 1, "updatedAt": updated_at, "channel": channel,
            "name": "Playlet 官方站源" if channel == "public" else "Playlet 限制级站源",
            "entries": entries,
        }
        payloads[channel] = (json.dumps(payload, ensure_ascii=False, indent=2, sort_keys=True) + "\n").encode()
    return payloads, sources


def main() -> None:
    payloads, sources = build_catalogs()
    CATALOGS.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=CATALOGS) as tmp:
        for name, data in sources.items():
            target = Path(tmp) / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        output = CATALOGS / "sources"
        if output.exists():
            shutil.rmtree(output)
        (Path(tmp) / "sources").rename(output)
    build = ROOT / "build"
    build.mkdir(exist_ok=True)
    for channel, payload in payloads.items():
        (build / f"{channel}.payload.json").write_bytes(payload)
        print(f"{channel}: {len(CHANNELS[channel])} 个站源 → build/{channel}.payload.json")


if __name__ == "__main__":
    main()
