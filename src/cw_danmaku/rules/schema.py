"""规则 schema：纯标准库数据类 + 校验。"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from .._coerce import as_float, as_int, as_str
from ..models.enums import Priority


@dataclass(slots=True)
class Condition:
    """单条条件。``op`` 支持 contains / eq / ne / gt / gte / lt / lte / regex / in / exists。"""

    field: str
    op: str
    value: Any = None


@dataclass(slots=True)
class EmitSpec:
    """命中后如何产生弹幕。"""

    template: str
    priority: Priority = Priority.P1
    ttl_ms: int = 5000


@dataclass(slots=True)
class Rule:
    """一条规则。``event`` 是它消费的事件类型。"""

    id: str
    event: str
    emit: EmitSpec
    description: str = ""
    all: list[Condition] = field(default_factory=list)
    cooldown_ms: int = 0
    max_per_run: int = 0
    require_confidence: float = 0.0


@dataclass(slots=True)
class RuleSet:
    """规则集合。"""

    version: int = 1
    rules: list[Rule] = field(default_factory=list)

    def by_id(self, rule_id: str) -> Rule | None:
        for rule in self.rules:
            if rule.id == rule_id:
                return rule
        return None


def parse_conditions(raw: Any) -> list[Condition]:
    if not isinstance(raw, list):
        raise ValueError("规则的 when.all 必须是列表")
    conditions: list[Condition] = []
    for item in raw:
        if not isinstance(item, dict):
            raise ValueError("when.all 的每一项必须是映射")
        name = as_str(item.get("field"))
        op = as_str(item.get("op"))
        if not name or not op:
            raise ValueError("条件缺少 field 或 op")
        conditions.append(Condition(field=name, op=op, value=item.get("value")))
    return conditions


def parse_ruleset(data: Any) -> RuleSet:
    """把原始 dict 解析成 ``RuleSet``，校验失败抛 ``ValueError``。"""
    if not isinstance(data, dict):
        raise ValueError("规则文件根节点必须是映射")
    version = as_int(data.get("version", 1), 1)
    raw_rules = data.get("rules") or []
    if not isinstance(raw_rules, list):
        raise ValueError("rules 必须是列表")

    rules: list[Rule] = []
    for index, raw in enumerate(raw_rules, start=1):
        if not isinstance(raw, dict):
            raise ValueError(f"第 {index} 条规则必须是映射")
        rule_id = as_str(raw.get("id"))
        event = as_str(raw.get("event"))
        if not rule_id:
            raise ValueError(f"第 {index} 条规则缺少 id")
        if not event:
            raise ValueError(f"规则 {rule_id} 缺少 event")

        when = raw.get("when") or {}
        conditions = parse_conditions(when.get("all") if isinstance(when, dict) else [])

        emit_raw = raw.get("emit")
        if not isinstance(emit_raw, dict) or not as_str(emit_raw.get("template")):
            raise ValueError(f"规则 {rule_id} 缺少 emit.template")
        try:
            priority = Priority(as_str(emit_raw.get("priority", "P1"), "P1"))
        except ValueError as exc:
            raise ValueError(f"规则 {rule_id} 的 priority 非法：{emit_raw.get('priority')}") from exc

        rules.append(
            Rule(
                id=rule_id,
                description=as_str(raw.get("description")),
                event=event,
                all=conditions,
                emit=EmitSpec(
                    template=as_str(emit_raw.get("template")),
                    priority=priority,
                    ttl_ms=as_int(emit_raw.get("ttl_ms", 5000), 5000),
                ),
                cooldown_ms=as_int(raw.get("cooldown_ms", 0), 0),
                max_per_run=as_int(raw.get("max_per_run", 0), 0),
                require_confidence=as_float(raw.get("require_confidence", 0.0), 0.0),
            )
        )

    return RuleSet(version=version, rules=rules)


__all__ = ["Condition", "EmitSpec", "Rule", "RuleSet", "parse_conditions", "parse_ruleset"]
