"""帧对象：捕获链路的统一数据载体。"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass(slots=True)
class Frame:
    """一帧捕获画面。

    ``image`` 保留为 ``Any``，避免在骨架层引入 opencv 等重依赖；
    真实实现里是 BGR ``numpy.ndarray``。
    """

    seq: int
    ts_ns: int
    width: int
    height: int
    image: Any = None
    client_rect: tuple[int, int, int, int] = (0, 0, 0, 0)
    dpi: tuple[float, float] = (96.0, 96.0)
    source: str = "capture"

    @property
    def ts_s(self) -> float:
        """时间戳（秒）。"""
        return self.ts_ns / 1_000_000_000

    @property
    def is_valid(self) -> bool:
        return self.image is not None and self.width > 0 and self.height > 0


__all__ = ["Frame"]
