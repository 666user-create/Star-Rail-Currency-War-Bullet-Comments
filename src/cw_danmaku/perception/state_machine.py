"""感知层状态机（计划 4.3）。

纯逻辑、可离线测试。识别实现（锚点/OCR）由 ``perception.recognizer`` 在
M1 接入；状态机只消费 ``PerceptionSignal``，不直接依赖 OpenCV/OCR。
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from ..models.enums import Screen, State


@dataclass(slots=True)
class PerceptionSignal:
    """一次界面判定结果。"""

    screen: Screen = Screen.UNKNOWN
    confidence: float = 0.0
    ts_ns: int = 0
    raw: dict[str, Any] = field(default_factory=dict)


class StateMachine:
    """界面状态机。

    - 进入界面要求**连续 2 帧**确认，避免动画/过场误判；
    - ``EVENT_CHOICE -> IN_GAME`` 需要连续 3 帧（选项卡消失确认）；
    - 连续 1.5s 低置信/未知进入 ``UNKNOWN``（静默，不发弹幕）；
    - 状态切换返回新状态，未切换返回 ``None``，便于调用方只处理变化。
    """

    DEFAULT_CONFIRM_FRAMES = 2
    EVENT_CHOICE_EXIT_FRAMES = 3
    UNKNOWN_HOLD_NS = 1_500_000_000

    def __init__(
        self,
        confirm_frames: int = DEFAULT_CONFIRM_FRAMES,
        low_confidence: float = 0.5,
    ) -> None:
        self.confirm_frames = confirm_frames
        self.low_confidence = low_confidence
        self.state = State.BOOT
        self._pending: State | None = None
        self._pending_count = 0
        self._unknown_since_ns: int | None = None
        self._last_change_ns = 0
        self.frames_seen = 0

    def on_window_found(self, now_ns: int) -> State | None:
        """捕获层发现游戏窗口：BOOT → WAIT_GAME。"""
        return self._transition(State.WAIT_GAME, now_ns)

    def on_client_stable(self, now_ns: int) -> State | None:
        """客户区稳定 1s：WAIT_GAME → IN_GAME。"""
        return self._transition(State.IN_GAME, now_ns)

    def feed(self, signal: PerceptionSignal, now_ns: int | None = None) -> State | None:
        """喂入一帧判定。"""
        now = signal.ts_ns if now_ns is None else now_ns
        self.frames_seen += 1

        target = self._target_for(signal)

        if target is None:
            # 低置信/未知：计时后进入 UNKNOWN（静默）。
            if self._unknown_since_ns is None:
                self._unknown_since_ns = now
            if self.state != State.UNKNOWN and now - self._unknown_since_ns >= self.UNKNOWN_HOLD_NS:
                return self._transition(State.UNKNOWN, now)
            return None

        self._unknown_since_ns = None

        if target == self.state:
            return None

        confirm = (
            self.EVENT_CHOICE_EXIT_FRAMES
            if target == State.IN_GAME and self.state == State.EVENT_CHOICE
            else self.confirm_frames
        )
        if self._pending == target:
            self._pending_count += 1
        else:
            self._pending = target
            self._pending_count = 1

        if self._pending_count >= confirm:
            return self._transition(target, now)
        return None

    def _target_for(self, signal: PerceptionSignal) -> State | None:
        if signal.screen == Screen.UNKNOWN or signal.confidence < self.low_confidence:
            return None
        mapping = {
            Screen.IN_GAME: State.IN_GAME,
            Screen.EVENT_CHOICE: State.EVENT_CHOICE,
            Screen.SHOP: State.SHOP,
            Screen.BATTLE: State.BATTLE,
            Screen.SETTLEMENT: State.SETTLEMENT,
        }
        return mapping.get(signal.screen)

    def _transition(self, target: State, now_ns: int) -> State | None:
        if self.state == target:
            return None
        self.state = target
        self._pending = None
        self._pending_count = 0
        self._unknown_since_ns = None
        self._last_change_ns = now_ns
        return target


__all__ = ["PerceptionSignal", "StateMachine"]
