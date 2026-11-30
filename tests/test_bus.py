"""EventBus 测试。"""

from __future__ import annotations

import unittest

from cw_danmaku.events.bus import EventBus
from cw_danmaku.models.events import GameEvent


def _event(i: int) -> GameEvent:
    return GameEvent.new(type="screen.entered", screen="IN_GAME", ts_ns=i)


class EventBusTest(unittest.TestCase):
    def test_publish_poll_roundtrip(self):
        bus = EventBus(maxsize=10)
        self.assertTrue(bus.publish(_event(1)))
        self.assertTrue(bus.publish(_event(2)))
        first = bus.poll()
        self.assertIsNotNone(first)
        self.assertEqual(first.ts_ns, 1)
        second = bus.poll()
        self.assertIsNotNone(second)
        self.assertEqual(second.ts_ns, 2)
        self.assertIsNone(bus.poll(timeout=0.01))

    def test_bounded_queue_drops_oldest(self):
        bus = EventBus(maxsize=2)
        bus.publish(_event(1))
        bus.publish(_event(2))
        self.assertFalse(bus.publish(_event(3)))  # 触发丢弃
        self.assertEqual(bus.dropped, 1)
        self.assertEqual([bus.poll().ts_ns for _ in range(2)], [2, 3])

    def test_drain_calls_subscriber(self):
        bus = EventBus(maxsize=10)
        seen: list[int] = []
        bus.subscribe(lambda e: seen.append(e.ts_ns))
        bus.publish(_event(5))
        drained = bus.drain()
        self.assertEqual(len(drained), 1)
        self.assertEqual(seen, [5])

    def test_handler_exception_does_not_break_drain(self):
        bus = EventBus(maxsize=10)

        def boom(_: GameEvent) -> None:
            raise RuntimeError("handler failed")

        bus.subscribe(boom)
        bus.publish(_event(7))
        self.assertEqual(len(bus.drain()), 1)


if __name__ == "__main__":
    unittest.main()
