import zlib from "node:zlib";

export type GroupId = "common" | "nianxi" | "dixia" | "heiri" | string;
export type SceneBucket =
  | "strategy"
  | "economy"
  | "hazard"
  | "combat"
  | "equip"
  | "ambient";

export interface RawBiliDanmaku {
  time_s: number;
  text: string;
}

export interface CleanedDanmakuCandidate {
  text: string;
  count: number;
  sample_time_s: number;
  suggested_group: GroupId;
  suggested_scene: SceneBucket;
}

const DEFAULT_NOISE_WORDS = [
  "主播",
  "up主",
  "UP主",
  "up",
  "UP",
  "三连",
  "投币",
  "点赞",
  "收藏",
  "关注",
  "bgm",
  "BGM",
  "几点了",
  "打卡",
  "前排",
  "第一",
  "空降",
  "封面",
  "录屏",
  "下饭",
  "弹幕护体",
  "来了",
  "签到",
  "催更",
  "晚安",
  "早安",
];

const SCENE_KEYWORDS: Array<[SceneBucket, string[]]> = [
  ["hazard", ["遭遇战", "4星遭遇", "翻车", "暴毙", "秒杀", "寄了", "要寄", "太痛", "坐牢", "重开", "双倍扣血"]],
  [
    "strategy",
    [
      "入画奇航",
      "奇遇",
      "主角光环",
      "茶歇",
      "长线利好",
      "阿哈大悦",
      "独乐乐",
      "星徽大使",
      "叽米",
      "独家代言",
      "扩张的代价",
      "采购专员",
      "红钻闪耀",
      "红钻",
      "公司军火更新",
      "阿哈",
      "欢愉",
      "幻月游戏",
      "奇兽花园",
      "开拓银轨",
      "黄金大饭店",
      "千星商会",
      "彩虹时代",
      "银金彩",
      "头彩",
      "尾彩",
      "投资",
      "策略",
      "棱彩",
    ],
  ],
  ["economy", ["金币", "利息", "d牌", "D牌", "刷新", "梭哈", "人口", "经验", "商店", "锁", "蠕动", "备战席", "8本", "9本"]],
  ["equip", ["装备", "合成", "二合一", "进阶装备", "简易装备", "阿哈装备", "武装箱", "前台", "后台", "站位", "羁绊", "升星", "三星", "星徽"]],
  ["combat", ["血量", "生命", "行动值", "回合", "boss", "Boss", "BOSS", "清场", "那刻夏", "火花", "真珠", "翡翠"]],
];

export function extractBvid(input: string): string | null {
  const match = input.match(/BV[0-9A-Za-z]{10}/);
  return match ? match[0] : null;
}

function unescapeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)));
}

export function parseBiliXml(xmlText: string): RawBiliDanmaku[] {
  const results: RawBiliDanmaku[] = [];
  const tagRe = /<d\s+p="([^"]+)"[^>]*>([\s\S]*?)<\/d>/g;
  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(xmlText)) !== null) {
    const pParts = match[1].split(",");
    const timeS = Number.parseFloat(pParts[0] || "0");
    const text = unescapeXmlEntities(match[2]).trim();
    if (text) {
      results.push({
        time_s: Number.isFinite(timeS) ? timeS : 0,
        text,
      });
    }
  }
  return results;
}

export function classifyScene(text: string): SceneBucket {
  for (const [scene, words] of SCENE_KEYWORDS) {
    if (words.some((w) => text.includes(w))) {
      return scene;
    }
  }
  return "ambient";
}

export function classifyGroup(
  text: string,
  defaultGroup: GroupId,
  groupKeywords: Record<string, string[]>
): GroupId {
  for (const [gid, words] of Object.entries(groupKeywords)) {
    if (gid === "common") continue;
    if (words.some((w) => w && text.includes(w))) {
      return gid;
    }
  }
  return defaultGroup;
}

export function cleanAndBucketDanmaku(
  rawList: RawBiliDanmaku[],
  options: {
    defaultGroup?: GroupId;
    groupKeywords?: Record<string, string[]>;
    extraNoiseWords?: string[];
    minLen?: number;
    maxLen?: number;
    limit?: number;
  } = {}
): {
  total_raw: number;
  filtered_out: number;
  candidates: CleanedDanmakuCandidate[];
} {
  const defaultGroup = options.defaultGroup ?? "common";
  const groupKeywords = options.groupKeywords ?? {};
  const noiseWords = [...DEFAULT_NOISE_WORDS, ...(options.extraNoiseWords ?? [])];
  const minLen = options.minLen ?? 2;
  const maxLen = options.maxLen ?? 28;
  const limit = options.limit ?? 300;

  const map = new Map<string, { count: number; sampleTime: number }>();
  let filteredOut = 0;

  for (const item of rawList) {
    const text = item.text.replace(/\s+/g, " ").trim();
    if (text.length < minLen || text.length > maxLen) {
      filteredOut += 1;
      continue;
    }
    // 剔除纯数字/纯标点/常见刷屏字符
    if (/^[\d\s.,!?！？。，~～+\-*/=]+$/.test(text)) {
      filteredOut += 1;
      continue;
    }
    if (/^[623hHaA啊哈呃]+$/.test(text)) {
      filteredOut += 1;
      continue;
    }
    if (noiseWords.some((w) => w && text.includes(w))) {
      filteredOut += 1;
      continue;
    }

    const existing = map.get(text);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(text, { count: 1, sampleTime: item.time_s });
    }
  }

  const candidates: CleanedDanmakuCandidate[] = [];
  for (const [text, info] of map.entries()) {
    candidates.push({
      text,
      count: info.count,
      sample_time_s: Number(info.sampleTime.toFixed(1)),
      suggested_group: classifyGroup(text, defaultGroup, groupKeywords),
      suggested_scene: classifyScene(text),
    });
  }

  candidates.sort((a, b) => b.count - a.count || a.text.length - b.text.length);

  return {
    total_raw: rawList.length,
    filtered_out: filteredOut,
    candidates: candidates.slice(0, limit),
  };
}

export interface BiliSearchVideo {
  bvid: string;
  title: string;
  author: string;
  play: number;
  danmaku: number;
  duration: string;
}

async function buildBiliHeaders(referer = "https://www.bilibili.com/"): Promise<Record<string, string>> {
  let cookie = "";
  try {
    const spiRes = await fetch("https://api.bilibili.com/x/frontend/finger/spi", {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(6_000),
    });
    if (spiRes.ok) {
      const spi = (await spiRes.json()) as { data?: { b_3?: string; b_4?: string } };
      if (spi.data?.b_3) {
        cookie = `buvid3=${spi.data.b_3}; buvid4=${spi.data.b_4 || ""}`;
      }
    }
  } catch {
    // 忽略 SPI 失败，继续无 cookie 兜底
  }
  return {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Referer: referer,
    ...(cookie ? { Cookie: cookie } : {}),
  };
}

export async function searchBilibiliVideos(
  keyword: string,
  page = 1
): Promise<BiliSearchVideo[]> {
  const kw = keyword.trim();
  if (!kw) throw new Error("搜索关键词不能为空");

  const headers = await buildBiliHeaders("https://search.bilibili.com/");
  const url = `https://api.bilibili.com/x/web-interface/search/type?search_type=video&page=${Math.max(1, page)}&keyword=${encodeURIComponent(kw)}`;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) {
    throw new Error(`B站搜索失败 (HTTP ${res.status})`);
  }
  const json = (await res.json()) as {
    code?: number;
    message?: string;
    data?: {
      result?: Array<{
        bvid?: string;
        title?: string;
        author?: string;
        play?: number;
        danmaku?: number;
        duration?: string;
      }>;
    };
  };
  if (json.code !== 0 || !Array.isArray(json.data?.result)) {
    throw new Error(`B站搜索返回异常：${json.message || json.code}`);
  }
  return json.data.result
    .filter((v) => Boolean(v.bvid))
    .map((v) => ({
      bvid: String(v.bvid),
      title: String(v.title || "").replace(/<[^>]+>/g, ""),
      author: String(v.author || ""),
      play: Number(v.play || 0),
      danmaku: Number(v.danmaku || 0),
      duration: String(v.duration || ""),
    }));
}

export async function fetchBilibiliVideoDanmaku(
  bvidOrUrl: string,
  partIndex: number | "all" = 1
): Promise<{
  bvid: string;
  cid: number;
  title: string;
  owner: string;
  parts_fetched: number;
  raw: RawBiliDanmaku[];
}> {
  const bvid = extractBvid(bvidOrUrl);
  if (!bvid) {
    throw new Error("未识别到有效的 BV 号（格式如 BV1xx411c7mD）");
  }

  const headers = await buildBiliHeaders(`https://www.bilibili.com/video/${bvid}/`);

  const viewRes = await fetch(
    `https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`,
    { headers, signal: AbortSignal.timeout(10_000) }
  );
  if (!viewRes.ok) {
    throw new Error(`获取视频信息失败 (HTTP ${viewRes.status})`);
  }
  const viewJson = (await viewRes.json()) as {
    code?: number;
    message?: string;
    data?: {
      title?: string;
      owner?: { name?: string };
      cid?: number;
      pages?: Array<{ page?: number; cid?: number }>;
    };
  };
  if (viewJson.code !== 0 || !viewJson.data) {
    throw new Error(`B站接口返回异常：${viewJson.message || viewJson.code}`);
  }

  const pages = viewJson.data.pages ?? [];
  const selectedPages =
    partIndex === "all"
      ? pages.length > 0
        ? pages.slice(0, 12)
        : [{ cid: viewJson.data.cid, page: 1 }]
      : [pages.find((p) => p.page === partIndex) ?? pages[0] ?? { cid: viewJson.data.cid, page: 1 }];

  const firstCid = selectedPages[0]?.cid ?? viewJson.data.cid;
  if (!firstCid) {
    throw new Error("未找到视频 cid");
  }

  const allRaw: RawBiliDanmaku[] = [];
  for (const p of selectedPages) {
    const cid = p.cid ?? firstCid;
    const dmRes = await fetch(`https://comment.bilibili.com/${cid}.xml`, {
      headers,
      signal: AbortSignal.timeout(10_000),
    });
    if (!dmRes.ok) {
      if (selectedPages.length === 1) {
        throw new Error(`拉取弹幕 XML 失败 (HTTP ${dmRes.status})`);
      }
      continue;
    }

    const buf = Buffer.from(await dmRes.arrayBuffer());
    let xmlText: string;
    const preview = buf.subarray(0, 64).toString("utf-8");
    if (preview.includes("<?xml") || preview.includes("<i")) {
      xmlText = buf.toString("utf-8");
    } else {
      try {
        xmlText = zlib.inflateRawSync(buf).toString("utf-8");
      } catch {
        try {
          xmlText = zlib.inflateSync(buf).toString("utf-8");
        } catch {
          xmlText = buf.toString("utf-8");
        }
      }
    }
    allRaw.push(...parseBiliXml(xmlText));
  }

  return {
    bvid,
    cid: firstCid,
    title: viewJson.data.title || bvid,
    owner: viewJson.data.owner?.name || "",
    parts_fetched: selectedPages.length,
    raw: allRaw,
  };
}
