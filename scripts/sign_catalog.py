#!/usr/bin/env python3
"""Sign a checked build with an offline Ed25519 PKCS#8 PEM key."""
from __future__ import annotations

import argparse
import base64
import json
import os
import subprocess
import tempfile
from pathlib import Path

from build_catalog import CATALOGS, CHANNELS, ROOT, build_catalogs
from verify_catalog import checksums, verify_envelope, verify_sources


def sign_payload(key: Path, payload: bytes) -> bytes:
    with tempfile.TemporaryDirectory() as tmp:
        message = Path(tmp) / "payload"
        message.write_bytes(payload)
        signature = subprocess.run(
            ["openssl", "pkeyutl", "-sign", "-rawin", "-inkey", str(key),
             "-keyform", "PEM", "-in", str(message)],
            check=True, stdout=subprocess.PIPE,
        ).stdout
    envelope = {
        "payload": base64.b64encode(payload).decode("ascii"),
        "signature": base64.b64encode(signature).decode("ascii"),
    }
    return (json.dumps(envelope, indent=2) + "\n").encode()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--key", default=os.environ.get("PLAYLET_SIGNING_KEY"))
    parser.add_argument("channel", nargs="?", choices=(*CHANNELS, "all"), default="all")
    args = parser.parse_args()
    if not args.key:
        parser.error("设置 PLAYLET_SIGNING_KEY 或传入 --key 指定 Ed25519 PKCS#8 PEM 私钥路径")
    key = Path(args.key).expanduser()
    if not key.is_file():
        parser.error("找不到签名密钥")
    with key.open("rb") as stream:
        if stream.readline(64).strip() not in (b"-----BEGIN PRIVATE KEY-----", b"-----BEGIN ENCRYPTED PRIVATE KEY-----"):
            parser.error("仅支持 PKCS#8 PEM 私钥")
    payloads, sources = build_catalogs()
    verify_sources(sources)
    envelopes = {}
    for channel, payload in payloads.items():
        name = f"{channel}.json"
        if args.channel in (channel, "all"):
            built = ROOT / "build" / f"{channel}.payload.json"
            if not built.is_file() or built.read_bytes() != payload:
                raise SystemExit(f"{built.name} 缺失或过期，请先运行 scripts/build_catalog.py")
            envelopes[name] = sign_payload(key, payload)
        else:
            envelopes[name] = (CATALOGS / name).read_bytes()
        verify_envelope(channel, envelopes[name], payload)
    for name, data in envelopes.items():
        if args.channel == "all" or name == f"{args.channel}.json":
            (CATALOGS / name).write_bytes(data)
            print(f"已签名 {name}")
    (CATALOGS / "SHA256SUMS").write_bytes(checksums(envelopes, sources))


if __name__ == "__main__":
    main()
