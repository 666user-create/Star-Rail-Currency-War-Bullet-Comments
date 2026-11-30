"""捕获层接口：帧源抽象。

M0 在此接入 WGC（``windows-capture``）或 dxcam；骨架阶段只提供接口，
不引入重依赖。
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any

from ..models.frames import Frame


class FrameSource(ABC):
    """帧源：按窗口/屏幕取帧。"""

    @abstractmethod
    def open(self, *, title: str, class_name: str) -> Any:
        """定位并打开目标窗口，返回内部句柄。"""

    @abstractmethod
    def capture(self) -> Frame | None:
        """取一帧；失败或窗口失效返回 ``None``。"""

    def close(self) -> None:
        """释放资源（默认无操作）。"""


__all__ = ["FrameSource"]
