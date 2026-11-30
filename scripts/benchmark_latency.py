"""M1 延迟基准：统计规则/调度层耗时。

骨架阶段用合成事件驱动 ``DanmakuApp``，不依赖游戏；识别/绘制接入后
补全 ``capture_ms`` / ``ocr_ms`` / ``paint_ms`` 各段。

    python scripts/benchmark_latency.py --triggers 20
"""

from __future__ import annotations

import argparse
import json
import time

import _path  # noqa: F401  未安装包时把 src 加入 sys.path

from cw_danmaku.app import DanmakuApp
from cw_danmaku.config.settings import Settings
from cw_danmaku.models.events import GameEvent
from cw_danmaku.telemetry.logger import JsonlLogger


def synth_event(now_ns: int) -> GameEvent:
    """构造一个稳定的 ``option.appeared`` 事件。"""
    return GameEvent.new(
        type="option.appeared",
        screen="EVENT_CHOICE",
        ts_ns=now_ns,
        payload={"index": 1, "title": "伤害增幅", "numbers": {"percent": 99}},
        confidence=0.95,
    )


def percentile(data: list[float], q: float) -> float:
    if not data:
        return 0.0
    ordered = sorted(data)
    idx = min(len(ordered) - 1, int(q * len(ordered)))
    return ordered[idx]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="M1 延迟基准（骨架）")
    parser.add_argument("--triggers", type=int, default=20)
    args = parser.parse_args(argv)

    # 骨架阶段不写日志文件，避免污染工作区。
    app = DanmakuApp(Settings(), logger=JsonlLogger(None))

    durations: list[float] = []
    for _ in range(args.triggers):
        now = time.perf_counter_ns()
        event = synth_event(now)
        start = time.perf_counter_ns()
        app.handle_event(event, now)
        durations.append((time.perf_counter_ns() - start) / 1_000_000)

    report = {
        "triggers": args.triggers,
        "rule_ms_p50": round(percentile(durations, 0.50), 3),
        "rule_ms_p95": round(percentile(durations, 0.95), 3),
        "rule_ms_max": round(max(durations), 3) if durations else 0.0,
        "note": "骨架：仅度量规则/调度层；捕获/OCR/绘制段待 M1 接入",
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
