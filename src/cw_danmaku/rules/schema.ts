import { asFloat, asInt, asStr } from "../config.js";
import { Priority } from "../models.js";

export interface Condition {
  field: string;
  op: string;
  value?: unknown;
}

export interface EmitSpec {
  template: string;
  priority: Priority;
  ttl_ms: number;
}

export interface Rule {
  id: string;
  event: string;
  emit: EmitSpec;
  description: string;
  all: Condition[];
  cooldown_ms: number;
  max_per_run: number;
  require_confidence: number;
}

export class RuleSet {
  version: number;
  rules: Rule[];

  constructor(version = 1, rules: Rule[] = []) {
    this.version = version;
    this.rules = rules;
  }

  byId(ruleId: string): Rule | undefined {
    return this.rules.find((r) => r.id === ruleId);
  }
}

export function parseConditions(raw: unknown): Condition[] {
  if (!Array.isArray(raw)) {
    throw new Error("规则的 when.all 必须是列表");
  }
  const conditions: Condition[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error("when.all 的每一项必须是映射");
    }
    const rec = item as Record<string, unknown>;
    const name = asStr(rec.field);
    const op = asStr(rec.op);
    if (!name || !op) {
      throw new Error("条件缺少 field 或 op");
    }
    conditions.push({ field: name, op, value: rec.value });
  }
  return conditions;
}

export function parseRuleset(data: unknown): RuleSet {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("规则文件根节点必须是映射");
  }
  const root = data as Record<string, unknown>;
  const version = asInt(root.version ?? 1, 1);
  const rawRules = root.rules ?? [];
  if (!Array.isArray(rawRules)) {
    throw new Error("rules 必须是列表");
  }

  const rules: Rule[] = [];
  rawRules.forEach((raw, idx) => {
    const index = idx + 1;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error(`第 ${index} 条规则必须是映射`);
    }
    const rec = raw as Record<string, unknown>;
    const ruleId = asStr(rec.id);
    const event = asStr(rec.event);
    if (!ruleId) throw new Error(`第 ${index} 条规则缺少 id`);
    if (!event) throw new Error(`规则 ${ruleId} 缺少 event`);

    const when = rec.when && typeof rec.when === "object" ? (rec.when as Record<string, unknown>) : {};
    const conditions = parseConditions(when.all ?? []);

    const emitRaw = rec.emit;
    if (
      !emitRaw ||
      typeof emitRaw !== "object" ||
      Array.isArray(emitRaw) ||
      !asStr((emitRaw as Record<string, unknown>).template)
    ) {
      throw new Error(`规则 ${ruleId} 缺少 emit.template`);
    }
    const emitRec = emitRaw as Record<string, unknown>;
    const prioRaw = asStr(emitRec.priority ?? "P1", "P1");
    if (!Object.values(Priority).includes(prioRaw as Priority)) {
      throw new Error(`规则 ${ruleId} 的 priority 非法：${String(emitRec.priority)}`);
    }

    rules.push({
      id: ruleId,
      description: asStr(rec.description),
      event,
      all: conditions,
      emit: {
        template: asStr(emitRec.template),
        priority: prioRaw as Priority,
        ttl_ms: asInt(emitRec.ttl_ms ?? 5000, 5000),
      },
      cooldown_ms: asInt(rec.cooldown_ms ?? 0, 0),
      max_per_run: asInt(rec.max_per_run ?? 0, 0),
      require_confidence: asFloat(rec.require_confidence ?? 0.0, 0.0),
    });
  });

  return new RuleSet(version, rules);
}
