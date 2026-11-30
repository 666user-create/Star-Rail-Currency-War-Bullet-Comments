"""弹幕调度器测试。"""

from __future__ import annotations

import unittest

from cw_danmaku.models.danmaku import Danmaku
from cw_danmaku.models.enums import DanmakuLayer, Priority
from cw_danmaku.overlay.scheduler import DanmakuScheduler


def _danmaku(priority: Priority, key: str = "", created_ns: int = 0, ttl_ms: int = 5000) -> Danmaku:
    return Danmaku(
        text=f"text-{priority.value}-{key}",
        layer=DanmakuLayer.FORMULA,
        priority=priority,
        ttl_ms=ttl_ms,
        created_ns=created_ns,
        dedup_key=key,
    )


class DanmakuSchedulerTest(unittest.TestCase):
    def test_priority_lane_limits(self):
        sched = DanmakuScheduler()
        now = 0
        self.assertTrue(sched.submit(_danmaku(Priority.P0, "p0", now), now))
        self.assertFalse(sched.submit(_danmaku(Priority.P0, "p0b", now), now))  # P0 最多 1
        self.assertTrue(sched.submit(_danmaku(Priority.P1, "p1", now), now))
        self.assertFalse(sched.submit(_danmaku(Priority.P1, "p1b", now), now))  # P1 最多 2
        # 间隔 800ms 后（此处取 1s），P1 可再次进入。
        self.assertTrue(
            sched.submit(_danmaku(Priority.P1, "p1c", now + 1_000_000_000), now + 1_000_000_000)
        )

    def test_dedup_window(self):
        sched = DanmakuScheduler()
        now = 0
        self.assertTrue(sched.submit(_danmaku(Priority.P1, "dup", now), now))
        self.assertFalse(sched.submit(_danmaku(Priority.P1, "dup", now + 1_000_000_000), now + 1_000_000_000))
        self.assertTrue(sched.submit(_danmaku(Priority.P1, "dup", now + 31_000_000_000), now + 31_000_000_000))

    def test_p0_preempts_p1_p2(self):
        sched = DanmakuScheduler()
        now = 0
        sched.submit(_danmaku(Priority.P1, "a", now), now)
        sched.submit(_danmaku(Priority.P2, "b", now), now)
        self.assertTrue(sched.submit(_danmaku(Priority.P0, "warn", now), now))
        self.assertEqual(sched.lane_count(Priority.P1), 0)
        self.assertEqual(sched.lane_count(Priority.P2), 0)
        self.assertEqual(sched.lane_count(Priority.P0), 1)

    def test_ttl_expiry(self):
        sched = DanmakuScheduler()
        now = 0
        sched.submit(_danmaku(Priority.P1, "a", now, ttl_ms=1000), now)
        self.assertEqual(len(sched.active(now + 500_000_000)), 1)
        self.assertEqual(sched.tick(now + 1_100_000_000), 1)
        self.assertEqual(sched.active(), [])

    def test_non_p0_expired_is_dropped(self):
        sched = DanmakuScheduler()
        self.assertFalse(sched.submit(_danmaku(Priority.P1, "stale", 0), 3_000_000_000))

    def test_global_per_minute_cap(self):
        sched = DanmakuScheduler()
        accepted = 0
        for i in range(20):
            now = i * 100_000_000
            if sched.submit(_danmaku(Priority.P2, f"k{i}", now), now):
                accepted += 1
        self.assertLessEqual(accepted, 6)

    def test_clear_and_lane_counts(self):
        sched = DanmakuScheduler()
        sched.submit(_danmaku(Priority.P1, "a", 0), 0)
        sched.clear()
        self.assertEqual(sched.active(), [])
        self.assertEqual(sched.lane_count(Priority.P1), 0)


if __name__ == "__main__":
    unittest.main()
