"""M1 离线回放：用标注样本评估识别准确率，不依赖游戏。

骨架阶段实现标签校验与统计骨架；识别接入后由 ``recognizer`` 填充真实判定。

    python scripts/replay.py --frames samples/event_choice --labels samples/event_choice/labels.json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import _path  # noqa: F401  未安装包时把 src 加入 sys.path


def load_labels(path: str | Path) -> list[dict]:
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if isinstance(data, dict):
        return data.get("frames", [])
    return data


def summarize(labels: list[dict]) -> dict[str, object]:
    """标签自检：统计帧数与每帧选项数，不依赖识别。"""
    total_options = 0
    for frame in labels:
        options = frame.get("options", [])
        total_options += len(options)
    return {
        "frames": len(labels),
        "total_options": total_options,
        "avg_options": round(total_options / len(labels), 3) if labels else 0.0,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="M1 回放评估（骨架）")
    parser.add_argument("--frames", default="samples/event_choice")
    parser.add_argument("--labels", default="samples/event_choice/labels.json")
    args = parser.parse_args(argv)

    labels_path = Path(args.labels)
    if not labels_path.exists():
        print(f"[replay] 未找到标签文件：{labels_path}", file=sys.stderr)
        print("[replay] 先按计划 6.2 采集并标注 30 帧样本。", file=sys.stderr)
        return 1

    labels = load_labels(labels_path)
    stats = summarize(labels)
    print(f"[replay] 帧目录：{args.frames}")
    print(f"[replay] 标签统计：{json.dumps(stats, ensure_ascii=False)}")
    print("[replay] 识别未接入（骨架），准确率/延迟指标在 M1 识别接入后产出。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
