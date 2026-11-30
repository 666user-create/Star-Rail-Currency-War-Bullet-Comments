"""感知层接口：锚点/OCR 识别的抽象。

M1 在此接入真实识别；骨架阶段只提供接口与默认占位实现。
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any

from ..config.profile import Profile
from ..models.frames import Frame
from ..models.events import GameEvent
from .state_machine import PerceptionSignal


class Recognizer(ABC):
    """把帧判成界面信号或事件。"""

    @abstractmethod
    def recognize(self, frame: Frame, profile: Profile) -> PerceptionSignal:
        """判定当前界面，返回信号（未知时 screen=UNKNOWN）。"""

    @abstractmethod
    def read_options(self, frame: Frame, profile: Profile) -> list[dict[str, Any]]:
        """读取事件选择界面的选项（标题/描述/数字/置信度）。"""

    def build_event(
        self,
        *,
        event_type: str,
        screen: str,
        ts_ns: int,
        options: list[dict[str, Any]],
        confidence: float,
    ) -> GameEvent:
        """把选项整理成 ``GameEvent``。"""
        from ..models.events import GameEvent

        return GameEvent.new(
            type=event_type,
            screen=screen,
            ts_ns=ts_ns,
            payload={"options": options} if options else {},
            confidence=confidence,
        )


__all__ = ["Recognizer"]
