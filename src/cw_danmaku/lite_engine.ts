import { SceneBucket } from "./bilibili.js";
import { CorpusItem, DanmakuCorpus, DanmakuTone } from "./corpus.js";
import { Danmaku, DanmakuLayer, Priority } from "./models.js";

export type PersonaMode = "all" | DanmakuTone;
export type DensityMode = "light" | "normal" | "storm";

export interface StrategyInfo {
  id: string;
  name: string;
  tier: "棱彩" | "黄金" | "白银";
  effect: string;
  synergy: string;
}

export interface BondInfo {
  id: string;
  name: string;
  members: string;
  effect: string;
}

export interface EnvironmentInfo {
  id: string;
  name: string;
  tag: string;
  effect: string;
}

export const STRATEGY_CATALOG: StrategyInfo[] = [
  {
    id: "changxian",
    name: "长线利好",
    tier: "黄金",
    effect: "在商店累计刷新达标（如 30 次）后返还大量金币，且后续刷新费永久降至 1 金币",
    synergy: "D牌自由 / S2 通用T0经济开局",
  },
  {
    id: "aha_joy",
    name: "阿哈大悦",
    tier: "黄金",
    effect: "激活【欢愉】羁绊时为「星神☆阿哈」提供伤害增幅，将阿哈装备模板变为多选一并送【简易武装箱】",
    synergy: "幻月游戏 / 星神☆阿哈核心",
  },
  {
    id: "dulele",
    name: "独乐乐不如众乐乐",
    tier: "棱彩",
    effect: "【阿哈装备】可由角色穿戴且售价 +2 金币，并直接获得 3 个随机「欢愉」角色",
    synergy: "欢愉全员武装 / 幻月游戏",
  },
  {
    id: "jimi",
    name: "星徽大使叽米",
    tier: "棱彩",
    effect: "《绒绒号》超稀有叽米登场！直接爆出超多星徽，大幅加速高阶羁绊阈值成型",
    synergy: "千星商会 / 多星徽大羁绊",
  },
  {
    id: "junhuo",
    name: "公司军火更新",
    tier: "棱彩",
    effect: "每次进入新节点时，物品栏里的装备变为同品质的其他装备，并额外获得随机装备",
    synergy: "洗叠层神装 / 主C关键散件成型",
  },
  {
    id: "dujia",
    name: "独家代言",
    tier: "棱彩",
    effect: "从 3 件进阶装备中任选 1 件获取，后续获得该配方对应的简易装备时自动转化为该进阶装备",
    synergy: "主C叠层毕业装直通",
  },
  {
    id: "kuozhang",
    name: "扩张的代价",
    tier: "棱彩",
    effect: "团队规模上限 +2 并提供小队 4% 减伤，代价是战斗失败时受到的小队生命伤害翻倍",
    synergy: "高人口拼大羁绊 / 优势走钢丝",
  },
  {
    id: "caigou",
    name: "采购专员·金/彩",
    tier: "黄金",
    effect: "依据备战席最左侧角色的费用，累计刷新商店后必定刷出同费用角色，精准锁费搜卡",
    synergy: "定向追三星 / 锁高费核心",
  },
  {
    id: "hongzuan",
    name: "红钻闪耀",
    tier: "黄金",
    effect: "立即获得 1 个【红钻】，经过若干节点后额外获得【简易武装箱】等补给",
    synergy: "红钻转星徽 / 稳健节奏开局",
  },
  {
    id: "yanchi",
    name: "延迟收益",
    tier: "黄金",
    effect: "在战斗开始 60 行动值后，我方小队伤害增幅提高 40%",
    synergy: "长轴后期发力 / 稳血拉满",
  },
  {
    id: "luansheng",
    name: "孪生素数",
    tier: "黄金",
    effect: "首次购买 1/2/3/4/5 费角色时，分别额外获得 2/3/5/7/11 点经验值",
    synergy: "前期速本拉 8/9 人口",
  },
  {
    id: "xiaofuzhi",
    name: "小复制+",
    tier: "黄金",
    effect: "立即获得 2 个【员工投影仪】与 13 金币，加速关键核心升星",
    synergy: "关键卡保底升二/追三",
  },
];

export const BOND_CATALOG: BondInfo[] = [
  {
    id: "qianxing",
    name: "千星商会",
    members: "托帕 / 真珠 / 知更鸟·晴歌 / 爻光 / 砂金·戏浪 / 翡翠",
    effect: "上场 3 星角色升级羁绊并领刷新、经验、特权卡与战利品，高层商店概率直出高星卡",
  },
  {
    id: "huanyue",
    name: "幻月游戏",
    members: "火花 / 真珠 / 星期日 / 绯英 / 银狼LV.999 / 千冶刃 / 不死途",
    effect: "每局随机变化规则（晶矿/经验/主C强化），高层可扩充人口上限（最高11人口）或送主角光环",
  },
  {
    id: "qishou",
    name: "奇兽花园",
    members: "那刻夏 / 长夜月 / 万敌 / 瑟音 / 赛飞儿 / 凤堇 / 阿格莱雅",
    effect: "招聘奇美拉助战并积攒奇美能量，搭配1费连击轮椅那刻夏稳定产钱与高输出",
  },
  {
    id: "fandian",
    name: "黄金大饭店",
    members: "万敌 / 遐蝶 / 昔涟 / 白厄",
    effect: "提供专属改件强化，队伍总星级越高获得的改件效果越爆炸",
  },
  {
    id: "yingui",
    name: "开拓银轨",
    members: "瓦尔特 / 三月七 / 丹恒等列车组",
    effect: "前期万金油平滑过渡组合，提供专属开拓力与开拓商店补给",
  },
  {
    id: "xinghe",
    name: "星核猎手",
    members: "流萤 / 银狼 / 卡芙卡 / 刃等",
    effect: "为小队提供独特的「剧本装备」，按剧本条件触发高额收益",
  },
  {
    id: "juren",
    name: "小小巨人",
    members: "刻律德菈等",
    effect: "提供强力团队辅助与敌方减益效果，以小博大典型养成型羁绊",
  },
  {
    id: "mengjing",
    name: "梦境交织",
    members: "黑天鹅等",
    effect: "贝洛柏格与梦境元素联动辅助羁绊，配合那刻夏体系常用来补梦境转/增伤",
  },
];

export const ENVIRONMENT_CATALOG: EnvironmentInfo[] = [
  {
    id: "caihong",
    name: "彩虹时代",
    tag: "投资环境",
    effect: "本局游戏提供的所有投资策略全部升级为【棱彩】品质，爽局天花板",
  },
  {
    id: "huangjin",
    name: "黄金时代",
    tag: "投资环境",
    effect: "本局投资策略全为【金色】品质，经济与节奏极其稳定",
  },
  {
    id: "yinjincai",
    name: "银·金·彩",
    tag: "投资环境",
    effect: "策略三选一固定按左银、中金、右彩排列，并提供额外策略刷新次数",
  },
  {
    id: "touwei",
    name: "头彩 / 尾彩",
    tag: "投资环境",
    effect: "首个或第三个投资策略必定为【棱彩】品质，便于锁定高难分数与质变核心",
  },
  {
    id: "zhujue",
    name: "主角光环",
    tag: "首领前夕",
    effect: "一、二位面首领战前钦点场上 1C+1辅赋予专属强化、羁绊星徽或临时装备",
  },
  {
    id: "qiyu",
    name: "奇遇伙伴 / 幕后茶歇",
    tag: "S2核心",
    effect: "开局随机揭晓《绒绒号》漫画伙伴，决定本局经济/装备/节点倾向与茶歇补给",
  },
];

export interface LiteTriggerInput {
  scene?: SceneBucket;
  strategy_id?: string;
  text?: string;
  gold?: number;
  hp?: number;
  percent?: number;
  duplicate_equip?: boolean;
  confidence?: number;
}

export interface RunStats {
  triggers: number;
  danmaku_sent: number;
  hazard_hits: number;
  economy_hits: number;
  strategy_hits: number;
  low_hp_hits: number;
  low_gold_hits: number;
  high_gold_hits: number;
}

interface BuiltinRule {
  id: string;
  scene: SceneBucket;
  priority: Priority;
  cooldownMs: number;
  match: (input: LiteTriggerInput) => boolean;
  pools: Record<DanmakuTone, string[]>;
}

const BUILTIN_RULES: BuiltinRule[] = [
  {
    id: "strategy_changxian",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) => i.strategy_id === "changxian" || (i.text ?? "").includes("长线利好"),
    pools: {
      roast: ["开局拿到长线利好？这把不用看别人脸色了，攒够刷新次数直接1块D到爽"],
      helpful: ["长线利好：累计刷新达标后返还金币，并把后续刷新费永久降到1金币"],
      data: ["策略生效「长线利好」：完成前期刷新阈值后返现，并解锁 1 金币低费刷新"],
      hype: ["长线利好天胡开局！后期1块钱一次刷新，卡池直接搬空！"],
    },
  },
  {
    id: "strategy_aha_joy",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) => i.strategy_id === "aha_joy" || (i.text ?? "").includes("阿哈大悦"),
    pools: {
      roast: ["阿哈大悦都出来了，这把不走欢愉给阿哈叠幻月之力说不过去吧"],
      helpful: ["阿哈大悦：激活欢愉羁绊给阿哈大幅增伤，且阿哈装备变N选1还送武装箱"],
      data: ["策略生效「阿哈大悦」：欢愉羁绊提供阿哈增伤，装备模板优化+简易武装箱×1"],
      hype: ["阿哈大悦！星神☆阿哈直接起飞，坐等7费神迹！"],
    },
  },
  {
    id: "strategy_dulele",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) =>
      i.strategy_id === "dulele" ||
      (i.text ?? "").includes("独乐乐") ||
      (i.text ?? "").includes("阿哈装备"),
    pools: {
      roast: ["阿哈装备直接往角色身上塞，顺便白嫖3个欢愉卡太乐了"],
      helpful: ["独乐乐不如众乐乐：阿哈装备可穿戴且售价+2金，还送3个随机欢愉角色"],
      data: ["策略生效「独乐乐不如众乐乐」：解锁阿哈装备穿戴，售价+2金币，获3名欢愉单位"],
      hype: ["阿哈！欢愉体系全员发装备，这把「幻月游戏」稳了！"],
    },
  },
  {
    id: "strategy_jimi",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) =>
      i.strategy_id === "jimi" ||
      (i.text ?? "").includes("叽米") ||
      (i.text ?? "").includes("星徽大使"),
    pools: {
      roast: ["超稀有叽米空降！爆一地星徽直接开始全羁绊乱凑"],
      helpful: ["星徽大使叽米：掉落海量星徽，缺哪条高阶羁绊直接靠星徽硬凑"],
      data: ["策略生效「星徽大使叽米」：获取大量随机星徽，大幅加速高阶羁绊阈值"],
      hype: ["叽米老师发福利啦！满地星徽直接开大羁绊狂欢！"],
    },
  },
  {
    id: "strategy_junhuo",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) =>
      i.strategy_id === "junhuo" || (i.text ?? "").includes("公司军火更新"),
    pools: {
      roast: ["军火更新把歪掉的散件全洗一遍，记住想要的毕业装要提前给角色穿上"],
      helpful: ["公司军火更新：进新节点自动把背包装备随机重随成同品质其他装备"],
      data: ["策略生效「公司军火更新」：物品栏装备每节点重随，大幅提升毕业散件命中率"],
      hype: ["军火更新！背包散件自动刷新，主C叠层神装马上凑齐！"],
    },
  },
  {
    id: "strategy_dujia",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) => i.strategy_id === "dujia" || (i.text ?? "").includes("独家代言"),
    pools: {
      roast: ["选完这件进阶装，后面来的散件全自动变毕业装也太安逸了"],
      helpful: ["独家代言：3 选 1 锁一件核心进阶装，后续获得配方简易装会自动转化"],
      data: ["策略生效「独家代言」：已绑定目标进阶装备配方，后续简易装自动合成毕业装"],
      hype: ["独家代言！再也不用赌散件歪了，主C神装直接批发！"],
    },
  },
  {
    id: "strategy_kuozhang",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) => i.strategy_id === "kuozhang" || (i.text ?? "").includes("扩张的代价"),
    pools: {
      roast: ["+2人口代价是输了掉双倍血，这把必须全胜锁血不能翻车！"],
      helpful: ["扩张的代价：团队规模上限 +2 但战败双倍扣血，适合优势局冲高羁绊"],
      data: ["策略生效「扩张的代价」：团队人口上限 +2，小队减伤 4%，战败生命惩罚翻倍"],
      hype: ["人口+2直接多塞两个大羁绊！只要全胜就没有代价！"],
    },
  },
  {
    id: "strategy_caigou",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) => i.strategy_id === "caigou" || (i.text ?? "").includes("采购专员"),
    pools: {
      roast: ["备战席最左边可别放错卡！采购专员全按最左那张的费用定向刷"],
      helpful: ["采购专员：把想追的目标费用卡放备战席最左侧，累计刷新必出同费卡"],
      data: ["策略生效「采购专员」：按备战席最左侧单位费用定向刷新同费角色池"],
      hype: ["采购专员到位！最左锁好核心费用，追三/找高费直接起飞！"],
    },
  },
  {
    id: "strategy_hongzuan",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) => i.strategy_id === "hongzuan" || (i.text ?? "").includes("红钻闪耀"),
    pools: {
      roast: ["开局白拿一颗红钻，再熬几个节点又领简易武装箱"],
      helpful: ["红钻闪耀：立即拿1个红钻，经过几个节点再领简易武装箱，前期稳节奏好用"],
      data: ["策略生效「红钻闪耀」：立即获得【红钻】×1，后续节点解锁武装箱补给"],
      hype: ["红钻闪耀！星徽装备不愁了，前期稳稳度过一二位面！"],
    },
  },
  {
    id: "strategy_yanchi",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) => i.strategy_id === "yanchi" || (i.text ?? "").includes("延迟收益"),
    pools: {
      roast: ["撑过前60行动值直接全体+40%增伤，别开局30行动值就被抬走就行"],
      helpful: ["延迟收益：战斗开始60行动值后我方小队增伤+40%，长轴阵容绝配"],
      data: ["策略生效「延迟收益」：60行动值阈值触发后全队伤害增幅 +40%"],
      hype: ["延迟收益启动！过了60行动值直接进入收割模式！"],
    },
  },
  {
    id: "strategy_luansheng",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) => i.strategy_id === "luansheng" || (i.text ?? "").includes("孪生素数"),
    pools: {
      roast: ["买一张卡还白送质数经验，这把升8本9本速度直接坐火箭"],
      helpful: ["孪生素数：首次买1/2/3/4/5费角色分别给2/3/5/7/11点经验，速本神器"],
      data: ["策略生效「孪生素数」：首次购入各费用角色额外返还2~11点经验值"],
      hype: ["孪生素数到手！前期白嫖经验直接领先全场拉人口！"],
    },
  },
  {
    id: "strategy_xiaofuzhi",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) => i.strategy_id === "xiaofuzhi" || (i.text ?? "").includes("小复制"),
    pools: {
      roast: ["2个员工投影仪配13块钱，关键卡再也不怕卡在最后一张升不了星了"],
      helpful: ["小复制+：送2个员工投影仪和13金币，留给高费核心或差一张三星时用最赚"],
      data: ["策略生效「小复制+」：获得【员工投影仪】×2 + 13金币，补星容错拉满"],
      hype: ["双捏卡器+13金币！三星核心这局稳了！"],
    },
  },
  {
    id: "bond_qianxing",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) => i.strategy_id === "qianxing" || (i.text ?? "").includes("千星商会"),
    pools: {
      roast: ["千星商会全靠3星打工仔养大，高层商店直接刷4星卡太离谱了"],
      helpful: ["千星商会：上场3星角色解锁奖励，6层后商店概率直出2/3/4星1星价卡"],
      data: ["羁绊启动「千星商会」：每名3星单位提升商会层级，解锁特权卡与高星商店"],
      hype: ["千星商会滚雪球启动！钱越花越多根本停不下来！"],
    },
  },
  {
    id: "bond_huanyue",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) =>
      i.strategy_id === "huanyue" ||
      (i.text ?? "").includes("幻月游戏") ||
      (i.text ?? "").includes("阿哈"),
    pools: {
      roast: ["幻月游戏每把规则都不一样，攒满幻月之力就等星神☆阿哈降临"],
      helpful: ["幻月游戏：按本局规则吃经验/晶矿/主C强化，高层还能拉到11人口"],
      data: ["羁绊启动「幻月游戏」：随机局规生效，高阶解锁人口上限扩展与光环"],
      hype: ["幻月游戏+星神☆阿哈！11人口欢愉万相要清场了！"],
    },
  },
  {
    id: "bond_qishou",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) =>
      i.strategy_id === "qishou" ||
      (i.text ?? "").includes("奇兽花园") ||
      (i.text ?? "").includes("那刻夏"),
    pools: {
      roast: ["1费那刻夏配红绿灯叠层装又在乱杀了，新赛季指定真轮椅"],
      helpful: ["奇兽花园/那刻夏：招聘奇美拉助战产钱，那刻夏配连击+叠层装极其稳健"],
      data: ["羁绊启动「奇兽花园」：奇美拉协同作战+资源循环，那刻夏核心输出平滑"],
      hype: ["那刻夏连击轮椅启动！奇美拉小队直接平推位面！"],
    },
  },
  {
    id: "bond_generic_s2",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) =>
      ["fandian", "yingui", "xinghe", "juren", "mengjing"].includes(i.strategy_id ?? "") ||
      /黄金大饭店|开拓银轨|星核猎手|小小巨人|梦境交织/.test(i.text ?? ""),
    pools: {
      roast: ["S2这手「{keyword}」体系拿出来了？星级和站位可得摆明白"],
      helpful: ["已选择「{keyword}」思路，注意配合前后台赋能和主角光环放大收益"],
      data: ["羁绊响应「{keyword}」：S2 重制羁绊已激活，建议同步补齐核心前后台联动"],
      hype: ["「{keyword}」成型！S2 新羁绊强度直接拉满！"],
    },
  },
  {
    id: "env_rarity_special",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) =>
      ["caihong", "huangjin", "yinjincai", "touwei"].includes(i.strategy_id ?? "") ||
      /彩虹时代|黄金时代|银·金·彩|银金彩|头彩|尾彩/.test(i.text ?? ""),
    pools: {
      roast: ["投资环境开出「{keyword}」？这把高阶策略质量直接有保障了"],
      helpful: ["「{keyword}」投资环境生效，合理利用策略刷新凑出最契合的彩色核心"],
      data: ["投资环境「{keyword}」：高阶品质策略权重已锁定，适合冲高难评分"],
      hype: ["「{keyword}」天胡环境！把把满眼金光/棱彩太爽了！"],
    },
  },
  {
    id: "s2_protagonist_halo",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) => i.strategy_id === "zhujue" || (i.text ?? "").includes("主角光环"),
    pools: {
      roast: ["首领战前选主角光环了！千万别把C位光环错点给打工仔"],
      helpful: ["主角光环建议：一般给主C拿专属战斗强化，副位拿羁绊星徽或经济资源"],
      data: ["节点提示「主角光环」：一/二位面首领战前可指定场上员工赋予专属机制或星徽"],
      hype: ["主角光环时刻！主C吃满专属强化，Boss直接融化！"],
    },
  },
  {
    id: "s2_adventure_companion",
    scene: "strategy",
    priority: Priority.P1,
    cooldownMs: 3500,
    match: (i) =>
      i.strategy_id === "qiyu" ||
      (i.text ?? "").includes("奇遇") ||
      (i.text ?? "").includes("茶歇"),
    pools: {
      roast: ["看看开局奇遇伙伴偏装备还是偏经济，顺着漫画伙伴的脾气玩最省心"],
      helpful: ["S2「奇遇」机制：奇遇伙伴决定本局资源偏向，记得顺带吃满幕后茶歇奖励"],
      data: ["机制提示「奇遇伙伴 / 幕后茶歇」：依据伙伴偏向动态调整经济与装备运营"],
      hype: ["绒绒号奇遇伙伴开局报道！顺着奇遇节奏直接起飞！"],
    },
  },
  {
    id: "encounter_hazard",
    scene: "hazard",
    priority: Priority.P0,
    cooldownMs: 4500,
    match: (i) => i.scene === "hazard" || (i.text ?? "").includes("遭遇战"),
    pools: {
      roast: ["4星遭遇战也敢硬接？战力不够待会儿血量直接大跳水"],
      helpful: ["高星遭遇战风险极高，确认主力星级、叠加装和主角光环成型后再接战"],
      data: ["风险预警：高难遭遇战翻车惩罚高，建议评估当前小队战力与生命容错"],
      hype: ["4星遭遇战硬刚！赢了血赚奖励，输了直接血压拉满！"],
    },
  },
  {
    id: "gold_interest_full",
    scene: "economy",
    priority: Priority.P1,
    cooldownMs: 4500,
    match: (i) => i.gold !== undefined && i.gold >= 50,
    pools: {
      roast: ["手里攥着 {gold} 块钱不下蛋呢？二星稳住就快拉 8 本 9 本找高费"],
      helpful: ["当前 {gold} 金币已吃满利息，溢出金币可以用来拉人口或搜高费核心"],
      data: ["经济提示：{gold} 金币 >= 50，利息上限已满"],
      hype: ["富可敌国！{gold} 金币利息吃满，S2 拉高本找 5/7 费啦！"],
    },
  },
  {
    id: "gold_broke",
    scene: "economy",
    priority: Priority.P1,
    cooldownMs: 4500,
    match: (i) => i.gold !== undefined && i.gold <= 5,
    pools: {
      roast: ["口袋只剩 {gold} 块比脸还干净，别再点刷新了"],
      helpful: ["金币见底（{gold}），建议锁店存一回合利息喘口气"],
      data: ["经济警告：当前金币 {gold} <= 5，利息收益归零"],
      hype: ["经典梭哈不留利息！全靠发牌员给面子"],
    },
  },
  {
    id: "hp_critical",
    scene: "combat",
    priority: Priority.P0,
    cooldownMs: 4500,
    match: (i) => i.hp !== undefined && i.hp <= 30,
    pools: {
      roast: ["小队生命只剩 {hp} 还在憋利息？要被行动值抬走了"],
      helpful: ["小队生命值仅剩 {hp}，请立刻花钱提战力、合装备或靠主角光环锁血"],
      data: ["生存警报：小队生命值 {hp} <= 30，容错极低"],
      hype: ["丝血走钢丝！血量 {hp} 极限锁血局"],
    },
  },
  {
    id: "duplicate_equip_merge",
    scene: "equip",
    priority: Priority.P1,
    cooldownMs: 4500,
    match: (i) => Boolean(i.duplicate_equip) || (i.text ?? "").includes("简易装备"),
    pools: {
      roast: ["两件一样的简易装备放着生锈呢？赶紧二合一成进阶装"],
      helpful: ["检测到相同简易装备，2 件可合成为带强力叠层特效的进阶装备"],
      data: ["装备提示：2 件相同简易装备可合成为进阶装备"],
      hype: ["进阶装备二合一时刻！主C叠层战力又要暴涨了"],
    },
  },
  {
    id: "custom_keyword_fallback",
    scene: "ambient",
    priority: Priority.P1,
    cooldownMs: 2500,
    match: (i) =>
      Boolean(i.text && i.text.trim().length > 0 && !i.strategy_id && i.scene !== "ambient"),
    pools: {
      roast: ["聊到「{keyword}」了？弹幕已经在盯着主播这波怎么运营了"],
      helpful: ["触发关键词「{keyword}」，已从当前激活的语料包抽选对应反应"],
      data: ["关键词响应：「{keyword}」已匹配本地语料池并同步推流"],
      hype: ["「{keyword}」整上！前排围观这手操作能不能出奇迹！"],
    },
  },
];

export class LiteDanmakuEngine {
  persona: PersonaMode = "all";
  chainEnabled = true;
  density: DensityMode = "normal";
  private lastFiredMs = new Map<string, number>();
  stats: RunStats = {
    triggers: 0,
    danmaku_sent: 0,
    hazard_hits: 0,
    economy_hits: 0,
    strategy_hits: 0,
    low_hp_hits: 0,
    low_gold_hits: 0,
    high_gold_hits: 0,
  };

  resetStats(): void {
    this.stats = {
      triggers: 0,
      danmaku_sent: 0,
      hazard_hits: 0,
      economy_hits: 0,
      strategy_hits: 0,
      low_hp_hits: 0,
      low_gold_hits: 0,
      high_gold_hits: 0,
    };
    this.lastFiredMs.clear();
  }

  getTitleSummary(): { title: string; comment: string; stats: RunStats } {
    const s = this.stats;
    if (s.low_hp_hits >= 2) {
      return { title: "刀尖锁血王", comment: "多次丝血极限锁血，全靠心跳撑过行动值", stats: s };
    }
    if (s.low_gold_hits > s.high_gold_hits && s.low_gold_hits > 0) {
      return { title: "梭哈赌狗王", comment: "利息是什么？金币见底也要D到底", stats: s };
    }
    if (s.high_gold_hits >= 1) {
      return { title: "高本运营大师", comment: "50块红线稳如泰山，二星稳住直接拉8/9本", stats: s };
    }
    if (s.strategy_hits >= 3) {
      return { title: "S2棱彩投资家", comment: "专挑高收益策略与主角光环，把把都是爽局", stats: s };
    }
    if (s.hazard_hits >= 1) {
      return { title: "A820科研狂魔", comment: "4星遭遇战说接就接，节目效果彻底拉满", stats: s };
    }
    return { title: "入画奇航旁观者", comment: "稳健推进位面，弹幕陪玩正常运行中", stats: s };
  }

  private renderTemplate(tpl: string, input: LiteTriggerInput): string {
    const kw = (input.text ?? "").trim() || "当前选项";
    return tpl
      .replace(/\{percent\}/g, input.percent !== undefined ? String(input.percent) : "")
      .replace(/\{gold\}/g, input.gold !== undefined ? String(input.gold) : "")
      .replace(/\{hp\}/g, input.hp !== undefined ? String(input.hp) : "")
      .replace(/\{keyword\}/g, kw);
  }

  evaluate(
    input: LiteTriggerInput,
    corpus: DanmakuCorpus,
    nowMs = Date.now(),
    nowNs = Math.round(performance.now() * 1_000_000)
  ): {
    primary: Danmaku[];
    chain: Array<{ delay_ms: number; danmaku: Danmaku; source_group?: string }>;
    matched_rule?: string;
    sampled_group?: string;
    strategy?: StrategyInfo | BondInfo | EnvironmentInfo;
  } {
    this.stats.triggers += 1;
    const scene: SceneBucket = input.scene ?? "ambient";
    const primary: Danmaku[] = [];
    const chain: Array<{ delay_ms: number; danmaku: Danmaku; source_group?: string }> = [];
    let matchedRuleId: string | undefined;
    let sampledGroup: string | undefined;

    const strategy =
      STRATEGY_CATALOG.find(
        (s) => s.id === input.strategy_id || (input.text && input.text.includes(s.name))
      ) ||
      BOND_CATALOG.find(
        (b) => b.id === input.strategy_id || (input.text && input.text.includes(b.name))
      ) ||
      ENVIRONMENT_CATALOG.find(
        (e) => e.id === input.strategy_id || (input.text && input.text.includes(e.name))
      );

    let rulePick: { rule: BuiltinRule; text: string } | null = null;
    for (const rule of BUILTIN_RULES) {
      if (!rule.match(input)) continue;
      const last = this.lastFiredMs.get(rule.id) ?? 0;
      if (nowMs - last < rule.cooldownMs) continue;

      const tone: DanmakuTone =
        this.persona === "all"
          ? (["roast", "helpful", "data", "hype"][
              Math.floor(Math.random() * 4)
            ] as DanmakuTone)
          : this.persona;
      const pool = rule.pools[tone] ?? rule.pools.roast;
      const chosenTpl = pool[Math.floor(Math.random() * pool.length)];
      rulePick = { rule, text: this.renderTemplate(chosenTpl, input) };
      this.lastFiredMs.set(rule.id, nowMs);
      matchedRuleId = rule.id;

      if (rule.scene === "hazard") this.stats.hazard_hits += 1;
      if (rule.scene === "economy") this.stats.economy_hits += 1;
      if (rule.scene === "strategy") this.stats.strategy_hits += 1;
      if (rule.id === "hp_critical") this.stats.low_hp_hits += 1;
      if (rule.id === "gold_broke") this.stats.low_gold_hits += 1;
      if (rule.id === "gold_interest_full") this.stats.high_gold_hits += 1;
      break;
    }

    const keywordHint = (input.text ?? "").trim();
    const corpusPick: CorpusItem | null = corpus.sample({
      scene,
      preferredTone: this.persona,
      keyword: keywordHint,
    });

    const usedTexts: string[] = [];
    if (rulePick) {
      primary.push(
        new Danmaku({
          text: rulePick.text,
          layer: DanmakuLayer.FORMULA,
          priority: rulePick.rule.priority,
          ttl_ms: 5000,
          created_ns: nowNs,
          dedup_key: `lite:${rulePick.rule.id}:${Math.floor(nowMs / 3500)}`,
        })
      );
      usedTexts.push(rulePick.text);
      if (corpusPick && corpusPick.text !== rulePick.text) {
        sampledGroup = corpusPick.group;
        chain.push({
          delay_ms: 550,
          source_group: corpusPick.group,
          danmaku: new Danmaku({
            text: corpusPick.text,
            layer: DanmakuLayer.AMBIENT,
            priority: Priority.P1,
            ttl_ms: 5200,
            created_ns: nowNs + 550_000_000,
            dedup_key: `corpus:${corpusPick.id}:${Math.floor(nowMs / 3500)}`,
          }),
        });
        usedTexts.push(corpusPick.text);
      }
    } else if (corpusPick) {
      sampledGroup = corpusPick.group;
      primary.push(
        new Danmaku({
          text: corpusPick.text,
          layer: DanmakuLayer.AMBIENT,
          priority: Priority.P1,
          ttl_ms: 5200,
          created_ns: nowNs,
          dedup_key: `corpus:${corpusPick.id}:${Math.floor(nowMs / 3500)}`,
        })
      );
      usedTexts.push(corpusPick.text);
    }

    if (this.chainEnabled && primary.length > 0) {
      const targetFollowCount =
        this.density === "storm" ? 3 : this.density === "normal" ? 1 : 0;
      const delays = [900, 1450, 2150];
      for (let i = 0; i < targetFollowCount; i++) {
        const follow = corpus.sample({
          scene: i === 0 ? scene : "ambient",
          preferredTone: this.persona,
          keyword: i === 0 ? keywordHint : undefined,
          excludeTexts: usedTexts,
        });
        if (!follow) break;
        usedTexts.push(follow.text);
        const delayMs = chain.length === 0 ? 750 : delays[i] ?? 1500 + i * 500;
        chain.push({
          delay_ms: delayMs,
          source_group: follow.group,
          danmaku: new Danmaku({
            text: follow.text,
            layer: DanmakuLayer.AMBIENT,
            priority: i === 1 ? Priority.P1 : Priority.P2,
            ttl_ms: 5000,
            created_ns: nowNs + delayMs * 1_000_000,
            dedup_key: `chain:${follow.id}:${Math.floor(nowMs / 3500)}`,
          }),
        });
      }
    }

    this.stats.danmaku_sent += primary.length + chain.length;
    return {
      primary,
      chain,
      matched_rule: matchedRuleId,
      sampled_group: sampledGroup,
      strategy,
    };
  }
}
