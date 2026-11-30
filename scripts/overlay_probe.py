"""M0 覆盖层探针：验证透明置顶、点击穿透、贴附误差。

骨架阶段只做环境自检；``PySide6`` 接入后由 M0 补全真实窗口。

    python scripts/overlay_probe.py
"""

from __future__ import annotations

import argparse
import sys


def probe_environment() -> dict[str, object]:
    result: dict[str, object] = {"qt": None}
    try:
        import PySide6  # noqa: F401

        result["qt"] = "PySide6"
    except ImportError:
        result["qt"] = None
    return result


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="M0 覆盖层探针（骨架）")
    parser.parse_args(argv)

    env = probe_environment()
    print("[overlay_probe] 环境检查：")
    for key, value in env.items():
        print(f"  {key}: {value}")

    if env["qt"] is None:
        print(
            "[overlay_probe] 未安装 PySide6，进入 M0 时先建环境并安装：\n"
            "  python -m venv .venv\n"
            "  .\\.venv\\Scripts\\python.exe -m pip install -e \".[overlay]\"",
            file=sys.stderr,
        )
        return 0

    print("[overlay_probe] PySide6 已就绪，M0 接入真实覆盖层（骨架未实现）。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
