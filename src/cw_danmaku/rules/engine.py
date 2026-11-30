"""规则引擎：纯函数匹配，不读文件、不发网络请求。"""

from __future__ import annotations

import re
from typing import Any

from ..models.danmaku import Danmaku
from ..models.enums import DanmakuLayer
from ..models.events import GameEvent
from .schema import Condition, RuleSet

_TEMPLATE_RE = re.compile(r"\{([^{}]+)\}")

# 事件对象上直接可取的字段，路径里不带前缀时优先查这里。
_EVENT_ATTRS = {"screen", "confidence", "event", "event_id", "ts_ns", "source"}


def resolve(event: GameEvent, path: str) -> Any:
    """从事件上按点分路径取值。

    - ``payload.xxx``：从 ``payload`` 出发，如 ``payload.title``；
    - ``screen`` / ``confidence`` / ``event`` 等取事件字段；
    - 其余视为 ``payload`` 内路径，如 ``title``、``numbers.percent``、``options.0.title``。
    """
    parts = path.split(".")
    head = parts[0]
    if head == "payload":
        cur: Any = event.payload
        rest = parts[1:]
    elif head in _EVENT_ATTRS:
        cur = getattr(event, head, None)
        rest = parts[1:]
    else:
        cur = event.payload
        rest = parts
    for part in rest:
        cur = _step(cur, part)
        if cur is None:
            return None
    return cur


def _step(cur: Any, part: str) -> Any:
    if isinstance(cur, dict):
        return cur.get(part)
    if isinstance(cur, (list, tuple)):
        try:
            return cur[int(part)]
        except (ValueError, IndexError):
            return None
    return getattr(cur, part, None)


def render(template: str, event: GameEvent) -> str:
    """渲染模板，缺失字段替换为空串。"""

    def _repl(match: re.Match[str]) -> str:
        value = resolve(event, match.group(1).strip())
        if value is None:
            return ""
        if isinstance(value, float):
            return f"{value:g}"
        return str(value)

    return _TEMPLATE_RE.sub(_repl, template)


def _as_number(value: Any) -> float | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        try:
            return float(value)
        except ValueError:
            return None
    return None


def eval_condition(cond: Condition, event: GameEvent) -> bool:
    """求值单个条件。"""
    actual = resolve(event, cond.field)
    op = cond.op

    if op == "exists":
        return actual is not None
    if op == "contains":
        return actual is not None and str(cond.value) in str(actual)
    if op == "eq":
        return _eq(actual, cond.value)
    if op == "ne":
        return not _eq(actual, cond.value)
    if op == "regex":
        return actual is not None and re.search(str(cond.value), str(actual)) is not None
    if op == "in":
        return actual is not None and actual in (cond.value or [])

    # 数值比较：两边尽量转 float，转不动则回退字符串比较。
    left, right = _as_number(actual), _as_number(cond.value)
    if left is None or right is None:
        return False
    if op == "gt":
        return left > right
    if op == "gte":
        return left >= right
    if op == "lt":
        return left < right
    if op == "lte":
        return left <= right
    return False


def _eq(actual: Any, expected: Any) -> bool:
    left, right = _as_number(actual), _as_number(expected)
    if left is not None and right is not None:
        return left == right
    return actual == expected


class RuleEngine:
    """规则引擎。

    无状态的匹配 + 有状态的冷却/次数限制。规则热加载时直接替换 ruleset，
    失败由加载器负责保留上一版（见 ``loader``）。
    """

    def __init__(self, ruleset: RuleSet | None = None) -> None:
        self._ruleset = ruleset or RuleSet()
        self._emit_counts: dict[str, int] = {}
        self._last_emit_ns: dict[str, int] = {}

    @property
    def ruleset(self) -> RuleSet:
        return self._ruleset

    def reload(self, ruleset: RuleSet) -> None:
        self._ruleset = ruleset
        self._emit_counts.clear()
        self._last_emit_ns.clear()

    def match(self, event: GameEvent, now_ns: int | None = None) -> list[Danmaku]:
        """对事件求值所有规则，返回命中的弹幕。"""
        now = event.ts_ns if now_ns is None else now_ns
        results: list[Danmaku] = []
        for rule in self._ruleset.rules:
            if rule.event != event.type:
                continue
            if event.confidence + 1e-9 < rule.require_confidence:
                continue
            if not all(eval_condition(cond, event) for cond in rule.all):
                continue

            text = render(rule.emit.template, event).strip()
            if not text:
                continue

            if rule.cooldown_ms:
                last = self._last_emit_ns.get(rule.id)
                if last is not None and now - last < rule.cooldown_ms * 1_000_000:
                    continue
            if rule.max_per_run and self._emit_counts.get(rule.id, 0) >= rule.max_per_run:
                continue

            danmaku = Danmaku(
                text=text,
                layer=DanmakuLayer.FORMULA,
                priority=rule.emit.priority,
                ttl_ms=rule.emit.ttl_ms,
                created_ns=now,
                dedup_key=event.dedup_key(),
            )
            self._last_emit_ns[rule.id] = now
            self._emit_counts[rule.id] = self._emit_counts.get(rule.id, 0) + 1
            results.append(danmaku)
        return results


__all__ = ["RuleEngine", "resolve", "render", "eval_condition"]
