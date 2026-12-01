import { Settings, createDefaultSettings } from "./config.js";
import { EventBus } from "./events/bus.js";
import { Danmaku, GameEvent } from "./models.js";
import { DanmakuScheduler, nowPerfNs } from "./overlay/scheduler.js";
import { StateMachine } from "./perception/state_machine.js";
import { RuleEngine } from "./rules/engine.js";
import { loadRuleset } from "./rules/loader.js";
import { RuleSet } from "./rules/schema.js";
import { TelemetryLogger } from "./telemetry/logger.js";

export interface LLMProvider {
  complete(context: Record<string, unknown>, timeoutS: number): Promise<string>;
}

export class NullLLMProvider implements LLMProvider {
  async complete(): Promise<string> {
    return "";
  }
}

export class DanmakuApp {
  settings: Settings;
  ruleset: RuleSet;
  engine: RuleEngine;
  bus: EventBus;
  scheduler: DanmakuScheduler;
  stateMachine: StateMachine;
  logger: TelemetryLogger;
  llm: LLMProvider | null = null;
  private _lastLlmNs = 0;

  constructor(options?: {
    settings?: Settings;
    ruleset?: RuleSet;
    logger?: TelemetryLogger;
  }) {
    this.settings = options?.settings ?? createDefaultSettings();
    this.ruleset = options?.ruleset ?? loadRuleset(this.settings.rules_path);
    this.engine = new RuleEngine(this.ruleset);
    this.bus = new EventBus();
    this.scheduler = new DanmakuScheduler();
    this.stateMachine = new StateMachine(this.settings.ocr.confirm_frames);
    this.logger = options?.logger ?? new TelemetryLogger();
  }

  attachLlm(provider: LLMProvider): void {
    this.llm = provider;
  }

  handleEvent(event: GameEvent, nowNs?: number): Danmaku[] {
    const now = nowNs ?? event.ts_ns;
    const produced: Danmaku[] = [];

    for (const danmaku of this.engine.match(event, now)) {
      if (this.scheduler.submit(danmaku, now)) {
        produced.push(danmaku);
      }
    }

    if (this.llm !== null && this.settings.llm.enabled) {
      if (now - this._lastLlmNs >= 10_000_000_000) {
        this._lastLlmNs = now;
        this.logEvent("llm.request", event, now);
      }
    }

    this.logEvent("event.handled", event, now, produced);
    return produced;
  }

  tick(nowNs?: number): number {
    return this.scheduler.tick(nowNs ?? nowPerfNs());
  }

  active(nowNs?: number): Danmaku[] {
    return this.scheduler.active(nowNs);
  }

  reloadRules(ruleset: RuleSet): void {
    this.ruleset = ruleset;
    this.engine.reload(ruleset);
    this.logEvent("rules.reloaded", { version: ruleset.version });
  }

  private logEvent(
    kind: string,
    event: GameEvent | Record<string, unknown> | null,
    nowNs?: number,
    produced?: Danmaku[]
  ): void {
    const record: Record<string, unknown> = { kind };
    if (event instanceof GameEvent) {
      record.event_id = event.event_id;
      record.type = event.type;
      record.screen = event.screen;
      record.confidence = event.confidence;
      record.ts_ns = event.ts_ns;
    } else if (event && typeof event === "object") {
      for (const [k, v] of Object.entries(event)) {
        if (k !== "ts_ns") record[k] = v;
      }
      if (nowNs !== undefined) record.ts_ns = nowNs;
    }
    if (nowNs !== undefined && record.ts_ns === undefined) {
      record.now_ns = nowNs;
    }
    if (produced && produced.length > 0) {
      record.danmaku = produced.map((d) => ({
        text: d.text,
        priority: d.priority,
        layer: d.layer,
      }));
    }
    this.logger.log(record);
  }
}
