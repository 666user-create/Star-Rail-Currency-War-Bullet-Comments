"""LLM 层接口：Provider 抽象。

规则层离线可用，LLM 层可选、异步、可降级。M3 在此接入 OpenAI 兼容接口。
"""

from __future__ import annotations

from abc import ABC, abstractmethod


class LLMProvider(ABC):
    """大模型补全接口。"""

    @abstractmethod
    def complete(self, context: dict, *, timeout_s: float) -> str:
        """返回一条弹幕文本；失败应抛异常，由调用方决定降级。"""


class NullLLMProvider(LLMProvider):
    """占位实现：始终返回空串，表示不产出 LLM 弹幕。"""

    def complete(self, context: dict, *, timeout_s: float) -> str:
        return ""


__all__ = ["LLMProvider", "NullLLMProvider"]
