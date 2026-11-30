"""弹幕对象。"""

from __future__ import annotations

from dataclasses import dataclass

from .enums import DanmakuLayer, Priority


@dataclass(slots=True)
class Danmaku:
    """一条待显示的弹幕。

    ``created_ns`` 使用捕获链路统一时钟（``perf_counter_ns``）。
    """

    text: str
    layer: DanmakuLayer = DanmakuLayer.FORMULA
    priority: Priority = Priority.P1
    ttl_ms: int = 5000
    created_ns: int = 0
    dedup_key: str = ""

    @property
    def expires_ns(self) -> int:
        """过期时刻（纳秒）。"""
        return self.created_ns + self.ttl_ms * 1_000_000

    def is_expired(self, now_ns: int) -> bool:
        return now_ns >= self.expires_ns


__all__ = ["Danmaku"]
