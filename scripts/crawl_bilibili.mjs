#!/usr/bin/env node
/**
 * 零依赖 B 站弹幕批量采集 & 货币战争 S2 清洗分桶脚本 (Node.js 18+)
 *
 * 用法示例：
 *   1) 按关键词搜索某个团播/主播并批量抓弹幕：
 *      node scripts/crawl_bilibili.mjs --search "货币战争 念熙" --group nianxi --limit 5 --out data/crawled_nianxi.json
 *
 *   2) 指定多个 BV 号或视频链接抓全部分P，并直接合并到本地语料库：
 *      node scripts/crawl_bilibili.mjs --bv BV1CN1Rz4EYX,BV1a91Yz5Eu5 --group nianxi --all-parts --merge data/danmaku_corpus.json
 *
 *   3) 采集后直接推送到运行中的服务（本地或线上 URL）：
 *      node scripts/crawl_bilibili.mjs --search "货币战争 黑日狮鹫" --group heiri --limit 5 --push http://127.0.0.1:3000
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const NOISE_WORDS = [
  "主播", "up主", "UP主", "up", "UP", "三连", "投币", "点赞", "收藏", "关注",
  "bgm", "BGM", "几点了", "打卡", "前排", "第一", "空降", "封面", "录屏",
  "下饭", "弹幕护体", "来了", "签到", "催更", "晚安", "早安",
];

const SCENE_KEYWORDS = [
  ["hazard", ["遭遇战", "4星遭遇", "翻车", "暴毙", "秒杀", "寄了", "要寄", "太痛", "坐牢", "重开", "双倍扣血"]],
  [
    "strategy",
    [
      "入画奇航", "奇遇", "主角光环", "茶歇", "长线利好", "阿哈大悦", "独乐乐",
      "星徽大使", "叽米", "独家代言", "扩张的代价", "采购专员", "红钻闪耀", "红钻",
      "公司军火更新", "阿哈", "欢愉", "幻月游戏", "奇兽花园", "开拓银轨",
      "黄金大饭店", "千星商会", "彩虹时代", "银金彩", "头彩", "尾彩", "投资", "策略", "棱彩",
    ],
  ],
  ["economy", ["金币", "利息", "d牌", "D牌", "刷新", "梭哈", "人口", "经验", "商店", "锁", "蠕动", "备战席", "8本", "9本"]],
  ["equip", ["装备", "合成", "二合一", "进阶装备", "简易装备", "阿哈装备", "武装箱", "前台", "后台", "站位", "羁绊", "升星", "三星", "星徽"]],
  ["combat", ["血量", "生命", "行动值", "回合", "boss", "Boss", "BOSS", "清场", "那刻夏", "火花", "真珠", "翡翠", "昔涟"]],
];

function parseArgs(argv) {
  const args = {
    bv: [],
    search: "",
    group: "common",
    limit: 5,
    allParts: false,
    out: "",
    merge: "",
    push: "",
    cookie: process.env.BILI_COOKIE || "",
    minLen: 2,
    maxLen: 28,
    maxItems: 250,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--bv" && argv[i + 1]) {
      args.bv.push(...argv[++i].split(/[,，\s]+/).filter(Boolean));
    } else if (a === "--file" && argv[i + 1]) {
      const content = fs.readFileSync(argv[++i], "utf-8");
      args.bv.push(...content.split(/[\r\n,，\s]+/).filter(Boolean));
    } else if (a === "--search" && argv[i + 1]) {
      args.search = argv[++i];
    } else if (a === "--group" && argv[i + 1]) {
      args.group = argv[++i];
    } else if (a === "--limit" && argv[i + 1]) {
      args.limit = Math.max(1, Number(argv[++i]) || 5);
    } else if (a === "--all-parts") {
      args.allParts = true;
    } else if (a === "--out" && argv[i + 1]) {
      args.out = argv[++i];
    } else if (a === "--merge" && argv[i + 1]) {
      args.merge = argv[++i];
    } else if (a === "--push" && argv[i + 1]) {
      args.push = argv[++i];
    } else if (a === "--cookie" && argv[i + 1]) {
      args.cookie = argv[++i];
    } else if (a === "--max-items" && argv[i + 1]) {
      args.maxItems = Math.max(10, Number(argv[++i]) || 250);
    }
  }
  return args;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function extractBvid(s) {
  const m = String(s).match(/BV[0-9A-Za-z]{10}/);
  return m ? m[0] : null;
}

function unescapeXml(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, c) => String.fromCharCode(Number(c)));
}

function parseXml(xmlText) {
  const out = [];
  const re = /<d\s+p="([^"]+)"[^>]*>([\s\S]*?)<\/d>/g;
  let m;
  while ((m = re.exec(xmlText)) !== null) {
    const text = unescapeXml(m[2]).trim();
    if (text) out.push(text);
  }
  return out;
}

function classifyScene(text) {
  for (const [scene, words] of SCENE_KEYWORDS) {
    if (words.some((w) => text.includes(w))) return scene;
  }
  return "ambient";
}

function guessTone(text) {
  if (/？|\?|寄|太痛|坐牢|背锅|离谱|逆天|笑死|草/.test(text)) return "roast";
  if (/建议|注意|记得|可以|适合|先|别|稳/.test(text)) return "helpful";
  if (/\d+%|\d+金|\d+费|\d+星|行动值|概率/.test(text)) return "data";
  return "hype";
}

async function getBiliHeaders(customCookie = "") {
  let cookie = customCookie;
  if (!cookie) {
    try {
      const r = await fetch("https://api.bilibili.com/x/frontend/finger/spi", {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(8000),
      });
      const j = await r.json();
      if (j?.data?.b_3) {
        cookie = `buvid3=${j.data.b_3}; buvid4=${j.data.b_4 || ""}`;
      }
    } catch {
      // ignore
    }
  }
  return {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Referer: "https://www.bilibili.com/",
    ...(cookie ? { Cookie: cookie } : {}),
  };
}

async function searchVideos(keyword, limit, headers) {
  const url = `https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(keyword)}`;
  const res = await fetch(url, {
    headers: { ...headers, Referer: "https://search.bilibili.com/" },
    signal: AbortSignal.timeout(10000),
  });
  const json = await res.json();
  if (json.code !== 0 || !Array.isArray(json.data?.result)) {
    throw new Error(`B站搜索失败: ${json.message || json.code}`);
  }
  return json.data.result.slice(0, limit).map((v) => ({
    bvid: v.bvid,
    author: v.author,
    title: String(v.title || "").replace(/<[^>]+>/g, ""),
  }));
}

async function fetchVideoDanmaku(bvid, allParts, headers) {
  const viewRes = await fetch(
    `https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`,
    { headers: { ...headers, Referer: `https://www.bilibili.com/video/${bvid}/` }, signal: AbortSignal.timeout(10000) }
  );
  const view = await viewRes.json();
  if (view.code !== 0 || !view.data) {
    throw new Error(`获取视频信息失败 (${bvid}): ${view.message || view.code}`);
  }
  const pages = Array.isArray(view.data.pages) && view.data.pages.length > 0
    ? (allParts ? view.data.pages : [view.data.pages[0]])
    : [{ cid: view.data.cid, page: 1 }];

  const allTexts = [];
  for (const p of pages) {
    if (!p.cid) continue;
    const dmRes = await fetch(`https://comment.bilibili.com/${p.cid}.xml`, {
      headers,
      signal: AbortSignal.timeout(10000),
    });
    if (!dmRes.ok) continue;
    const buf = Buffer.from(await dmRes.arrayBuffer());
    const preview = buf.subarray(0, 64).toString("utf-8");
    let xmlText;
    if (preview.includes("<?xml") || preview.includes("<i")) {
      xmlText = buf.toString("utf-8");
    } else {
      try {
        xmlText = zlib.inflateRawSync(buf).toString("utf-8");
      } catch {
        xmlText = zlib.inflateSync(buf).toString("utf-8");
      }
    }
    allTexts.push(...parseXml(xmlText));
    if (pages.length > 1) await sleep(250);
  }
  return {
    bvid,
    title: view.data.title,
    owner: view.data.owner?.name || "",
    texts: allTexts,
  };
}

function cleanDanmaku(rawList, args) {
  const counts = new Map();
  let filteredOut = 0;
  for (const raw of rawList) {
    const text = raw.replace(/\s+/g, " ").trim();
    if (text.length < args.minLen || text.length > args.maxLen) {
      filteredOut++;
      continue;
    }
    if (/^[\d\s.,!?！？。，~～+\-*/=]+$/.test(text) || /^[623hHaA啊哈呃]+$/.test(text)) {
      filteredOut++;
      continue;
    }
    if (NOISE_WORDS.some((w) => text.includes(w))) {
      filteredOut++;
      continue;
    }
    counts.set(text, (counts.get(text) || 0) + 1);
  }

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)
    .slice(0, args.maxItems)
    .map(([text, count]) => ({
      text,
      group: args.group,
      scene: classifyScene(text),
      tone: guessTone(text),
      likes: count,
      filtered_out: filteredOut,
    }));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.search && args.bv.length === 0) {
    console.log(
      "用法:\n" +
      '  node scripts/crawl_bilibili.mjs --search "货币战争 念熙" --group nianxi --limit 5 --out data/crawled_nianxi.json\n' +
      "  node scripts/crawl_bilibili.mjs --bv BV1CN1Rz4EYX --group nianxi --all-parts --merge data/danmaku_corpus.json"
    );
    process.exit(1);
  }

  const headers = await getBiliHeaders(args.cookie);
  const targets = new Map();

  for (const raw of args.bv) {
    const bvid = extractBvid(raw);
    if (bvid) targets.set(bvid, bvid);
  }

  if (args.search) {
    console.log(`[search] 正在搜索 B 站视频: ${args.search} (limit=${args.limit})`);
    const list = await searchVideos(args.search, args.limit, headers);
    for (const v of list) {
      console.log(`  - ${v.bvid} | ${v.author} | ${v.title}`);
      targets.set(v.bvid, v.bvid);
    }
  }

  const rawTexts = [];
  const sourceBvids = [];
  for (const bvid of targets.keys()) {
    try {
      const res = await fetchVideoDanmaku(bvid, args.allParts, headers);
      console.log(`[fetch] ${res.bvid} (${res.owner}) 抓取原始弹幕 ${res.texts.length} 条`);
      rawTexts.push(...res.texts);
      sourceBvids.push(res.bvid);
    } catch (err) {
      console.warn(`[warn] ${bvid} 失败: ${err.message}`);
    }
    await sleep(350);
  }

  const cleaned = cleanDanmaku(rawTexts, args).map((item) => ({
    text: item.text,
    group: item.group,
    scene: item.scene,
    tone: item.tone,
    likes: item.likes,
    source_bvid: sourceBvids.join(","),
  }));

  console.log(`[clean] 原始共 ${rawTexts.length} 条 -> 去重清洗保留 ${cleaned.length} 条 (group=${args.group})`);

  if (args.out) {
    const outPath = path.resolve(args.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify({ group: args.group, items: cleaned }, null, 2), "utf-8");
    console.log(`[save] 已保存到 ${outPath}`);
  }

  if (args.merge) {
    const mergePath = path.resolve(args.merge);
    const data = JSON.parse(fs.readFileSync(mergePath, "utf-8"));
    const existing = new Set((data.items || []).map((i) => i.text.trim()));
    let added = 0;
    for (const item of cleaned) {
      if (existing.has(item.text)) continue;
      existing.add(item.text);
      data.items.push({
        id: `bili-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ...item,
        enabled: true,
      });
      added++;
    }
    fs.writeFileSync(mergePath, JSON.stringify(data, null, 2), "utf-8");
    console.log(`[merge] 已向 ${mergePath} 合并 ${added} 条新弹幕（跳过重复 ${cleaned.length - added} 条）`);
  }

  if (args.push) {
    const base = args.push.replace(/\/+$/, "");
    const res = await fetch(`${base}/api/corpus/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: cleaned }),
    });
    const body = await res.json();
    console.log(`[push] 推送到 ${base}/api/corpus/items ->`, body);
  }

  if (!args.out && !args.merge && !args.push) {
    console.log("\n前 15 条预览：");
    console.log(cleaned.slice(0, 15));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
