"""M0 捕获探针：定位星铁窗口，测捕获 fps / 延迟。

骨架阶段只做环境自检；``windows-capture`` 接入后由 M0 补全真实捕获。

    python scripts/capture_probe.py --seconds 30 --out samples/raw
"""

from __future__ import annotations

import argparse
import sys


def probe_environment() -> dict[str, object]:
    """检查捕获相关依赖是否就绪。"""
    result: dict[str, object] = {"windows": "unknown", "capture_lib": None}
    try:
        import platform

        result["windows"] = platform.system()
    except Exception:  # pragma: no cover
        pass
    try:
        import windows_capture  # noqa: F401

        result["capture_lib"] = "windows-capture"
    except ImportError:
        result["capture_lib"] = None
    return result


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="M0 捕获探针（骨架）")
    parser.add_argument("--seconds", type=int, default=30)
    parser.add_argument("--out", default="samples/raw")
    args = parser.parse_args(argv)

    env = probe_environment()
    print("[capture_probe] 环境检查：")
    for key, value in env.items():
        print(f"  {key}: {value}")

    if env["capture_lib"] is None:
        print(
            "[capture_probe] 未安装 windows-capture，进入 M0 时先建环境并安装：\n"
            "  python -m venv .venv\n"
            "  .\\.venv\\Scripts\\python.exe -m pip install -e \".[capture,vision]\"",
            file=sys.stderr,
        )
        return 0

    print("[capture_probe] windows-capture 已就绪，M0 接入真实捕获（骨架未实现）。")
    print(f"[capture_probe] 计划采集 {args.seconds}s，输出目录 {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
