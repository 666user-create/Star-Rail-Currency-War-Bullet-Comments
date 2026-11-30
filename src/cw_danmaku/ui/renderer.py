"""覆盖层渲染（Qt 骨架）。

真实实现（透明置顶、点击穿透、贴附窗口、车道绘制）在 M1/M2 接入。
骨架阶段仅提供接口与最小装配，导入不强制依赖 PySide6。
"""

from __future__ import annotations

from abc import ABC, abstractmethod

from ..config.settings import OverlaySettings
from ..models.danmaku import Danmaku


class Renderer(ABC):
    """把在屏弹幕画到覆盖层。"""

    @abstractmethod
    def show(self, danmakus: list[Danmaku], settings: OverlaySettings) -> None:
        """刷新一帧在屏弹幕。"""

    @abstractmethod
    def hide(self) -> None:
        """隐藏覆盖层。"""

    @abstractmethod
    def attach(self, client_rect: tuple[int, int, int, int], dpi: tuple[float, float]) -> None:
        """贴附到游戏客户区（物理像素）。"""


class NullRenderer(Renderer):
    """占位实现：记录状态，不创建窗口。"""

    def __init__(self) -> None:
        self.attached: tuple[tuple[int, int, int, int], tuple[float, float]] | None = None
        self.frames = 0

    def show(self, danmakus: list[Danmaku], settings: OverlaySettings) -> None:
        self.frames += 1
        self._last = [d.text for d in danmakus]

    def hide(self) -> None:
        self._last = []

    def attach(self, client_rect: tuple[int, int, int, int], dpi: tuple[float, float]) -> None:
        self.attached = (client_rect, dpi)


__all__ = ["Renderer", "NullRenderer"]
