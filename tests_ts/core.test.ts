import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { DanmakuApp } from "../src/cw_danmaku/app.js";
import {
  cleanAndBucketDanmaku,
  extractBvid,
  parseBiliXml,
} from "../src/cw_danmaku/bilibili.js";
import { DanmakuCorpus } from "../src/cw_danmaku/corpus.js";
import { LiteDanmakuEngine } from "../src/cw_danmaku/lite_engine.js";
import { Danmaku, DanmakuLayer, GameEvent, Priority, Screen, State } from "../src/cw_danmaku/models.js";
import { DanmakuScheduler } from "../src/cw_danmaku/overlay/scheduler.js";
import { StateMachine } from "../src/cw_danmaku/perception/state_machine.js";
import { RuleEngine, evalCondition, render, resolve } from "../src/cw_danmaku/rules/engine.js";
import { loadRuleset } from "../src/cw_danmaku/rules/loader.js";
import { loadMiniYaml } from "../src/cw_danmaku/rules/miniyaml.js";
import { TelemetryLogger } from "../src/cw_danmaku/telemetry/logger.js";

const DEFAULT_RULES = path.resolve("data/rules/default.yaml");
const DEFAULT_CORPUS = path.resolve("data/danmaku_corpus.json");

test("MiniYaml parses scalars, nested maps, flow lists", () => {
  const data = loadMiniYaml(
    'a: 1\nb: 2.5\nc: true\nd: null\ne: "文字 # 不是注释"\nf: [1, 2, 3]\n'
  ) as Record<string, unknown>;
  assert.equal(data.a, 1);
  assert.equal(data.b, 2.5);
  assert.equal(data.c, true);
  assert.equal(data.d, null);
  assert.equal(data.e, "文字 # 不是注释");
  assert.deepEqual(data.f, [1, 2, 3]);
});

test("RuleEngine loads default ruleset and matches P0/P1 rules", () => {
  const ruleset = loadRuleset(DEFAULT_RULES);
  assert.equal(ruleset.version, 1);
  assert.equal(ruleset.rules.length, 2);

  const engine = new RuleEngine(ruleset);
  const event = GameEvent.create({
    type: "option.appeared",
    screen: "EVENT_CHOICE",
    ts_ns: 1_000_000_000,
    payload: { index: 1, title: "伤害增幅", numbers: { percent: 99 } },
    confidence: 0.95,
  });

  assert.equal(resolve(event, "title"), "伤害增幅");
  assert.equal(resolve(event, "numbers.percent"), 99);
  assert.equal(render("伤害增幅 {numbers.percent}%", event), "伤害增幅 99%");
  assert.equal(evalCondition({ field: "numbers.percent", op: "gte", value: 90 }, event), true);

  const hits = engine.match(event);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].priority, Priority.P0);
  assert.match(hits[0].text, /99%/);
});

test("DanmakuScheduler enforces preemption, dedup, cap, and TTL", () => {
  const sched = new DanmakuScheduler();
  const mk = (p: Priority, key: string, ts: number, ttl = 5000) =>
    new Danmaku({
      text: `t-${p}-${key}`,
      layer: DanmakuLayer.FORMULA,
      priority: p,
      created_ns: ts,
      ttl_ms: ttl,
      dedup_key: key,
    });

  assert.equal(sched.submit(mk(Priority.P1, "a", 0), 0), true);
  assert.equal(sched.submit(mk(Priority.P2, "b", 0), 0), true);
  assert.equal(sched.submit(mk(Priority.P0, "warn", 0), 0), true);
  assert.equal(sched.laneCount(Priority.P1), 0);
  assert.equal(sched.laneCount(Priority.P2), 0);
  assert.equal(sched.laneCount(Priority.P0), 1);

  assert.equal(sched.submit(mk(Priority.P1, "dup", 1_000_000_000), 1_000_000_000), true);
  assert.equal(sched.submit(mk(Priority.P1, "dup", 2_000_000_000), 2_000_000_000), false);
});

test("StateMachine enforces 2-frame enter, 3-frame exit, and UNKNOWN hold", () => {
  const sm = new StateMachine();
  assert.equal(sm.state, State.BOOT);
  assert.equal(sm.onWindowFound(0), State.WAIT_GAME);
  assert.equal(sm.onClientStable(0), State.IN_GAME);

  assert.equal(sm.feed({ screen: Screen.EVENT_CHOICE, confidence: 0.9, ts_ns: 0 }, 0), null);
  assert.equal(sm.feed({ screen: Screen.EVENT_CHOICE, confidence: 0.9, ts_ns: 1 }, 1), State.EVENT_CHOICE);

  assert.equal(sm.feed({ screen: Screen.IN_GAME, confidence: 0.9, ts_ns: 2 }, 2), null);
  assert.equal(sm.feed({ screen: Screen.IN_GAME, confidence: 0.9, ts_ns: 3 }, 3), null);
  assert.equal(sm.feed({ screen: Screen.IN_GAME, confidence: 0.9, ts_ns: 4 }, 4), State.IN_GAME);

  assert.equal(sm.feed({ screen: Screen.UNKNOWN, confidence: 0.1, ts_ns: 0 }, 0), null);
  assert.equal(sm.feed({ screen: Screen.UNKNOWN, confidence: 0.1, ts_ns: 1_600_000_000 }, 1_600_000_000), State.UNKNOWN);
});

test("DanmakuApp handles event and records telemetry", () => {
  const app = new DanmakuApp({
    ruleset: loadRuleset(DEFAULT_RULES),
    logger: new TelemetryLogger(50),
  });
  const ev = GameEvent.create({
    type: "option.appeared",
    screen: "EVENT_CHOICE",
    ts_ns: 1_000_000_000,
    payload: { index: 1, title: "伤害增幅", numbers: { percent: 99 } },
    confidence: 0.95,
  });
  const produced = app.handleEvent(ev);
  assert.equal(produced.length, 1);
  assert.equal(app.active()[0].priority, Priority.P0);
  assert.ok(app.logger.tail(10).some((r) => r.kind === "event.handled"));
});

test("Bilibili XML parser, cleaner, and group/scene bucketing", () => {
  assert.equal(extractBvid("https://www.bilibili.com/video/BV1xx411c7mD/?p=2"), "BV1xx411c7mD");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><i>
    <d p="12.5,1,25,16777215,1700000000,0,abc,1">主播三连了</d>
    <d p="15.0,1,25,16777215,1700000001,0,abc,2">50块利息吃满再D牌</d>
    <d p="16.0,1,25,16777215,1700000002,0,abc,3">50块利息吃满再D牌</d>
    <d p="20.0,1,25,16777215,1700000003,0,abc,4">熙哥这波增伤90%必寄</d>
    <d p="21.0,1,25,16777215,1700000004,0,abc,5">666</d>
  </i>`;
  const raw = parseBiliXml(xml);
  assert.equal(raw.length, 5);

  const cleaned = cleanAndBucketDanmaku(raw, {
    defaultGroup: "common",
    groupKeywords: { nianxi: ["熙哥", "念熙"] },
  });
  assert.equal(cleaned.candidates.length, 2);
  const eco = cleaned.candidates.find((c) => c.text.includes("利息"));
  const nx = cleaned.candidates.find((c) => c.text.includes("熙哥"));
  assert.equal(eco?.count, 2);
  assert.equal(eco?.suggested_scene, "economy");
  assert.equal(eco?.suggested_group, "common");
  assert.equal(nx?.suggested_group, "nianxi");
});

test("DanmakuCorpus strictly excludes 0% weight groups and LiteDanmakuEngine emits chain", () => {
  const tmpFile = path.join(os.tmpdir(), `cw-corpus-${Date.now()}.json`);
  fs.copyFileSync(DEFAULT_CORPUS, tmpFile);
  const corpus = new DanmakuCorpus(tmpFile);
  corpus.setWeights({ common: 0, nianxi: 100, dixia: 0, heiri: 0 });

  for (let i = 0; i < 15; i++) {
    const picked = corpus.sample({ scene: "strategy" });
    assert.ok(picked);
    assert.equal(picked.group, "nianxi");
  }

  const engine = new LiteDanmakuEngine();
  engine.density = "storm";
  const res = engine.evaluate(
    { scene: "hazard", text: "4星遭遇战" },
    corpus,
    10_000,
    10_000_000_000
  );
  assert.equal(res.matched_rule, "encounter_hazard");
  assert.equal(res.primary[0].priority, Priority.P0);
  assert.ok(res.chain.length >= 3);

  const stratRes = engine.evaluate(
    { scene: "strategy", strategy_id: "changxian", text: "长线利好" },
    corpus,
    20_000,
    20_000_000_000
  );
  assert.equal(stratRes.matched_rule, "strategy_changxian");
  assert.equal(stratRes.strategy?.name, "长线利好");

  corpus.setWeights({ common: 100, nianxi: 0, dixia: 0, heiri: 0 });
  const bondRes = engine.evaluate(
    { scene: "strategy", strategy_id: "qianxing", text: "千星商会" },
    corpus,
    30_000,
    30_000_000_000
  );
  assert.equal(bondRes.matched_rule, "bond_qianxing");
  assert.equal(bondRes.strategy?.name, "千星商会");

  const updated = corpus.updateGroupKeywords("nianxi", ["念熙", "老念"]);
  assert.deepEqual(updated?.keywords, ["念熙", "老念"]);
  fs.unlinkSync(tmpFile);
});
