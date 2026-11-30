"""零第三方依赖的轻量类型转换助手。

骨架层刻意不依赖 pydantic；配置与规则的解析统一走这里，
保证在无网络、未安装任何包的环境下也能运行与测试。
"""

from __future__ import annotations

from typing import Any


def as_int(value: Any, default: int = 0) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def as_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def as_bool(value: Any, default: bool = False) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return bool(value)
    if isinstance(value, str):
        low = value.strip().lower()
        if low in ("1", "true", "yes", "on"):
            return True
        if low in ("0", "false", "no", "off"):
            return False
    return default


def as_str(value: Any, default: str = "") -> str:
    return value if isinstance(value, str) else default


def as_tuple2_float(value: Any, default: tuple[float, float]) -> tuple[float, float]:
    if isinstance(value, (list, tuple)) and len(value) == 2:
        return (as_float(value[0], default[0]), as_float(value[1], default[1]))
    return default


__all__ = ["as_int", "as_float", "as_bool", "as_str", "as_tuple2_float"]
