import { Screen, State } from "../models.js";

export interface PerceptionSignal {
  screen: Screen;
  confidence: number;
  ts_ns: number;
  raw?: Record<string, unknown>;
}

const SCREEN_TO_STATE: Partial<Record<Screen, State>> = {
  [Screen.IN_GAME]: State.IN_GAME,
  [Screen.EVENT_CHOICE]: State.EVENT_CHOICE,
  [Screen.SHOP]: State.SHOP,
  [Screen.BATTLE]: State.BATTLE,
  [Screen.SETTLEMENT]: State.SETTLEMENT,
};

export class StateMachine {
  static readonly DEFAULT_CONFIRM_FRAMES = 2;
  static readonly EVENT_CHOICE_EXIT_FRAMES = 3;
  static readonly UNKNOWN_HOLD_NS = 1_500_000_000;

  confirmFrames: number;
  lowConfidence: number;
  state: State = State.BOOT;
  private _pending: State | null = null;
  private _pendingCount = 0;
  private _unknownSinceNs: number | null = null;
  private _lastChangeNs = 0;
  framesSeen = 0;

  constructor(
    confirmFrames = StateMachine.DEFAULT_CONFIRM_FRAMES,
    lowConfidence = 0.5
  ) {
    this.confirmFrames = confirmFrames;
    this.lowConfidence = lowConfidence;
  }

  onWindowFound(nowNs: number): State | null {
    return this.transition(State.WAIT_GAME, nowNs);
  }

  onClientStable(nowNs: number): State | null {
    return this.transition(State.IN_GAME, nowNs);
  }

  feed(signal: PerceptionSignal, nowNs?: number): State | null {
    const now = nowNs ?? signal.ts_ns;
    this.framesSeen += 1;

    const target = this.targetFor(signal);

    if (target === null) {
      if (this._unknownSinceNs === null) {
        this._unknownSinceNs = now;
      }
      if (
        this.state !== State.UNKNOWN &&
        now - this._unknownSinceNs >= StateMachine.UNKNOWN_HOLD_NS
      ) {
        return this.transition(State.UNKNOWN, now);
      }
      return null;
    }

    this._unknownSinceNs = null;

    if (target === this.state) {
      return null;
    }

    const confirm =
      target === State.IN_GAME && this.state === State.EVENT_CHOICE
        ? StateMachine.EVENT_CHOICE_EXIT_FRAMES
        : this.confirmFrames;

    if (this._pending === target) {
      this._pendingCount += 1;
    } else {
      this._pending = target;
      this._pendingCount = 1;
    }

    if (this._pendingCount >= confirm) {
      return this.transition(target, now);
    }
    return null;
  }

  private targetFor(signal: PerceptionSignal): State | null {
    if (signal.screen === Screen.UNKNOWN || signal.confidence < this.lowConfidence) {
      return null;
    }
    return SCREEN_TO_STATE[signal.screen] ?? null;
  }

  private transition(target: State, nowNs: number): State | null {
    if (this.state === target) return null;
    this.state = target;
    this._pending = null;
    this._pendingCount = 0;
    this._unknownSinceNs = null;
    this._lastChangeNs = nowNs;
    return target;
  }

  reset(): void {
    this.state = State.BOOT;
    this._pending = null;
    this._pendingCount = 0;
    this._unknownSinceNs = null;
    this._lastChangeNs = 0;
    this.framesSeen = 0;
  }

  snapshot() {
    return {
      state: this.state,
      pending: this._pending,
      pending_count: this._pendingCount,
      frames_seen: this.framesSeen,
      last_change_ns: this._lastChangeNs,
      confirm_frames: this.confirmFrames,
      low_confidence: this.lowConfidence,
    };
  }
}
