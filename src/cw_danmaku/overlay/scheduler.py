"""弹幕调度：优先级、去重、冷却、过期、车道上限。

纯逻辑，可离线测试，不触碰 Qt。真实渲染由 ``overlay.renderer`` 消费
``active()`` 的结果。
"""

from __future__ import annotations

import time
from collections import deque

from ..models.danmaku import Danmaku
from ..models.enums import Priority


class DanmakuScheduler:
    """按计划 4.6 的调度约束对弹幕进行准入与过期管理。

    约束：
    - 全局最多 6 条/分钟；
    - 同一去重键 30 秒内不重复；
    - 非 P0 事件超过 2 秒直接丢弃（避免延迟弹幕）；
    - P0 最多 1 条，且可抢占 P1/P2；
    - P1 最多 2 条、间隔 ≥ 800 ms；P2 最多 3 条、间隔 ≥ 2 s。
    """

    MAX_PER_MIN = 6
    DEDUP_WINDOW_NS = 30_000_000_000
    NON_P0_MAX_AGE_NS = 2_000_000_000

    P0_MAX = 1
    P1_MAX = 2
    P2_MAX = 3
    P1_GAP_NS = 800_000_000
    P2_GAP_NS = 2_000_000_000

    # 初始“上一次进入该车道”的时间，避免首个弹幕因间隔检查被误拒。
    _INITIAL_LAST_NS = -10**18

    def __init__(self) -> None:
        self._active: list[Danmaku] = []
        self._lane_count: dict[Priority, int] = {p: 0 for p in Priority}
        self._lane_last_ns: dict[Priority, int] = {p: self._INITIAL_LAST_NS for p in Priority}
        self._dedup_last_ns: dict[str, int] = {}
        self._emit_ns: deque[int] = deque()
        self._now_ns = 0
        self.emitted = 0
        self.rejected = 0

    @staticmethod
    def _now() -> int:
        return time.perf_counter_ns()

    def _lane_max(self, priority: Priority) -> int:
        return {Priority.P0: self.P0_MAX, Priority.P1: self.P1_MAX, Priority.P2: self.P2_MAX}[priority]

    def _gap_ns(self, priority: Priority) -> int:
        return self.P1_GAP_NS if priority == Priority.P1 else self.P2_GAP_NS

    def _prune_emits(self, now_ns: int) -> None:
        cutoff = now_ns - 60_000_000_000
        while self._emit_ns and self._emit_ns[0] < cutoff:
            self._emit_ns.popleft()

    def _clear_lanes(self, priorities: list[Priority]) -> list[Danmaku]:
        kept = [d for d in self._active if d.priority not in priorities]
        removed = self._active[len(kept):]
        self._active = kept
        for priority in priorities:
            self._lane_count[priority] = 0
            self._lane_last_ns[priority] = self._INITIAL_LAST_NS
        return removed

    def submit(self, danmaku: Danmaku, now_ns: int | None = None) -> bool:
        """尝试准入一条弹幕，成功返回 ``True``。"""
        now = self._now() if now_ns is None else now_ns
        self._now_ns = now

        # 非 P0 过期直接丢弃，避免延迟弹幕。
        if danmaku.priority != Priority.P0 and now - danmaku.created_ns > self.NON_P0_MAX_AGE_NS:
            self.rejected += 1
            return False

        # 去重。
        if danmaku.dedup_key:
            last = self._dedup_last_ns.get(danmaku.dedup_key)
            if last is not None and now - last < self.DEDUP_WINDOW_NS:
                self.rejected += 1
                return False

        # 每分钟上限。
        self._prune_emits(now)
        if len(self._emit_ns) >= self.MAX_PER_MIN:
            self.rejected += 1
            return False

        # P0 抢占 P1/P2。
        if danmaku.priority == Priority.P0:
            self._clear_lanes([Priority.P1, Priority.P2])

        # 车道上限 + 间隔。
        if self._lane_count[danmaku.priority] >= self._lane_max(danmaku.priority):
            self.rejected += 1
            return False
        if danmaku.priority != Priority.P0:
            last = self._lane_last_ns.get(danmaku.priority, 0)
            if now - last < self._gap_ns(danmaku.priority):
                self.rejected += 1
                return False

        self._active.append(danmaku)
        self._lane_count[danmaku.priority] += 1
        self._lane_last_ns[danmaku.priority] = now
        if danmaku.dedup_key:
            self._dedup_last_ns[danmaku.dedup_key] = now
        self._emit_ns.append(now)
        self.emitted += 1
        return True

    def tick(self, now_ns: int | None = None) -> int:
        """清理过期弹幕，返回本次清理数量。"""
        now = self._now() if now_ns is None else now_ns
        self._now_ns = now
        before = len(self._active)
        self._active = [d for d in self._active if now < d.expires_ns]
        for priority in Priority:
            self._lane_count[priority] = sum(1 for d in self._active if d.priority == priority)
        return before - len(self._active)

    def active(self, now_ns: int | None = None) -> list[Danmaku]:
        """当前在屏弹幕（先清理过期）。"""
        if now_ns is not None:
            self.tick(now_ns)
        return list(self._active)

    def clear(self) -> None:
        self._active.clear()
        for priority in Priority:
            self._lane_count[priority] = 0
            self._lane_last_ns[priority] = self._INITIAL_LAST_NS

    def lane_count(self, priority: Priority) -> int:
        return self._lane_count.get(priority, 0)


__all__ = ["DanmakuScheduler"]
