"""遥测与应用装配测试。"""

from __future__ import annotations

import shutil
import tempfile
import unittest
from pathlib import Path

from cw_danmaku.app import DanmakuApp
from cw_danmaku.config.settings import Settings
from cw_danmaku.models.events import GameEvent
from cw_danmaku.rules.loader import load_ruleset
from cw_danmaku.telemetry.logger import JsonlLogger

RULES = Path(__file__).resolve().parents[1] / "data" / "rules" / "default.yaml"


def _event() -> GameEvent:
    return GameEvent.new(
        type="option.appeared",
        screen="EVENT_CHOICE",
        ts_ns=1_000_000_000,
        payload={"index": 1, "title": "伤害增幅", "numbers": {"percent": 99}},
        confidence=0.95,
    )


class JsonlLoggerTest(unittest.TestCase):
    def test_appends_and_tails(self):
        with tempfile.TemporaryDirectory() as d:
            logger = JsonlLogger(Path(d) / "x.jsonl")
            logger.log({"kind": "a"})
            logger.log({"kind": "b", "value": 1})
            records = logger.tail(10)
            self.assertEqual([r["kind"] for r in records], ["a", "b"])
            self.assertTrue(records[0]["ts"])

    def test_none_path_is_silent(self):
        logger = JsonlLogger(None)
        logger.log({"kind": "x"})
        self.assertEqual(logger.tail(), [])


class DanmakuAppTest(unittest.TestCase):
    def setUp(self) -> None:
        self._dir = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self._dir, ignore_errors=True)
        self.app = DanmakuApp(
            Settings(),
            ruleset=load_ruleset(RULES),
            logger=JsonlLogger(Path(self._dir) / "x.jsonl"),
        )

    def test_handles_event_and_logs(self):
        produced = self.app.handle_event(_event())
        self.assertEqual(len(produced), 1)
        self.assertEqual(self.app.active()[0].priority.value, "P0")
        self.assertTrue(any(r.get("kind") == "event.handled" for r in self.app.logger.tail(10)))

    def test_reload_rules(self):
        self.app.reload_rules(load_ruleset(RULES))
        self.assertEqual(self.app.engine.ruleset.version, 1)

    def test_llm_disabled_produces_only_formula(self):
        self.assertFalse(self.app.settings.llm.enabled)
        produced = self.app.handle_event(_event())
        self.assertTrue(all(d.layer.value == "formula" for d in produced))


if __name__ == "__main__":
    unittest.main()
