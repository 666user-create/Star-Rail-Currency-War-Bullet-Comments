"""应用装配：把各模块按计划 4.1 串起来。

本文件只做装配与数据流，不承载核心逻辑；真实捕获/识别/渲染在 M0/M1 接入。
导入本模块不依赖 OpenCV/OCR/Qt，便于离线测试。
"""

from __future__ import annotations

import time
from pathlib import Path
from typing import Any

from .config.settings import Settings
from .events.bus import EventBus
from .models.danmaku import Danmaku
from .models.enums import DanmakuLayer, Priority
from .models.events import GameEvent
from .overlay.scheduler import DanmakuScheduler
from .rules.engine import RuleEngine
from .rules.loader import load_ruleset
from .telemetry.logger import JsonlLogger


class DanmakuApp:
    """弹幕应用的核心装配。

    数据流：Frame → GameEvent → EventBus → RuleEngine → DanmakuScheduler → active()。
    LLM 层在 ``handle_event`` 中以可选、非阻塞方式参与，缺失时自动跳过。
    """

    def __init__(
        self,
        settings: Settings | None = None,
        ruleset: Any | None = None,
        logger: JsonlLogger | None = None,
    ) -> None:
        self.settings = settings or Settings()
        self.ruleset = ruleset if ruleset is not None else load_ruleset(self.settings.rules_path)
        self.engine = RuleEngine(self.ruleset)
        self.bus = EventBus()
        self.scheduler = DanmakuScheduler()
        self.logger = logger or JsonlLogger(Path(self.settings.telemetry_dir) / "danmaku.jsonl")
        self.llm: Any = None
        self._last_llm_ns = 0

    def attach_llm(self, provider: Any) -> None:
        """挂载 LLM Provider（可选）。"""
        self.llm = provider

    def handle_event(self, event: GameEvent, now_ns: int | None = None) -> list[Danmaku]:
        """处理一个事件：规则层同步产出，LLM 层按需补充（骨架阶段不实际联网）。"""
        now = event.ts_ns if now_ns is None else now_ns
        produced: list[Danmaku] = []

        for danmaku in self.engine.match(event, now):
            if self.scheduler.submit(danmaku, now):
                produced.append(danmaku)

        # LLM 层骨架：仅记录触发，不阻塞规则层；真实实现见 M3。
        if self.llm is not None and self.settings.llm.enabled:
            if now - self._last_llm_ns >= 10_000_000_000:
                self._last_llm_ns = now
                self._log("llm.request", event, now)

        self._log("event.handled", event, now, produced)
        return produced

    def tick(self, now_ns: int | None = None) -> int:
        """驱动调度器清理过期弹幕，返回清理数量。"""
        return self.scheduler.tick(now_ns if now_ns is not None else time.perf_counter_ns())

    def active(self) -> list[Danmaku]:
        return self.scheduler.active()

    def reload_rules(self, ruleset: Any) -> None:
        self.ruleset = ruleset
        self.engine.reload(ruleset)
        self._log("rules.reloaded", {"version": getattr(ruleset, "version", 1)})

    def _log(self, kind: str, event: GameEvent | dict | None, now_ns: int | None = None,
             produced: list[Danmaku] | None = None) -> None:
        record: dict[str, Any] = {"kind": kind}
        if isinstance(event, GameEvent):
            record["event_id"] = event.event_id
            record["type"] = event.type
            record["screen"] = event.screen
            record["confidence"] = event.confidence
            record["ts_ns"] = event.ts_ns
        elif isinstance(event, dict):
            record.update({k: v for k, v in event.items() if k != "ts_ns"})
            if now_ns is not None:
                record["ts_ns"] = now_ns
        if now_ns is not None and "ts_ns" not in record:
            record["now_ns"] = now_ns
        if produced:
            record["danmaku"] = [
                {"text": d.text, "priority": d.priority.value, "layer": d.layer.value}
                for d in produced
            ]
        self.logger.log(record)


__all__ = ["DanmakuApp"]
