import fs from "node:fs";
import path from "node:path";
import { loadMiniYaml } from "./miniyaml.js";
import { RuleSet, parseRuleset } from "./schema.js";

export function loadRulesetFromText(text: string, format: "yaml" | "json" = "yaml"): RuleSet {
  const data = format === "json" ? JSON.parse(text || "{}") : loadMiniYaml(text);
  return parseRuleset(data);
}

export function loadRuleset(filePath: string): RuleSet {
  const text = fs.readFileSync(filePath, "utf-8");
  const ext = path.extname(filePath).toLowerCase();
  return loadRulesetFromText(text, ext === ".json" ? "json" : "yaml");
}

export function loadOrKeep(
  current: RuleSet,
  filePath: string
): [RuleSet, string | null] {
  try {
    return [loadRuleset(filePath), null];
  } catch (err) {
    const e = err instanceof Error ? err : new Error(String(err));
    return [current, `${e.name}: ${e.message}`];
  }
}
