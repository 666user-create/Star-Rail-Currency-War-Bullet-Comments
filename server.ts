import express, { Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { DanmakuApp } from "./src/cw_danmaku/app.js";
import {
  cleanAndBucketDanmaku,
  fetchBilibiliVideoDanmaku,
  parseBiliXml,
  searchBilibiliVideos,
} from "./src/cw_danmaku/bilibili.js";
import { parseProfile } from "./src/cw_danmaku/config.js";
import { DanmakuCorpus } from "./src/cw_danmaku/corpus.js";
import {
  BOND_CATALOG,
  DensityMode,
  ENVIRONMENT_CATALOG,
  LiteDanmakuEngine,
  LiteTriggerInput,
  PersonaMode,
  STRATEGY_CATALOG,
} from "./src/cw_danmaku/lite_engine.js";
import {
  Danmaku,
  DanmakuLayer,
  GameEvent,
  Priority,
  Screen,
} from "./src/cw_danmaku/models.js";
import { nowPerfNs } from "./src/cw_danmaku/overlay/scheduler.js";
import { loadRulesetFromText } from "./src/cw_danmaku/rules/loader.js";
import { TelemetryLogger } from "./src/cw_danmaku/telemetry/logger.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname;

const rawPort = Number(process.env.PORT);
const PORT = Number.isFinite(rawPort) && rawPort > 0 && rawPort !== 8080 ? rawPort : 3000;
const HOST = "0.0.0.0";

const danmakuApp = new DanmakuApp();
const corpus = new DanmakuCorpus(path.resolve(ROOT_DIR, "data/danmaku_corpus.json"));
const liteEngine = new LiteDanmakuEngine();

interface LiveOverlayItem {
  id: string;
  text: string;
  priority: Priority;
  layer: DanmakuLayer;
  group?: string;
  expires_at: number;
}

let liveOverlay: LiveOverlayItem[] = [];
const sseClients = new Set<Response>();
let autoAmbientSec = 0;
let autoAmbientTimer: NodeJS.Timeout | null = null;

function restartAutoAmbientTimer(): void {
  if (autoAmbientTimer) {
    clearInterval(autoAmbientTimer);
    autoAmbientTimer = null;
  }
  if (autoAmbientSec <= 0) return;
  autoAmbientTimer = setInterval(() => {
    if (sseClients.size === 0) return;
    const picked = corpus.sample({
      scene: Math.random() < 0.6 ? "ambient" : undefined,
      preferredTone: liteEngine.persona,
    });
    if (!picked) return;
    const dm = new Danmaku({
      text: picked.text,
      layer: DanmakuLayer.AMBIENT,
      priority: Math.random() < 0.35 ? Priority.P1 : Priority.P2,
      ttl_ms: 5200,
      created_ns: nowPerfNs(),
      dedup_key: `auto:${picked.id}:${Date.now()}`,
    });
    pushLiveDanmaku(dm, picked.group);
  }, autoAmbientSec * 1000);
}

function pruneLiveOverlay(): void {
  const now = Date.now();
  liveOverlay = liveOverlay.filter((d) => d.expires_at > now);
}

function broadcastSse(event: string, data: unknown): void {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

function pushLiveDanmaku(danmaku: Danmaku, group?: string): LiveOverlayItem {
  pruneLiveOverlay();
  const item: LiveOverlayItem = {
    id: `dm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text: danmaku.text,
    priority: danmaku.priority,
    layer: danmaku.layer,
    group,
    expires_at: Date.now() + danmaku.ttl_ms,
  };
  if (danmaku.priority === Priority.P0) {
    liveOverlay = liveOverlay.filter((d) => d.priority !== Priority.P0);
  }
  liveOverlay.push(item);
  if (liveOverlay.length > 10) {
    liveOverlay = liveOverlay.slice(-10);
  }
  broadcastSse("danmaku", item);
  return item;
}

const profilePath = path.resolve(
  ROOT_DIR,
  process.env.PROFILE_PATH || "config/profiles/1920x1080@100.json"
);

function readCurrentProfile() {
  try {
    const raw = fs.readFileSync(profilePath, "utf-8");
    return parseProfile(JSON.parse(raw));
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

function percentile(data: number[], q: number): number {
  if (data.length === 0) return 0;
  const ordered = [...data].sort((a, b) => a - b);
  const idx = Math.min(ordered.length - 1, Math.floor(q * ordered.length));
  return ordered[idx];
}

const app = express();
app.use(express.json({ limit: "8mb" }));
app.use(express.static(path.join(ROOT_DIR, "public")));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    runtime: "node",
    state: danmakuApp.stateMachine.state,
    rules_count: danmakuApp.ruleset.rules.length,
    corpus_count: corpus.items.length,
  });
});

app.get("/api/config", (_req, res) => {
  res.json({
    settings: danmakuApp.settings,
    profile_path: process.env.PROFILE_PATH || "config/profiles/1920x1080@100.json",
    profile: readCurrentProfile(),
  });
});

// ---- 实时 SSE 覆盖层推流 ----
app.get("/api/overlay/stream", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  pruneLiveOverlay();
  res.write(`event: init\ndata: ${JSON.stringify({ items: liveOverlay })}\n\n`);
  sseClients.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 20_000);

  req.on("close", () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
});

app.get("/api/overlay/active", (_req, res) => {
  pruneLiveOverlay();
  const nowNs = nowPerfNs();
  res.json({
    now_ns: nowNs,
    live: liveOverlay,
    active: danmakuApp.active(nowNs).map((d) => d.toJSON()),
    scheduler: danmakuApp.scheduler.stats(),
  });
});

app.post("/api/overlay/tick", (_req, res) => {
  pruneLiveOverlay();
  const nowNs = nowPerfNs();
  const expired = danmakuApp.tick(nowNs);
  res.json({
    expired,
    live: liveOverlay,
    active: danmakuApp.active(nowNs).map((d) => d.toJSON()),
    scheduler: danmakuApp.scheduler.stats(),
  });
});

app.post("/api/overlay/clear", (_req, res) => {
  danmakuApp.scheduler.clear();
  liveOverlay = [];
  broadcastSse("clear", { cleared: true });
  res.json({ cleared: true, live: [], active: [] });
});

// ---- 极简玩法：语料库 + 团体权重 + 接龙触发 ----
app.get("/api/corpus", (_req, res) => {
  res.json({
    groups: corpus.groups,
    items: corpus.items,
    stats: corpus.stats(),
    persona: liteEngine.persona,
    chain_enabled: liteEngine.chainEnabled,
    density: liteEngine.density,
    auto_ambient_sec: autoAmbientSec,
  });
});

app.post("/api/corpus/weights", (req, res) => {
  const weights = req.body?.weights;
  if (weights && typeof weights === "object") {
    corpus.setWeights(weights as Record<string, number>);
  }
  res.json({ weights: corpus.weights, stats: corpus.stats() });
});

app.patch("/api/corpus/groups/:id", (req, res) => {
  const rawKw = req.body?.keywords;
  const keywords = Array.isArray(rawKw)
    ? rawKw.map(String)
    : typeof rawKw === "string"
      ? rawKw.split(/[,，、\s]+/)
      : [];
  const updated = corpus.updateGroupKeywords(req.params.id, keywords);
  if (!updated) {
    res.status(404).json({ error: "未找到该团体分组" });
    return;
  }
  res.json({ group: updated, groups: corpus.groups });
});

app.post("/api/corpus/items", (req, res) => {
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
  const result = corpus.addItems(rawItems);
  res.json({ ...result, stats: corpus.stats(), items: corpus.items });
});

app.patch("/api/corpus/items/:id", (req, res) => {
  const enabled = Boolean(req.body?.enabled);
  const updated = corpus.toggleItem(req.params.id, enabled);
  if (!updated) {
    res.status(404).json({ error: "未找到该弹幕" });
    return;
  }
  res.json({ item: updated, stats: corpus.stats() });
});

app.delete("/api/corpus/items/:id", (req, res) => {
  const removed = corpus.removeItem(req.params.id);
  if (!removed) {
    res.status(404).json({ error: "未找到该弹幕" });
    return;
  }
  res.json({ removed: true, stats: corpus.stats() });
});

// ---- B站视频搜索、弹幕爬取（按 BV 号）与 XML 导入清洗 ----
app.post("/api/bilibili/search", async (req, res) => {
  const keyword = typeof req.body?.keyword === "string" ? req.body.keyword.trim() : "";
  const page = Number(req.body?.page ?? 1) || 1;
  try {
    const results = await searchBilibiliVideos(keyword, page);
    res.json({ ok: true, results });
  } catch (err) {
    res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
});

app.post("/api/bilibili/fetch", async (req, res) => {
  const bvidInput = typeof req.body?.bvid === "string" ? req.body.bvid.trim() : "";
  const defaultGroup = typeof req.body?.group === "string" ? req.body.group : "common";
  const partParam = req.body?.part === "all" ? "all" : Number(req.body?.part ?? 1) || 1;
  const extraNoise = Array.isArray(req.body?.extra_noise)
    ? req.body.extra_noise.map(String)
    : [];

  try {
    const fetched = await fetchBilibiliVideoDanmaku(bvidInput, partParam);
    const cleaned = cleanAndBucketDanmaku(fetched.raw, {
      defaultGroup,
      groupKeywords: corpus.groupKeywordsMap(),
      extraNoiseWords: extraNoise,
    });
    res.json({
      ok: true,
      bvid: fetched.bvid,
      cid: fetched.cid,
      title: fetched.title,
      owner: fetched.owner,
      parts_fetched: fetched.parts_fetched,
      ...cleaned,
    });
  } catch (err) {
    res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
});

app.post("/api/bilibili/clean-xml", (req, res) => {
  const xmlText = typeof req.body?.xml === "string" ? req.body.xml : "";
  const defaultGroup = typeof req.body?.group === "string" ? req.body.group : "common";
  const extraNoise = Array.isArray(req.body?.extra_noise)
    ? req.body.extra_noise.map(String)
    : [];

  if (!xmlText.trim()) {
    res.status(400).json({ ok: false, error: "XML 内容为空" });
    return;
  }

  const raw = parseBiliXml(xmlText);
  const cleaned = cleanAndBucketDanmaku(raw, {
    defaultGroup,
    groupKeywords: corpus.groupKeywordsMap(),
    extraNoiseWords: extraNoise,
  });
  res.json({ ok: true, ...cleaned });
});

// ---- 极简触发 + 弹幕接龙 + 战报 ----
app.post("/api/lite/config", (req, res) => {
  const p = req.body?.persona;
  if (p === "all" || p === "roast" || p === "helpful" || p === "data" || p === "hype") {
    liteEngine.persona = p as PersonaMode;
  }
  if (typeof req.body?.chain_enabled === "boolean") {
    liteEngine.chainEnabled = req.body.chain_enabled;
  }
  const d = req.body?.density;
  if (d === "light" || d === "normal" || d === "storm") {
    liteEngine.density = d as DensityMode;
  }
  if (req.body?.auto_ambient_sec !== undefined) {
    const sec = Number(req.body.auto_ambient_sec);
    if (Number.isFinite(sec)) {
      autoAmbientSec = Math.max(0, Math.min(120, Math.round(sec)));
      restartAutoAmbientTimer();
    }
  }
  res.json({
    persona: liteEngine.persona,
    chain_enabled: liteEngine.chainEnabled,
    density: liteEngine.density,
    auto_ambient_sec: autoAmbientSec,
  });
});

app.post("/api/lite/trigger", (req, res) => {
  const body = (req.body ?? {}) as LiteTriggerInput;
  const nowNs = nowPerfNs();
  const result = liteEngine.evaluate(body, corpus, Date.now(), nowNs);

  const pushedPrimary: LiveOverlayItem[] = [];
  for (const d of result.primary) {
    danmakuApp.scheduler.submit(d, nowNs);
    pushedPrimary.push(pushLiveDanmaku(d, result.sampled_group));
  }

  for (const follow of result.chain) {
    setTimeout(() => {
      pushLiveDanmaku(follow.danmaku, follow.source_group);
    }, follow.delay_ms);
  }

  danmakuApp.logger.log({
    kind: "lite.trigger",
    scene: body.scene ?? "ambient",
    text: body.text ?? "",
    matched_rule: result.matched_rule ?? null,
    sampled_group: result.sampled_group ?? null,
    primary: result.primary.map((d) => d.text),
    chain: result.chain.map((c) => c.danmaku.text),
  });

  res.json({
    matched_rule: result.matched_rule ?? null,
    sampled_group: result.sampled_group ?? null,
    strategy: result.strategy ?? null,
    primary: pushedPrimary,
    chain_preview: result.chain.map((c) => ({
      delay_ms: c.delay_ms,
      text: c.danmaku.text,
      priority: c.danmaku.priority,
      group: c.source_group,
    })),
    summary: liteEngine.getTitleSummary(),
  });
});

app.get("/api/lite/strategies", (_req, res) => {
  res.json({ strategies: STRATEGY_CATALOG });
});

app.get("/api/lite/catalog", (_req, res) => {
  res.json({
    strategies: STRATEGY_CATALOG,
    bonds: BOND_CATALOG,
    environments: ENVIRONMENT_CATALOG,
  });
});

app.get("/api/lite/summary", (_req, res) => {
  res.json(liteEngine.getTitleSummary());
});

app.post("/api/lite/reset", (_req, res) => {
  liteEngine.resetStats();
  res.json(liteEngine.getTitleSummary());
});

// ---- 保留原始规则引擎 / 事件 / 状态机 / 基准兼容接口 ----
app.get("/api/rules", (_req, res) => {
  const rulesFile = path.resolve(ROOT_DIR, danmakuApp.settings.rules_path);
  let rawYaml = "";
  try {
    rawYaml = fs.readFileSync(rulesFile, "utf-8");
  } catch {
    rawYaml = "";
  }
  res.json({
    version: danmakuApp.ruleset.version,
    rules: danmakuApp.ruleset.rules,
    raw_yaml: rawYaml,
  });
});

app.post("/api/rules/check", (req, res) => {
  const yamlText = typeof req.body?.yaml === "string" ? req.body.yaml : "";
  const format = req.body?.format === "json" ? "json" : "yaml";
  try {
    const ruleset = loadRulesetFromText(yamlText, format);
    res.json({
      valid: true,
      version: ruleset.version,
      count: ruleset.rules.length,
      rules: ruleset.rules,
    });
  } catch (err) {
    res.status(400).json({
      valid: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
});

app.post("/api/rules/reload", (req, res) => {
  const yamlText = typeof req.body?.yaml === "string" ? req.body.yaml : "";
  const format = req.body?.format === "json" ? "json" : "yaml";
  try {
    const ruleset = loadRulesetFromText(yamlText, format);
    danmakuApp.reloadRules(ruleset);
    res.json({
      reloaded: true,
      version: ruleset.version,
      count: ruleset.rules.length,
      rules: ruleset.rules,
    });
  } catch (err) {
    res.status(400).json({
      reloaded: false,
      kept_version: danmakuApp.ruleset.version,
      error: err instanceof Error ? err.message : String(err),
    });
  }
});

app.post("/api/events", (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const nowNs = nowPerfNs();
  const type = typeof body.type === "string" && body.type ? body.type : "option.appeared";
  const screen = typeof body.screen === "string" && body.screen ? body.screen : "EVENT_CHOICE";
  const confidence = typeof body.confidence === "number" ? body.confidence : 0.95;
  const payload =
    body.payload && typeof body.payload === "object" && !Array.isArray(body.payload)
      ? (body.payload as Record<string, unknown>)
      : {};

  const event = GameEvent.create({ type, screen, ts_ns: nowNs, payload, confidence });
  danmakuApp.tick(nowNs);
  const produced = danmakuApp.handleEvent(event, nowNs);
  for (const d of produced) {
    pushLiveDanmaku(d, "rule");
  }

  res.json({
    event_id: event.event_id,
    produced: produced.map((d) => d.toJSON()),
    active: danmakuApp.active(nowNs).map((d) => d.toJSON()),
    scheduler: danmakuApp.scheduler.stats(),
  });
});

app.get("/api/state-machine", (_req, res) => {
  res.json(danmakuApp.stateMachine.snapshot());
});

app.post("/api/state-machine/feed", (req, res) => {
  const screenVal = typeof req.body?.screen === "string" ? req.body.screen : Screen.UNKNOWN;
  const screen = Object.values(Screen).includes(screenVal as Screen)
    ? (screenVal as Screen)
    : Screen.UNKNOWN;
  const confidence = typeof req.body?.confidence === "number" ? req.body.confidence : 0.9;
  const nowNs = typeof req.body?.ts_ns === "number" ? req.body.ts_ns : nowPerfNs();
  const changed = danmakuApp.stateMachine.feed({ screen, confidence, ts_ns: nowNs }, nowNs);
  res.json({ changed, ...danmakuApp.stateMachine.snapshot() });
});

app.post("/api/benchmark", (req, res) => {
  const triggersRaw = Number(req.body?.triggers ?? 20);
  const triggers = Math.max(1, Math.min(2000, Number.isFinite(triggersRaw) ? triggersRaw : 20));
  const benchApp = new DanmakuApp({
    settings: danmakuApp.settings,
    ruleset: danmakuApp.ruleset,
    logger: new TelemetryLogger(0, true),
  });
  const durations: number[] = [];
  for (let i = 0; i < triggers; i++) {
    const now = nowPerfNs();
    const event = GameEvent.create({
      type: "option.appeared",
      screen: "EVENT_CHOICE",
      ts_ns: now,
      payload: { index: 1, title: "伤害增幅", numbers: { percent: 99 } },
      confidence: 0.95,
    });
    const start = performance.now();
    benchApp.handleEvent(event, now);
    durations.push(performance.now() - start);
  }
  res.json({
    triggers,
    rule_ms_p50: Number(percentile(durations, 0.5).toFixed(3)),
    rule_ms_p95: Number(percentile(durations, 0.95).toFixed(3)),
    rule_ms_max: Number((durations.length ? Math.max(...durations) : 0).toFixed(3)),
  });
});

app.get("/api/telemetry", (req, res) => {
  const limitRaw = Number(req.query.limit ?? 30);
  const limit = Math.max(1, Math.min(200, Number.isFinite(limitRaw) ? limitRaw : 30));
  res.json({ records: danmakuApp.logger.tail(limit) });
});

app.post("/api/capture/probe", (_req, res) => {
  res.status(501).json({
    error: "Not yet migrated: Windows WGC window capture is not available in Web runtime",
  });
});

app.post("/api/llm/complete", (_req, res) => {
  res.status(501).json({
    error: "Not enabled: Lite mode uses curated Bilibili corpus + local rules without cloud LLM",
  });
});

app.listen(PORT, HOST, () => {
  console.log(`[cw-danmaku] listening on http://${HOST}:${PORT}`);
});
