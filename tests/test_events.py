"""事件模型测试。"""

from __future__ import annotations

import unittest

from cw_danmaku.models.events import GameEvent, Option


class GameEventTest(unittest.TestCase):
    def test_game_event_new_builds_dedup_id(self):
        event = GameEvent.new(
            type="option.appeared",
            screen="EVENT_CHOICE",
            ts_ns=1000,
            payload={
                "options": [
                    {"index": 1, "title": "伤害增幅", "numbers": {"percent": 99}, "confidence": 0.9}
                ]
            },
            confidence=0.9,
        )
        self.assertTrue(event.event_id)
        self.assertEqual(event.screen, "EVENT_CHOICE")
        self.assertTrue(event.dedup_key().startswith("EVENT_CHOICE|"))

    def test_dedup_key_stable_and_sensitive(self):
        payload = {"options": [{"index": 1, "title": "采购专员", "numbers": {"percent": 90}}]}
        a = GameEvent.new(type="option.appeared", screen="EVENT_CHOICE", ts_ns=1, payload=payload)
        b = GameEvent.new(type="option.appeared", screen="EVENT_CHOICE", ts_ns=2, payload=payload)
        c = GameEvent.new(
            type="option.appeared",
            screen="EVENT_CHOICE",
            ts_ns=3,
            payload={"options": [{"index": 1, "title": "采购专员", "numbers": {"percent": 91}}]},
        )
        self.assertEqual(a.dedup_key(), b.dedup_key())
        self.assertNotEqual(a.dedup_key(), c.dedup_key())

    def test_options_parsed_from_payload(self):
        event = GameEvent.new(
            type="options.appeared",
            screen="EVENT_CHOICE",
            ts_ns=1,
            payload={"options": [{"index": 0, "title": "A", "numbers": {"x": 1.0}}]},
        )
        options = event.options
        self.assertEqual(len(options), 1)
        self.assertIsInstance(options[0], Option)
        self.assertEqual(options[0].numbers["x"], 1.0)


if __name__ == "__main__":
    unittest.main()
