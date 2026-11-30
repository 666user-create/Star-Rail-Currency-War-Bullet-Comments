"""共享枚举。"""

from __future__ import annotations

from enum import Enum


class Screen(str, Enum):
    """识别到的界面类型。"""

    UNKNOWN = "UNKNOWN"
    IN_GAME = "IN_GAME"
    EVENT_CHOICE = "EVENT_CHOICE"
    SHOP = "SHOP"
    BATTLE = "BATTLE"
    SETTLEMENT = "SETTLEMENT"


class Priority(str, Enum):
    """弹幕优先级。P0 最高，可抢占 P1/P2。"""

    P0 = "P0"
    P1 = "P1"
    P2 = "P2"


class DanmakuLayer(str, Enum):
    """弹幕来源层。"""

    FORMULA = "formula"  # 本地规则/模板，同步、离线、<10ms
    LLM = "llm"  # 大模型，异步、节流
    AMBIENT = "ambient"  # 本地素材库，空闲低频轮播


class EventSource(str, Enum):
    """事件来源。"""

    OCR = "ocr"
    TEMPLATE = "template"
    RULE = "rule"
    LLM = "llm"
    AMBIENT = "ambient"


class State(str, Enum):
    """界面状态机状态。"""

    BOOT = "BOOT"
    WAIT_GAME = "WAIT_GAME"
    IN_GAME = "IN_GAME"
    EVENT_CHOICE = "EVENT_CHOICE"
    SHOP = "SHOP"
    BATTLE = "BATTLE"
    SETTLEMENT = "SETTLEMENT"
    UNKNOWN = "UNKNOWN"


__all__ = ["Screen", "Priority", "DanmakuLayer", "EventSource", "State"]
