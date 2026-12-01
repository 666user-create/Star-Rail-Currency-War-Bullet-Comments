import fs from "node:fs";
import path from "node:path";
import { GroupId, SceneBucket } from "./bilibili.js";

export type DanmakuTone = "roast" | "helpful" | "data" | "hype";

export interface GroupConfig {
  id: GroupId;
  name: string;
  description: string;
  default_weight: number;
  keywords: string[];
}

export interface CorpusItem {
  id: string;
  text: string;
  group: GroupId;
  scene: SceneBucket;
  tone: DanmakuTone;
  likes: number;
  enabled: boolean;
  source_bvid?: string;
}

export interface CorpusFile {
  groups: GroupConfig[];
  items: CorpusItem[];
}

export class DanmakuCorpus {
  private filePath: string;
  groups: GroupConfig[] = [];
  items: CorpusItem[] = [];
  weights: Record<string, number> = {};
  private recentIds: string[] = [];

  constructor(filePath = path.resolve("data/danmaku_corpus.json")) {
    this.filePath = filePath;
    this.load();
  }

  load(): void {
    try {
      const raw = fs.readFileSync(this.filePath, "utf-8");
      const parsed = JSON.parse(raw) as CorpusFile;
      this.groups = Array.isArray(parsed.groups) ? parsed.groups : [];
      this.items = Array.isArray(parsed.items) ? parsed.items : [];
    } catch {
      this.groups = [
        { id: "common", name: "通用游戏包", description: "通用梗", default_weight: 50, keywords: [] },
        { id: "nianxi", name: "念熙", description: "念熙梗", default_weight: 35, keywords: ["念熙"] },
        { id: "dixia", name: "地下星铁组织", description: "地下星铁组织梗", default_weight: 0, keywords: ["地下"] },
        { id: "heiri", name: "黑日狮鹫", description: "黑日狮鹫梗", default_weight: 0, keywords: ["黑日", "狮鹫"] },
      ];
      this.items = [];
    }
    for (const g of this.groups) {
      if (this.weights[g.id] === undefined) {
        this.weights[g.id] = g.default_weight;
      }
    }
  }

  save(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(
        this.filePath,
        JSON.stringify({ groups: this.groups, items: this.items }, null, 2),
        "utf-8"
      );
    } catch {
      // 只读容器环境兜底保留内存态
    }
  }

  setWeights(next: Record<string, number>): void {
    for (const [gid, val] of Object.entries(next)) {
      const n = Number(val);
      if (Number.isFinite(n)) {
        this.weights[gid] = Math.max(0, Math.min(100, Math.round(n)));
      }
    }
  }

  updateGroupKeywords(gid: string, keywords: string[]): GroupConfig | null {
    const found = this.groups.find((g) => g.id === gid);
    if (!found) return null;
    found.keywords = keywords.map((k) => k.trim()).filter(Boolean);
    this.save();
    return found;
  }

  groupKeywordsMap(): Record<string, string[]> {
    const out: Record<string, string[]> = {};
    for (const g of this.groups) {
      out[g.id] = g.keywords ?? [];
    }
    return out;
  }

  addItems(
    newItems: Array<{
      text: string;
      group: GroupId;
      scene: SceneBucket;
      tone?: DanmakuTone;
      likes?: number;
      source_bvid?: string;
    }>
  ): { added: number; skipped_duplicates: number } {
    const existingTexts = new Set(this.items.map((i) => i.text.trim()));
    let added = 0;
    let skipped = 0;
    for (const item of newItems) {
      const text = item.text.trim();
      if (!text || existingTexts.has(text)) {
        skipped += 1;
        continue;
      }
      existingTexts.add(text);
      this.items.push({
        id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        text,
        group: item.group || "common",
        scene: item.scene || "ambient",
        tone: item.tone || "hype",
        likes: item.likes ?? 1,
        enabled: true,
        source_bvid: item.source_bvid,
      });
      added += 1;
    }
    if (added > 0) this.save();
    return { added, skipped_duplicates: skipped };
  }

  removeItem(id: string): boolean {
    const before = this.items.length;
    this.items = this.items.filter((i) => i.id !== id);
    if (this.items.length !== before) {
      this.save();
      return true;
    }
    return false;
  }

  toggleItem(id: string, enabled: boolean): CorpusItem | null {
    const found = this.items.find((i) => i.id === id);
    if (!found) return null;
    found.enabled = enabled;
    this.save();
    return found;
  }

  /**
   * 按团体权重、关键词命中与场景桶抽取一条弹幕；
   * 权重为 0 的团体绝不会出现；仅当选中场景为空时才退化到 ambient。
   */
  sample(options: {
    scene?: SceneBucket;
    preferredTone?: DanmakuTone | "all";
    keyword?: string;
    excludeTexts?: string[];
  } = {}): CorpusItem | null {
    const exclude = new Set(options.excludeTexts ?? []);
    const activeItems = this.items.filter(
      (item) =>
        item.enabled &&
        (this.weights[item.group] ?? 0) > 0 &&
        !exclude.has(item.text)
    );
    if (activeItems.length === 0) return null;

    const kw = (options.keyword ?? "").trim();
    const kwMatched =
      kw.length >= 2
        ? activeItems.filter((i) => i.text.includes(kw))
        : [];

    let pool =
      kwMatched.length > 0
        ? kwMatched
        : options.scene
          ? activeItems.filter((i) => i.scene === options.scene)
          : activeItems;
    if (pool.length === 0) {
      pool = activeItems.filter((i) => i.scene === "ambient");
    }
    if (pool.length === 0) {
      pool = activeItems;
    }

    // 尽量避开最近刚发过的弹幕
    const nonRecent = pool.filter((i) => !this.recentIds.includes(i.id));
    if (nonRecent.length > 0) pool = nonRecent;

    // 性格与热度加权
    const scored = pool.map((item) => {
      const groupWeight = Math.max(1, this.weights[item.group] ?? 0);
      const toneBoost =
        options.preferredTone &&
        options.preferredTone !== "all" &&
        item.tone === options.preferredTone
          ? 2.2
          : 1.0;
      const likeBoost = 1 + Math.min(2, Math.log10(Math.max(1, item.likes)));
      const kwBoost = kw.length >= 2 && item.text.includes(kw) ? 4.0 : 1.0;
      return { item, weight: groupWeight * toneBoost * likeBoost * kwBoost };
    });

    const total = scored.reduce((acc, s) => acc + s.weight, 0);
    let r = Math.random() * total;
    let chosen = scored[0].item;
    for (const s of scored) {
      r -= s.weight;
      if (r <= 0) {
        chosen = s.item;
        break;
      }
    }

    this.recentIds.push(chosen.id);
    if (this.recentIds.length > 15) this.recentIds.shift();
    return chosen;
  }

  stats() {
    const byGroup: Record<string, number> = {};
    const byScene: Record<string, number> = {};
    for (const item of this.items) {
      byGroup[item.group] = (byGroup[item.group] ?? 0) + 1;
      byScene[item.scene] = (byScene[item.scene] ?? 0) + 1;
    }
    return {
      total: this.items.length,
      by_group: byGroup,
      by_scene: byScene,
      weights: this.weights,
    };
  }
}
