import { Danmaku, DanmakuLayer, GameEvent } from "../models.js";
import { Condition, RuleSet } from "./schema.js";

const TEMPLATE_RE = /\{([^{}]+)\}/g;
const EVENT_ATTRS = new Set(["screen", "confidence", "type", "event_id", "ts_ns", "source"]);

function step(cur: unknown, part: string): unknown {
  if (cur === null || cur === undefined) return undefined;
  if (Array.isArray(cur)) {
    const idx = Number.parseInt(part, 10);
    if (!Number.isNaN(idx) && String(idx) === part) {
      return cur[idx];
    }
    return undefined;
  }
  if (typeof cur === "object") {
    return (cur as Record<string, unknown>)[part];
  }
  return undefined;
}

export function resolve(event: GameEvent, pathStr: string): unknown {
  const parts = pathStr.split(".");
  const head = parts[0];
  let cur: unknown;
  let rest: string[];
  if (head === "payload") {
    cur = event.payload;
    rest = parts.slice(1);
  } else if (EVENT_ATTRS.has(head)) {
    cur = (event as unknown as Record<string, unknown>)[head];
    rest = parts.slice(1);
  } else {
    cur = event.payload;
    rest = parts;
  }
  for (const part of rest) {
    cur = step(cur, part);
    if (cur === undefined || cur === null) return null;
  }
  return cur;
}

export function render(template: string, event: GameEvent): string {
  return template.replace(TEMPLATE_RE, (_match, expr: string) => {
    const value = resolve(event, expr.trim());
    if (value === null || value === undefined) return "";
    if (typeof value === "number") return Number.isInteger(value) ? String(value) : String(Number(value.toPrecision(6)));
    return String(value);
  });
}

function asNumber(value: unknown): number | null {
  if (typeof value === "boolean" || value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function eq(actual: unknown, expected: unknown): boolean {
  const left = asNumber(actual);
  const right = asNumber(expected);
  if (left !== null && right !== null) return left === right;
  return actual === expected;
}

export function evalCondition(cond: Condition, event: GameEvent): boolean {
  const actual = resolve(event, cond.field);
  const op = cond.op;

  if (op === "exists") return actual !== null && actual !== undefined;
  if (op === "contains") {
    return actual !== null && actual !== undefined && String(actual).includes(String(cond.value ?? ""));
  }
  if (op === "eq") return eq(actual, cond.value);
  if (op === "ne") return !eq(actual, cond.value);
  if (op === "regex") {
    if (actual === null || actual === undefined) return false;
    return new RegExp(String(cond.value ?? "")).test(String(actual));
  }
  if (op === "in") {
    return (
      actual !== null &&
      actual !== undefined &&
      Array.isArray(cond.value) &&
      cond.value.includes(actual)
    );
  }

  const left = asNumber(actual);
  const right = asNumber(cond.value);
  if (left === null || right === null) return false;
  if (op === "gt") return left > right;
  if (op === "gte") return left >= right;
  if (op === "lt") return left < right;
  if (op === "lte") return left <= right;
  return false;
}

export class RuleEngine {
  private _ruleset: RuleSet;
  private _emitCounts = new Map<string, number>();
  private _lastEmitNs = new Map<string, number>();

  constructor(ruleset?: RuleSet) {
    this._ruleset = ruleset ?? new RuleSet();
  }

  get ruleset(): RuleSet {
    return this._ruleset;
  }

  reload(ruleset: RuleSet): void {
    this._ruleset = ruleset;
    this._emitCounts.clear();
    this._lastEmitNs.clear();
  }

  match(event: GameEvent, nowNs?: number): Danmaku[] {
    const now = nowNs ?? event.ts_ns;
    const results: Danmaku[] = [];
    for (const rule of this._ruleset.rules) {
      if (rule.event !== event.type) continue;
      if (event.confidence + 1e-9 < rule.require_confidence) continue;
      if (!rule.all.every((cond) => evalCondition(cond, event))) continue;

      const text = render(rule.emit.template, event).trim();
      if (!text) continue;

      if (rule.cooldown_ms) {
        const last = this._lastEmitNs.get(rule.id);
        if (last !== undefined && now - last < rule.cooldown_ms * 1_000_000) {
          continue;
        }
      }
      const count = this._emitCounts.get(rule.id) ?? 0;
      if (rule.max_per_run && count >= rule.max_per_run) {
        continue;
      }

      const danmaku = new Danmaku({
        text,
        layer: DanmakuLayer.FORMULA,
        priority: rule.emit.priority,
        ttl_ms: rule.emit.ttl_ms,
        created_ns: now,
        dedup_key: event.dedupKey(),
      });
      this._lastEmitNs.set(rule.id, now);
      this._emitCounts.set(rule.id, count + 1);
      results.push(danmaku);
    }
    return results;
  }
}
