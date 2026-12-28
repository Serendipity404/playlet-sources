#!/usr/bin/env python3
"""Verify a checkout without rebuilding, signing or modifying published files."""
from __future__ import annotations

import base64
import json
import subprocess
import tempfile
from pathlib import Path

from build_catalog import CATALOGS, build_catalogs, sha256

PUBLIC_KEY = "Zb7jgKVUVnEd/UYwetSTBrUsDYVewV2L3G2zveuiMtc="


def verify_envelope(channel: str, data: bytes, expected: bytes) -> None:
    try:
        envelope = json.loads(data)
        if not isinstance(envelope, dict) or set(envelope) != {"payload", "signature"}:
            raise ValueError("应仅包含 payload 和 signature")
        payload = base64.b64decode(envelope["payload"], validate=True)
        signature = base64.b64decode(envelope["signature"], validate=True)
        if len(signature) != 64:
            raise ValueError("Ed25519 签名长度错误")
    except (ValueError, TypeError) as exc:
        raise SystemExit(f"{channel}: 签名封装无效，{exc}") from exc
    with tempfile.TemporaryDirectory() as tmp:
        key, message, sig = (Path(tmp) / name for name in ("public.der", "payload", "signature"))
        # RFC 8410 SubjectPublicKeyInfo prefix for the 32-byte Ed25519 public key.
        key.write_bytes(bytes.fromhex("302a300506032b6570032100") + base64.b64decode(PUBLIC_KEY))
        message.write_bytes(payload)
        sig.write_bytes(signature)
        proc = subprocess.run(
            ["openssl", "pkeyutl", "-verify", "-rawin", "-pubin", "-keyform", "DER",
             "-inkey", str(key), "-in", str(message), "-sigfile", str(sig)],
            stdout=subprocess.DEVNULL, check=False,
        )
        if proc.returncode:
            raise SystemExit(f"{channel}: Ed25519 签名验证失败")
    if payload != expected:
        raise SystemExit(f"{channel}: 签名内容与当前模块、文件摘要或发布元数据不一致")


def verify_sources(sources: dict[str, bytes]) -> None:
    base = CATALOGS / "sources"
    expected = set(sources) | {name.rsplit("/", 1)[0] for name in sources}
    found = {p.relative_to(CATALOGS).as_posix() for p in base.rglob("*")}
    if base.is_symlink() or found != expected:
        raise SystemExit(f"catalogs/sources 目录异常，文件差异 {sorted(found ^ expected)}")
    for name in expected:
        file = CATALOGS / name
        if file.is_symlink() or (name in sources and (not file.is_file() or file.read_bytes() != sources[name])):
            raise SystemExit(f"{name}: 发布副本与模块不一致")


def checksums(envelopes: dict[str, bytes], sources: dict[str, bytes]) -> bytes:
    files = {**envelopes, **sources}
    return "".join(f"{sha256(files[name])}  {name}\n" for name in sorted(files)).encode()


def main() -> None:
    payloads, sources = build_catalogs()
    envelopes = {}
    for channel, expected in payloads.items():
        name = f"{channel}.json"
        envelopes[name] = (CATALOGS / name).read_bytes()
        verify_envelope(channel, envelopes[name], expected)
        print(f"{channel}: 签名、清单和脚本摘要验证通过")
    verify_sources(sources)
    if (CATALOGS / "SHA256SUMS").read_bytes() != checksums(envelopes, sources):
        raise SystemExit("catalogs/SHA256SUMS 与发布内容不一致")
    print(f"已核对 {len(sources)} 个站源文件及 SHA256SUMS")


if __name__ == "__main__":
    main()
