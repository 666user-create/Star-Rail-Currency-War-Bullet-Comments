import { Danmaku, Priority } from "../models.js";

export function nowPerfNs(): number {
  return Math.round(performance.now() * 1_000_000);
}

export class DanmakuScheduler {
  static readonly MAX_PER_MIN = 6;
  static readonly DEDUP_WINDOW_NS = 30_000_000_000;
  static readonly NON_P0_MAX_AGE_NS = 2_000_000_000;

  static readonly P0_MAX = 1;
  static readonly P1_MAX = 2;
  static readonly P2_MAX = 3;
  static readonly P1_GAP_NS = 800_000_000;
  static readonly P2_GAP_NS = 2_000_000_000;

  private static readonly INITIAL_LAST_NS = -1e18;

  private _active: Danmaku[] = [];
  private _laneCount: Record<Priority, number> = {
    [Priority.P0]: 0,
    [Priority.P1]: 0,
    [Priority.P2]: 0,
  };
  private _laneLastNs: Record<Priority, number> = {
    [Priority.P0]: DanmakuScheduler.INITIAL_LAST_NS,
    [Priority.P1]: DanmakuScheduler.INITIAL_LAST_NS,
    [Priority.P2]: DanmakuScheduler.INITIAL_LAST_NS,
  };
  private _dedupLastNs = new Map<string, number>();
  private _emitNs: number[] = [];
  private _nowNs = 0;

  emitted = 0;
  rejected = 0;

  private laneMax(priority: Priority): number {
    switch (priority) {
      case Priority.P0:
        return DanmakuScheduler.P0_MAX;
      case Priority.P1:
        return DanmakuScheduler.P1_MAX;
      case Priority.P2:
        return DanmakuScheduler.P2_MAX;
    }
  }

  private gapNs(priority: Priority): number {
    return priority === Priority.P1 ? DanmakuScheduler.P1_GAP_NS : DanmakuScheduler.P2_GAP_NS;
  }

  private pruneEmits(nowNs: number): void {
    const cutoff = nowNs - 60_000_000_000;
    while (this._emitNs.length > 0 && this._emitNs[0] < cutoff) {
      this._emitNs.shift();
    }
  }

  private clearLanes(priorities: Priority[]): void {
    this._active = this._active.filter((d) => !priorities.includes(d.priority));
    for (const p of priorities) {
      this._laneCount[p] = 0;
      this._laneLastNs[p] = DanmakuScheduler.INITIAL_LAST_NS;
    }
  }

  submit(danmaku: Danmaku, nowNs?: number): boolean {
    const now = nowNs ?? nowPerfNs();
    this._nowNs = now;

    if (
      danmaku.priority !== Priority.P0 &&
      now - danmaku.created_ns > DanmakuScheduler.NON_P0_MAX_AGE_NS
    ) {
      this.rejected += 1;
      return false;
    }

    if (danmaku.dedup_key) {
      const last = this._dedupLastNs.get(danmaku.dedup_key);
      if (last !== undefined && now - last < DanmakuScheduler.DEDUP_WINDOW_NS) {
        this.rejected += 1;
        return false;
      }
    }

    this.pruneEmits(now);
    if (this._emitNs.length >= DanmakuScheduler.MAX_PER_MIN) {
      this.rejected += 1;
      return false;
    }

    if (danmaku.priority === Priority.P0) {
      this.clearLanes([Priority.P1, Priority.P2]);
    }

    if (this._laneCount[danmaku.priority] >= this.laneMax(danmaku.priority)) {
      this.rejected += 1;
      return false;
    }

    if (danmaku.priority !== Priority.P0) {
      const last = this._laneLastNs[danmaku.priority] ?? 0;
      if (now - last < this.gapNs(danmaku.priority)) {
        this.rejected += 1;
        return false;
      }
    }

    this._active.push(danmaku);
    this._laneCount[danmaku.priority] += 1;
    this._laneLastNs[danmaku.priority] = now;
    if (danmaku.dedup_key) {
      this._dedupLastNs.set(danmaku.dedup_key, now);
    }
    this._emitNs.push(now);
    this.emitted += 1;
    return true;
  }

  tick(nowNs?: number): number {
    const now = nowNs ?? nowPerfNs();
    this._nowNs = now;
    const before = this._active.length;
    this._active = this._active.filter((d) => now < d.expires_ns);
    for (const p of Object.values(Priority)) {
      this._laneCount[p] = this._active.filter((d) => d.priority === p).length;
    }
    return before - this._active.length;
  }

  active(nowNs?: number): Danmaku[] {
    if (nowNs !== undefined) {
      this.tick(nowNs);
    }
    return [...this._active];
  }

  clear(): void {
    this._active = [];
    for (const p of Object.values(Priority)) {
      this._laneCount[p] = 0;
      this._laneLastNs[p] = DanmakuScheduler.INITIAL_LAST_NS;
    }
  }

  resetAll(): void {
    this.clear();
    this._dedupLastNs.clear();
    this._emitNs = [];
    this.emitted = 0;
    this.rejected = 0;
  }

  laneCount(priority: Priority): number {
    return this._laneCount[priority] ?? 0;
  }

  stats() {
    return {
      emitted: this.emitted,
      rejected: this.rejected,
      active_count: this._active.length,
      lanes: { ...this._laneCount },
      now_ns: this._nowNs,
    };
  }
}
