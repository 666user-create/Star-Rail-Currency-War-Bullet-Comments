"""事件对象：识别结果向规则/LLM 层传递的统一载体。"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from .enums import EventSource


@dataclass(slots=True)
class Option:
    """事件选择界面里的一个选项。"""

    index: int
    title: str = ""
    description: str = ""
    numbers: dict[str, float] = field(default_factory=dict)
    confidence: float = 0.0

    def dedup_text(self) -> str:
        """用于去重键的文本部分：去空白、标题 + 描述。"""
        title = (self.title or "").strip().replace(" ", "")
        description = (self.description or "").strip().replace(" ", "")
        return f"{title}|{description}"

    def numbers_text(self) -> str:
        """稳定排序的数字字段文本。"""
        return ",".join(f"{k}={v}" for k, v in sorted(self.numbers.items()))


def _option_key(opt: Any) -> str:
    """把 Option 或等价 dict 归一成去重键片段。"""
    if isinstance(opt, Option):
        return f"{opt.index}:{opt.dedup_text()}:{opt.numbers_text()}"
    if isinstance(opt, dict):
        index = opt.get("index", "?")
        title = str(opt.get("title", "")).strip().replace(" ", "")
        description = str(opt.get("description", "")).strip().replace(" ", "")
        numbers = opt.get("numbers") or {}
        if isinstance(numbers, dict):
            nums = ",".join(f"{k}={v}" for k, v in sorted(numbers.items()))
        else:
            nums = str(numbers)
        return f"{index}:{title}|{description}:{nums}"
    return str(opt)


@dataclass(slots=True)
class GameEvent:
    """一个游戏事件。

    ``ts_ns`` 使用捕获链路统一时钟（``perf_counter_ns``），便于跨模块对齐延迟。
    """

    event_id: str
    type: str
    ts_ns: int
    screen: str
    payload: dict[str, Any] = field(default_factory=dict)
    confidence: float = 0.0
    source: EventSource | str = EventSource.OCR

    @property
    def options(self) -> list[Option]:
        """从 payload 中取出选项列表，兼容 ``option`` 单数与 ``options`` 复数。"""
        raw = self.payload.get("options", self.payload.get("option", []))
        if raw is None:
            return []
        result: list[Option] = []
        for item in raw:
            if isinstance(item, Option):
                result.append(item)
            elif isinstance(item, dict):
                result.append(
                    Option(
                        index=int(item.get("index", 0)),
                        title=str(item.get("title", "")),
                        description=str(item.get("description", "")),
                        numbers=dict(item.get("numbers") or {}),
                        confidence=float(item.get("confidence", 0.0)),
                    )
                )
        return result

    def dedup_key(self) -> str:
        """去重键：screen + option.index + normalized_title + numbers。"""
        parts: list[str] = [self.screen]
        raw = self.payload.get("options", self.payload.get("option"))
        if raw is None:
            return "|".join(parts)
        items = raw if isinstance(raw, list) else [raw]
        for opt in items:
            parts.append(_option_key(opt))
        return "|".join(parts)

    @classmethod
    def new(
        cls,
        *,
        type: str,
        screen: str,
        ts_ns: int,
        payload: dict[str, Any] | None = None,
        confidence: float = 0.0,
        source: EventSource | str = EventSource.OCR,
    ) -> "GameEvent":
        """便捷构造，``event_id`` 由 type + 去重键生成。"""
        event = cls(
            event_id="",
            type=type,
            ts_ns=ts_ns,
            screen=screen,
            payload=payload or {},
            confidence=confidence,
            source=source,
        )
        event.event_id = f"{event.type}:{event.dedup_key()}"
        return event


__all__ = ["Option", "GameEvent"]
