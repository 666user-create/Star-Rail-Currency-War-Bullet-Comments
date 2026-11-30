"""规则引擎、加载与 YAML 子集解析测试。"""

from __future__ import annotations

import unittest
from pathlib import Path

from cw_danmaku.models.enums import Priority
from cw_danmaku.models.events import GameEvent
from cw_danmaku.rules import miniyaml
from cw_danmaku.rules.engine import RuleEngine, eval_condition, render, resolve
from cw_danmaku.rules.loader import load_ruleset
from cw_danmaku.rules.schema import Condition

DEFAULT_RULES = Path(__file__).resolve().parents[1] / "data" / "rules" / "default.yaml"


def _option_event(title: str = "", percent: float | None = None,
                  confidence: float = 0.95) -> GameEvent:
    """``option.appeared``：payload 为单个选项，字段在顶层。"""
    numbers = {} if percent is None else {"percent": percent}
    payload: dict = {}
    if title:
        payload["index"] = 1
        payload["title"] = title
        payload["numbers"] = numbers
    return GameEvent.new(
        type="option.appeared",
        screen="EVENT_CHOICE",
        ts_ns=1_000_000_000,
        payload=payload,
        confidence=confidence,
    )


def _options_event(options: list[dict]) -> GameEvent:
    return GameEvent.new(
        type="options.appeared",
        screen="EVENT_CHOICE",
        ts_ns=1_000_000_000,
        payload={"options": options},
        confidence=0.95,
    )


class MiniYamlTest(unittest.TestCase):
    def test_scalars(self):
        data = miniyaml.load(
            "a: 1\nb: 2.5\nc: true\nd: null\ne: \"文字 # 不是注释\"\nf: 普通字符串\n"
        )
        self.assertEqual(data["a"], 1)
        self.assertEqual(data["b"], 2.5)
        self.assertIs(data["c"], True)
        self.assertIsNone(data["d"])
        self.assertEqual(data["e"], "文字 # 不是注释")
        self.assertEqual(data["f"], "普通字符串")

    def test_nested_map_and_list(self):
        text = (
            "version: 1\n"
            "rules:\n"
            "  - id: r1\n"
            "    when:\n"
            "      all:\n"
            "        - {field: title, op: contains, value: \"伤害增幅\"}\n"
            "        - {field: numbers.percent, op: gte, value: 90}\n"
        )
        data = miniyaml.load(text)
        self.assertEqual(data["version"], 1)
        self.assertEqual(data["rules"][0]["id"], "r1")
        conditions = data["rules"][0]["when"]["all"]
        self.assertEqual(conditions[0]["field"], "title")
        self.assertEqual(conditions[0]["value"], "伤害增幅")
        self.assertEqual(conditions[1]["value"], 90)

    def test_flow_list(self):
        self.assertEqual(miniyaml.load("x: [1, 2, 3]\n")["x"], [1, 2, 3])


class RuleSetTest(unittest.TestCase):
    def test_load_default_ruleset(self):
        ruleset = load_ruleset(DEFAULT_RULES)
        self.assertEqual(ruleset.version, 1)
        self.assertEqual({r.id for r in ruleset.rules}, {"damage_amp_high", "pro_buyer_bonus"})

    def test_render_nested_number(self):
        event = _options_event(
            [{"index": 1, "title": "伤害增幅", "numbers": {"percent": 99.0}}]
        )
        self.assertEqual(render("伤害增幅 {options.0.numbers.percent}%", event), "伤害增幅 99%")

    def test_render_missing_field_becomes_empty(self):
        self.assertEqual(render("x{payload.nope}y", _option_event(title="x")), "xy")

    def test_resolve_and_condition_ops(self):
        event = _option_event(title="伤害增幅", percent=95)
        self.assertEqual(resolve(event, "payload.title"), "伤害增幅")
        self.assertEqual(resolve(event, "title"), "伤害增幅")
        self.assertEqual(resolve(event, "numbers.percent"), 95)
        self.assertTrue(eval_condition(Condition(field="numbers.percent", op="gte", value=90), event))
        self.assertFalse(eval_condition(Condition(field="numbers.percent", op="lt", value=90), event))
        self.assertTrue(eval_condition(Condition(field="title", op="contains", value="伤害"), event))

    def test_engine_matches_warning_rule(self):
        engine = RuleEngine(load_ruleset(DEFAULT_RULES))
        event = _option_event(title="伤害增幅", percent=99)
        hits = engine.match(event)
        self.assertEqual(len(hits), 1)
        self.assertEqual(hits[0].priority, Priority.P0)
        self.assertIn("99%", hits[0].text)

    def test_engine_respects_confidence(self):
        engine = RuleEngine(load_ruleset(DEFAULT_RULES))
        event = _option_event(title="伤害增幅", percent=99, confidence=0.5)
        self.assertEqual(engine.match(event), [])

    def test_engine_cooldown_limits_repeat(self):
        engine = RuleEngine(load_ruleset(DEFAULT_RULES))
        event = _option_event(title="伤害增幅", percent=99)
        self.assertEqual(len(engine.match(event, 1_000_000_000)), 1)
        self.assertEqual(engine.match(event, 1_000_000_000 + 1_000_000), [])

    def test_engine_max_per_run(self):
        engine = RuleEngine(load_ruleset(DEFAULT_RULES))
        event = _option_event(title="采购专员")
        # 时间间隔取大于冷却（20s），隔离 cooldown，单独验证 max_per_run=2。
        for now in (1_000_000_000, 30_000_000_000):
            self.assertEqual(len(engine.match(event, now)), 1)
        self.assertEqual(engine.match(event, 60_000_000_000), [])

    def test_invalid_ruleset_raises(self):
        with self.assertRaises(ValueError):
            miniyaml_load_and_parse("version: 1\nrules: [{id: x}]\n")


def miniyaml_load_and_parse(text: str):
    from cw_danmaku.rules.schema import parse_ruleset

    return parse_ruleset(miniyaml.load(text))


if __name__ == "__main__":
    unittest.main()
