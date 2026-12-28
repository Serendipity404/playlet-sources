#!/usr/bin/env python3
"""Run every Playlet source fixture offline using the existing Node harness."""
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main() -> None:
    modules = sorted((ROOT / "modules").glob("*/*/manifest.json"))
    fixtures = ROOT / "tests/fixtures"
    ids = {manifest.parent.name for manifest in modules}
    if len(ids) != len(modules) or not ids or ids != {f.stem for f in fixtures.glob("*.json")}:
        raise SystemExit("站源与测试样例必须一一对应")
    failures = []
    for manifest in modules:
        module = manifest.parent
        fixture = fixtures / f"{module.name}.json"
        print(f"→ {module.name}", flush=True)
        if not json.loads(fixture.read_text(encoding="utf-8")).get("tests"):
            failures.append(module.name)
            continue
        result = subprocess.run(["node", "tests/harness.mjs", str(module), str(fixture)], cwd=ROOT, check=False)
        if result.returncode:
            failures.append(module.name)
    if failures:
        raise SystemExit(f"测试失败或样例为空 {', '.join(failures)}")
    print(f"已通过 {len(ids)} 个站源的离线测试")


if __name__ == "__main__":
    main()
