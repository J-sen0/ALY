// 第二关「校门 → 教学楼」配置：A 路线（F1 → F2 → F4 → F5）与 B 路线（F1 → F3 → F6 → F5）均已开放，
// F4-B 换路直接到 F5（不补算 F3/F6）。
// 坐标、可行走多边形、阻挡多边形与引导线采用美术 r1 重测几何（art/level2-assets @ 9002daa），
// 并在 fix/level2-route-blockers 按背景像素重新校准 F2 围挡/锥桶/坑洞、F4 坡道扶手与锚点、F6 雨棚立柱、F3 车堆与坡道边界及 F2→F4 引导线，
// 并按负责人决定把 B 路线空间顺序改为 校门 → 侧门坡道 F3 → 侧门连廊 F6 → F5（与背景坡道在校外、连廊在门内一致）。
// 背景与 F1–F6 CG 已接入真实资产（F2 沿用原图不改动）；F3 清障净版补丁 prop-f3-ramp-clear.png（v2 素材侧后期返修版）
// 已接入并按半径 360 懒加载，加载/解码失败时隐藏补丁回退堵车底图并提示降级。
import type { FrictionPointConfig, LevelConfig, Point } from './types';

const DEST_TEAL = 0x57aeb3;

function normalize(v: Point): Point {
  const len = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / len, y: v.y / len };
}

type PtTuple = readonly [number, number];
function poly(points: readonly PtTuple[]): Point[] {
  return points.map(([x, y]) => ({ x, y }));
}

// ---------------------------------------------------------------------------
// r1 重测几何（2560×1440 背景原图像素 = 世界坐标；美术实测 + 24×16 脚底盒验证）
// ---------------------------------------------------------------------------

const OUT_FRONT = poly([[115, 765], [1215, 1268], [1225, 1345], [70, 795]]);
const OUT_RIGHT = poly([[1185, 1295], [1490, 1142], [1550, 1190], [1228, 1352]]);
const F1_GATE = poly([[350, 865], [720, 1052], [680, 1095], [315, 908]]);
// F3 坡道下口铺装（供 F3 锚点站立；上半段见 F3_RAMP_NET）
const F3_RAMP = poly([
  [1470, 1218],
  [1482, 1200],
  [1515, 1150],
  [1545, 1100],
  [1674, 1100],
  [1637, 1150],
  [1585, 1200],
  [1560, 1235],
]);
// F3 清障后开放的真实坡道铺装面：左/右边界对齐两侧扶手与坡道挡墙内缘，
// 不再把右侧挡墙和栏杆外区域算作可走（清障前上半段被 rampBlocker 封住）。
const F3_RAMP_NET = poly([
  [1470, 1218],
  [1482, 1200],
  [1515, 1150],
  [1545, 1100],
  [1575, 1050],
  [1610, 1000],
  [1645, 950],
  [1680, 900],
  [1735, 840],
  [1905, 885],
  [1905, 912],
  [1860, 905],
  [1812, 950],
  [1766, 1000],
  [1720, 1050],
  [1674, 1100],
  [1637, 1150],
  [1585, 1200],
  [1560, 1235],
]);
const SIDE_RAMP_LANDING = poly([
  [1640, 805],
  [1705, 792],
  [1905, 850],
  [1905, 900],
  [1734, 850],
  [1650, 830],
]);
const SIDE_INNER = poly([[1285, 875], [1585, 730], [1705, 792], [1390, 948]]);
const F6_CORRIDOR = poly([[1520, 805], [1650, 738], [1730, 772], [1600, 842]]);
const MAIN_A = poly([[665, 792], [865, 692], [968, 744], [768, 848]]);
const MAIN_B = poly([[1145, 892], [1495, 715], [1660, 790], [1310, 968]]);
const F4_RAMP = poly([[1010, 668], [1116, 722], [1328, 602], [1222, 548]]);
const LOBBY = poly([[1290, 438], [1452, 512], [1432, 572], [1302, 510]]);
const MAIN_ENTRY = poly([[1145, 570], [1305, 645], [1255, 685], [1095, 610]]);
const SIDE_ENTRY = poly([[965, 552], [1125, 632], [1085, 672], [925, 592]]);
const CLASS_CORRIDOR = poly([[1828, 678], [1990, 678], [1990, 800], [1828, 800]]);
const F1_INNER_AREA = poly([[675, 782], [865, 878], [815, 915], [635, 822]]);

// F2 绕行门控段：仅在 f2DetourOpen 打开后可走。
// 路线改为贴着围挡后方真实道路绕行：左侧路口缺口 → 围挡后方道路/人行道 → 坡道下口。
const DETOUR_CROSS_WEST = poly([
  [720, 780],
  [725, 620],
  [760, 590],
  [815, 590],
  [832, 620],
  [830, 700],
  [805, 780],
  [760, 800],
]);
const DETOUR_WEST = poly([
  [745, 640],
  [770, 590],
  [850, 570],
  [930, 550],
  [1000, 540],
  [1045, 562],
  [1070, 610],
  [1055, 670],
  [1005, 690],
  [955, 670],
  [900, 650],
  [850, 640],
  [800, 644],
]);
const DETOUR_CROSS_BACK = poly([
  [975, 640],
  [1010, 615],
  [1060, 650],
  [1035, 700],
  [1000, 710],
]);

const F1_GATE_BLOCK = poly([[428, 862], [706, 1004], [690, 1048], [412, 906]]);
// 橙色施工围挡本体（面板 + 黄黑警戒带 + 底脚），边界按背景像素对齐
const F2_HOARD_BLOCK = poly([
  [800, 610],
  [990, 696],
  [1198, 788],
  [1194, 878],
  [988, 782],
  [800, 700],
]);
// 围挡前三只锥桶的底座占地
const F2_CONE_BLOCKS = [
  poly([[908, 746], [912, 734], [924, 730], [936, 734], [940, 746], [936, 758], [924, 762], [912, 758]]),
  poly([[980, 780], [985, 767], [998, 763], [1011, 767], [1016, 780], [1011, 794], [998, 798], [985, 794]]),
  poly([[1026, 816], [1031, 803], [1043, 799], [1055, 803], [1060, 816], [1055, 830], [1043, 834], [1031, 830]]),
];
// F3 车堆（含顶部两排电动车与坡道上的电动车）
const F3_BIKES_BLOCK = poly([
  [1600, 1010],
  [1595, 930],
  [1610, 860],
  [1700, 825],
  [1905, 865],
  [1910, 980],
  [1850, 1055],
  [1720, 1080],
  [1650, 1075],
]);
const F6_STAIRS_BLOCK = poly([[1638, 644], [1782, 716], [1722, 752], [1605, 682]]);
// 侧门连廊雨棚立柱底座（左二 + 右一）
const F6_COLUMN_BLOCKS = [
  poly([[1430, 828], [1436, 818], [1448, 816], [1456, 822], [1458, 834], [1450, 842], [1436, 840]]),
  poly([[1512, 858], [1518, 848], [1530, 846], [1538, 852], [1540, 864], [1532, 872], [1518, 870]]),
  poly([[1776, 708], [1782, 698], [1794, 696], [1802, 702], [1804, 714], [1796, 722], [1782, 720]]),
];
const F4_LOBBY_RAIL_BLOCK = poly([[1318, 517], [1450, 580], [1444, 594], [1326, 529]]);
const F4_LOBBY_RAIL_L_BLOCK = poly([[1248, 558], [1318, 517], [1326, 529], [1256, 570]]);
const F4_DOOR_BLOCK = poly([[944, 476], [1048, 426], [1052, 444], [948, 494]]);
const SIDE_DOOR_BLOCK = poly([[1526, 586], [1618, 632], [1608, 648], [1516, 602]]);
const F5_ELEV_BLOCK = poly([[1300, 442], [1440, 505], [1442, 518], [1302, 455]]);
const CORE_WALL_BLOCK = poly([[1462, 372], [1552, 418], [1515, 515], [1432, 468]]);
const CLASS_DOOR_BLOCK = poly([[2008, 648], [2070, 680], [2066, 692], [2004, 660]]);
const GATEHOUSE_BLOCK = poly([[300, 655], [492, 752], [468, 858], [285, 762]]);
const PERIM_FENCE_WEST = poly([[782, 1012], [1238, 1242], [1230, 1258], [774, 1028]]);
const PERIM_FENCE_EAST = poly([[1948, 1008], [2375, 805], [2388, 830], [1960, 1034]]);
// 施工坑洞/泥土与木板（含围挡右端后方露出的泥土区）
const F2_TRENCH_BLOCK = poly([
  [1190, 812],
  [1260, 835],
  [1330, 860],
  [1392, 895],
  [1398, 928],
  [1370, 950],
  [1325, 972],
  [1275, 975],
  [1230, 960],
  [1200, 930],
  [1180, 890],
]);
// 主入口坡道两侧扶手：下半段与现有平台栏板衔接，圈出坡道铺装、只在坡道下口留入口
const F4_RAMP_RAIL_FAR = poly([
  [997, 632],
  [1217, 452],
  [1227, 464],
  [1007, 644],
]);
const F4_RAMP_RAIL_NEAR = poly([
  [1118, 695],
  [1246, 551],
  [1258, 562],
  [1130, 706],
]);

// 出生点：校外人行道起点，距 F1 锚点约 172.7px（GUIDE_TO_F1 全程可站），开局不进入 80px 提示范围。
const SPAWN: Point = { x: 210, y: 834 };

const F1_ANCHOR: Point = { x: 366, y: 908 };
const F2_ANCHOR: Point = { x: 855, y: 745 };
const F3_ANCHOR: Point = { x: 1540, y: 1182 };
// F4 锚点落在主入口坡道铺装面内（原 (1238,602) 落在坡道右侧挡墙/扶手外，已按视觉边界内移）
const F4_ANCHOR: Point = { x: 1160, y: 600 };
const F5_ANCHOR: Point = { x: 1380, y: 504 };
const F6_ANCHOR: Point = { x: 1595, y: 795 };

const F1_FRONT = normalize({ x: 0.9473, y: 0.3203 });
const F2_FRONT = normalize({ x: 0.9959, y: -0.0905 });
const F3_FRONT = normalize({ x: 0.6191, y: -0.7853 });
const F4_FRONT = normalize({ x: -0.9271, y: -0.3747 });
const F5_FRONT = normalize({ x: -0.9923, y: 0.124 });
const F6_FRONT = normalize({ x: 0.678, y: -0.7351 });

// 转场实际引用的落点：F1-A → F1_INNER，F1-B → 坡道外通道（可站，距 F3 约 148px），F4/F6 → F4_LOBBY_LANDING。
const LANDINGS = {
  F1_INNER: { x: 685, y: 805 },
  F1B_SIDE_ENTRY: { x: 1400, y: 1230 },
  F4_LOBBY_LANDING: { x: 1314, y: 498 },
} as const;

// 预留（当前未接线，勿当作已生效）：
// - F2 绕行落点 (935,525)：位于 f2DetourOpen 门控段内，仅在门控开启后可站；当前 F2 为 advance 原地沿
//   GUIDE_TO_F4 继续走，不落点。
// - 终点落点 (1930,724) 与 world.triggerRect (1882,692,96,64)：当前 F5 以 finish 过场直接进入到达页，
//   不使用触发框；若以后改为走到教室门口触发，再接入该落点与触发框。

// 引导路径（美术按真实 canStand 图 BFS 生成并以 0.5px 步长复核）
const GUIDE_TO_F1: readonly Point[] = [
  { x: 210, y: 834 },
  { x: 366, y: 908 },
];

const GUIDE_TO_F2: readonly Point[] = [
  { x: 685, y: 805 },
  { x: 855, y: 745 },
];

// F2 → F4：从围挡前人行道向左绕过围挡左端 → 贴围挡后方真实道路东行 → 坡道下口进入 → 上行到坡道锚点
const GUIDE_TO_F4: readonly Point[] = [
  { x: 855, y: 745 },
  { x: 760, y: 753 },
  { x: 758, y: 720 },
  { x: 765, y: 650 },
  { x: 785, y: 600 },
  { x: 810, y: 592 },
  { x: 850, y: 600 },
  { x: 900, y: 612 },
  { x: 960, y: 620 },
  { x: 1000, y: 662 },
  { x: 1045, y: 662 },
  { x: 1105, y: 632 },
  { x: 1160, y: 600 },
];

const GUIDE_TO_F5_FROM_F4: readonly Point[] = [
  { x: 1314, y: 498 },
  { x: 1380, y: 504 },
];

const GUIDE_TO_F5_FROM_F4B: readonly Point[] = [
  { x: 1314, y: 498 },
  { x: 1380, y: 504 },
];

// B 路线引导（F1-B 落点 → F3 坡道口 → 清障后沿坡道上行 → F6 连廊前坪 → F5 电梯厅）
const GUIDE_TO_F3_FROM_F1B: readonly Point[] = [
  { x: 1400, y: 1230 },
  { x: 1470, y: 1180 },
  { x: 1510, y: 1200 },
  { x: 1545, y: 1205 },
  // 从坡口正面扇区切近，保证 56px 正面自动触发
  { x: 1575, y: 1150 },
  { x: 1540, y: 1182 },
];

const GUIDE_TO_F6_FROM_F3: readonly Point[] = [
  { x: 1540, y: 1182 },
  { x: 1610, y: 1148 },
  { x: 1668, y: 1085 },
  { x: 1705, y: 975 },
  { x: 1760, y: 850 },
  { x: 1730, y: 815 },
  { x: 1650, y: 802 },
  { x: 1595, y: 795 },
];

const GUIDE_TO_F5_FROM_F6: readonly Point[] = [
  { x: 1314, y: 498 },
  { x: 1380, y: 504 },
];

// ---------------------------------------------------------------------------
// 简化矢量背景降级（背景图加载失败时使用；与 r1 几何同坐标，仅用于降级可玩）
// ---------------------------------------------------------------------------

const FALLBACK_GROUND = {
  background: '#FAF5E3',
  polygons: [
    // 可走区域
    { points: OUT_FRONT, fill: '#FBE9D1', stroke: '#182C47', width: 3 },
    { points: OUT_RIGHT, fill: '#FBE9D1', stroke: '#182C47', width: 3 },
    { points: F1_GATE, fill: '#FBE9D1', stroke: '#8993A4', width: 2 },
    { points: F3_RAMP, fill: '#F3E6CE', stroke: '#8993A4', width: 2 },
    { points: F3_RAMP_NET, fill: '#F3E6CE', stroke: '#8993A4', width: 2 },
    { points: SIDE_RAMP_LANDING, fill: '#F3E6CE', stroke: '#8993A4', width: 2 },
    { points: SIDE_INNER, fill: '#F3E6CE', stroke: '#8993A4', width: 2 },
    { points: F6_CORRIDOR, fill: '#EFE2CC', stroke: '#9AA1AA', width: 2 },
    { points: MAIN_A, fill: '#C5B097', stroke: '#182C47', width: 3 },
    { points: MAIN_B, fill: '#C5B097', stroke: '#182C47', width: 3 },
    { points: F4_RAMP, fill: '#EED8CA', stroke: '#182C47', width: 3 },
    { points: LOBBY, fill: '#F9ECD8', stroke: '#182C47', width: 4 },
    { points: MAIN_ENTRY, fill: '#F9ECD8', stroke: '#8993A4', width: 2 },
    { points: SIDE_ENTRY, fill: '#F9ECD8', stroke: '#8993A4', width: 2 },
    { points: CLASS_CORRIDOR, fill: '#F2E4CC', stroke: '#8993A4', width: 2 },
    { points: F1_INNER_AREA, fill: '#F9ECD8', stroke: '#8993A4', width: 2 },
    // F2 绕行门控段
    { points: DETOUR_WEST, fill: '#E9D9BE', stroke: '#8993A4', width: 2 },
    { points: DETOUR_CROSS_WEST, fill: '#E9D9BE', stroke: '#8993A4', width: 2 },
    { points: DETOUR_CROSS_BACK, fill: '#E9D9BE', stroke: '#8993A4', width: 2 },
    // 障碍与构筑物
    { points: F1_GATE_BLOCK, fill: '#8993A4', stroke: '#182C47', width: 3 },
    { points: F2_HOARD_BLOCK, fill: '#FFC42F', stroke: '#3D4158', width: 4 },
    ...F2_CONE_BLOCKS.map((points) => ({ points, fill: '#F08A24', stroke: '#3D4158', width: 2 })),
    { points: F3_BIKES_BLOCK, fill: '#9AA1AA', stroke: '#182C47', width: 2 },
    { points: F6_STAIRS_BLOCK, fill: '#B8B2A6', stroke: '#182C47', width: 2 },
    ...F6_COLUMN_BLOCKS.map((points) => ({ points, fill: '#D8D2C4', stroke: '#182C47', width: 2 })),
    { points: F4_RAMP_RAIL_FAR, fill: '#9AA1AA', stroke: '#182C47', width: 2 },
    { points: F4_RAMP_RAIL_NEAR, fill: '#9AA1AA', stroke: '#182C47', width: 2 },
    { points: F4_LOBBY_RAIL_BLOCK, fill: '#8993A4', stroke: '#182C47', width: 2 },
    { points: F4_LOBBY_RAIL_L_BLOCK, fill: '#8993A4', stroke: '#182C47', width: 2 },
    { points: F4_DOOR_BLOCK, fill: '#3D4158', stroke: '#182C47', width: 3 },
    { points: SIDE_DOOR_BLOCK, fill: '#6F7785', stroke: '#182C47', width: 2 },
    { points: F5_ELEV_BLOCK, fill: '#8C8C95', stroke: '#182C47', width: 3 },
    { points: CORE_WALL_BLOCK, fill: '#6B7280', stroke: '#182C47', width: 3 },
    { points: CLASS_DOOR_BLOCK, fill: '#57AEB3', stroke: '#182C47', width: 2 },
    { points: GATEHOUSE_BLOCK, fill: '#C9B79C', stroke: '#182C47', width: 3 },
    { points: PERIM_FENCE_WEST, fill: '#9AA1AA', stroke: '#182C47', width: 2 },
    { points: PERIM_FENCE_EAST, fill: '#9AA1AA', stroke: '#182C47', width: 2 },
    { points: F2_TRENCH_BLOCK, fill: '#7C6A55', stroke: '#182C47', width: 2 },
  ],
  texts: [
    { text: '第二关背景降级示意 · 简化矢量', x: 310, y: 565, size: 30, weight: 'bold', color: '#182C47' },
    { text: '（背景图加载失败时使用）', x: 310, y: 600, size: 22, weight: '600', color: '#5B6B7C' },
    { text: 'F1 校门闸机 / 石墩', x: 330, y: 930, size: 22, weight: 'bold', color: '#182C47' },
    { text: 'F2 主校道施工围挡', x: 900, y: 690, size: 22, weight: 'bold', color: '#182C47' },
    { text: 'F4 主入口坡道门', x: 1150, y: 470, size: 22, weight: 'bold', color: '#182C47' },
    { text: 'F5 教学楼电梯', x: 1330, y: 360, size: 22, weight: 'bold', color: '#182C47' },
    { text: 'F3 侧门坡道', x: 1450, y: 1250, size: 22, weight: 'bold', color: '#182C47' },
    { text: 'F6 侧门连廊', x: 1520, y: 720, size: 22, weight: 'bold', color: '#182C47' },
  ],
};

// ---------------------------------------------------------------------------
// 六个摩擦点：A 路线 F1 → F2 → F4 → F5；B 路线 F1 → F3 → F6 → F5
// 来源一律「待核实」，不写成已核实
// ---------------------------------------------------------------------------

const points: Record<'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F6', FrictionPointConfig> = {
  F1: {
    id: 'F1',
    name: '校门入口闸机与石墩',
    sub: '石墩挡道 · 闸机通道太窄',
    lead: '石墩挡道、闸机通道太窄。你可以：',
    promptVerb: '查看闸机',
    goalLabel: '校门入口',
    viewGoal: '查看闸机',
    travelGoal: '前往校门入口',
    activeMarkerLabel: 'F1 · 闸机石墩',
    routeStepLabel: 'F1 校门',
    promptOffsetY: 64,
    anchor: F1_ANCHOR,
    front: F1_FRONT,
    markerLabelOffset: { x: 0, y: 46 },
    panelOptsAriaLabel: '处理校门入口闸机与石墩的两个选择',
    // 来源一律待核实，不写成已核实
    sourceIds: ['待核实'],
    options: {
      A: {
        key: 'A',
        title: '绕到正门侧无障碍坡道',
        hint: '沿校外人行道折返、过一次斑马线并刷卡进侧坡道，不求助',
        extraMin: 10,
        waitMin: 2,
        waitRange: [1, 3],
        detourM: 450,
        help: 0,
        extraClicks: 0,
        resolvedBy: 'detour_ramp',
      },
      B: {
        key: 'B',
        title: '请保安开侧门',
        hint: '请保安打开侧门；侧门有门槛需慢行 1 分钟，等约 7–15 分钟',
        extraMin: 1,
        waitMin: 10,
        waitRange: [7, 15],
        detourM: 0,
        help: 1,
        extraClicks: 0,
        resolvedBy: 'guard_side_gate',
        waitCard: {
          title: '等待保安约 7–15 分钟（本趟按 10 分钟计）',
          sub: '本趟按 10 分钟计（门槛慢行 1 分钟）/ 求助 +1 · 请保安开侧门',
          announce: '等待保安约 7–15 分钟，本趟按 10 分钟计，行程加 11 分钟，求助加 1 次。可以按空格跳过。',
          missionDetail:
            '正在等待保安打开侧门：等待约 7–15 分钟（本趟按 10 分钟计）、门槛慢行 1 分钟、求助 +1。等待卡结束后沿侧门外通道前往 F3 侧门坡道；可点击或按空格 / Esc 跳过，期间计数器暂停。',
        },
      },
    },
    cg: {
      asset: 'cg-f1-gate-turnstiles.jpg',
      placeholder: false,
      ariaLabel: '校门入口闸机与石墩',
      lines: [
        '“校门入口，石墩错落挡在闸机前，通道窄得轮椅过不去。”',
        '“门柱上的无障碍牌，还指着这个被石墩堵住的口。”',
      ],
      dialog: false,
      timing: 'prePanel',
    },
    mission: {
      travel:
        '你坐轮椅从校门出发，要去教学楼教室门口。先沿橙黄虚线和箭头走到校门入口，处理挡住轮椅的石墩和窄闸机；靠近会自动弹出选项，也可按 E / 空格打开。',
      near: '已到校门入口，石墩挡道、闸机通道太窄：按 E / 空格 / Enter 打开选择面板。',
      panelOutcome:
        '选 A 走正门路线：绕正门侧无障碍坡道（+450m、约 12 分钟，含过街/门禁等待 1–3 分钟，按 2 分钟计），再走 F2 主校道围挡 → F4 主入口坡道 → F5 教学楼电梯；选 B 走侧门路线：请保安开侧门（等待约 7–15 分钟，按 10 分钟计；求助 1 次；门槛慢行 1 分钟），再走 F3 侧门坡道 → F6 侧门连廊 → F5 教学楼电梯。',
    },
    settlementStory: {
      A: '校门入口被石墩和窄闸机挡住：绕到正门侧的无障碍坡道，沿校外人行道折返、过一次斑马线并刷卡进侧坡道，多走 450 米、多花 12 分钟（含过街和门禁等待约 1–3 分钟，按 2 分钟计）。',
      B: '校门入口被石墩和窄闸机挡住：请保安开侧门，等约 7–15 分钟（按 10 分钟计）、求助 1 次；侧门有门槛需慢行 1 分钟，闸机还是原样。',
    },
    resolvedText: {
      A: {
        markerLabel: 'F1 · 已走正门侧坡道 · 闸机原样',
        toast: '已过街刷卡进侧坡道 · 闸机与石墩保持原样',
      },
      B: { markerLabel: 'F1 · 保安开侧门 · 闸机原样', toast: '保安打开了侧门（有门槛，需慢行） · 闸机原样' },
    },
    resolveEffects: {
      A: [],
      B: [{ kind: 'npc', label: '保安', x: 430, y: 860, color: 0x5b8fb9 }],
    },
    transitions: {
      A: {
        kind: 'fade',
        target: 'F2',
        guideId: 'GUIDE_TO_F2',
        route: 'A',
        landing: LANDINGS.F1_INNER,
        facing: 'right',
        preAnnounce:
          '绕到正门侧无障碍坡道：绕路 450 米，行程加 12 分钟（含过街和门禁等待约 1–3 分钟，本趟按 2 分钟计）。',
        toast: '已过街刷卡进侧坡道 · 下一步：前往主校道围挡',
        missionDetail:
          '正在从正门侧无障碍坡道进入校园：行程已 +12 分钟（含等待约 1–3 分钟，按 2 分钟计）、绕路 +450 米。接下来沿主校道前往 F2 施工围挡。',
        endAnnounce:
          '已过街刷卡进侧坡道。行程 {time} 分钟，绕路 {detour} 米，等待 {wait} 分钟，求助 {help} 次。',
      },
      B: {
        kind: 'fade',
        target: 'F3',
        guideId: 'GUIDE_TO_F3_FROM_F1B',
        route: 'B',
        landing: LANDINGS.F1B_SIDE_ENTRY,
        facing: 'right',
        preAnnounce:
          '请保安开侧门：等待约 7–15 分钟（本趟按 10 分钟计）、求助 1 次；侧门有门槛需慢行 1 分钟。闸机与石墩保持原样。',
        toast: '保安打开了侧门（有门槛，需慢行） · 下一步：前往侧门坡道',
        missionDetail:
          '正在从保安打开的侧门进入校园侧通道：等待约 7–15 分钟（本趟按 10 分钟计）、求助 +1、门槛慢行 1 分钟；闸机与石墩保持原样。接下来沿侧门外通道前往 F3 侧门坡道。',
        endAnnounce:
          '保安打开了侧门。行程 {time} 分钟，绕路 {detour} 米，等待 {wait} 分钟，求助 {help} 次。',
      },
    },
  },
  F2: {
    id: 'F2',
    name: '主校道施工围挡',
    sub: '围挡占道 · 没有临时坡口',
    lead: '主校道被施工围挡截断。你可以：',
    promptVerb: '查看围挡',
    goalLabel: '主校道围挡',
    viewGoal: '查看围挡',
    travelGoal: '前往主校道围挡',
    activeMarkerLabel: 'F2 · 主校道围挡',
    routeStepLabel: 'F2 施工围挡',
    promptOffsetY: 98,
    anchor: F2_ANCHOR,
    front: F2_FRONT,
    markerLabelOffset: { x: 0, y: 46 },
    panelOptsAriaLabel: '处理主校道施工围挡的两个选择',
    sourceIds: ['待核实'],
    options: {
      A: {
        key: 'A',
        title: '绕到下一个路口斑马线',
        hint: '退回路口、往返两次过街走斑马线，围挡保持原样，不求助',
        extraMin: 12,
        waitMin: 4,
        waitRange: [2, 6],
        detourM: 550,
        help: 0,
        extraClicks: 0,
        resolvedBy: 'zebra_crossing',
      },
      B: {
        key: 'B',
        title: '请施工人员带过',
        hint: '请施工人员带你穿过围挡；围挡内通道窄需慢行 1 分钟，等约 7–15 分钟',
        extraMin: 1,
        waitMin: 10,
        waitRange: [7, 15],
        detourM: 0,
        help: 1,
        extraClicks: 0,
        resolvedBy: 'worker_bypass',
      },
    },
    cg: {
      asset: 'cg-f2-campus-construction.jpg',
      placeholder: false,
      ariaLabel: '主校道施工围挡',
      lines: [
        '“主校道被施工围挡拦腰截断，围挡上还挂着直行箭头。”',
        '“要么绕到下一个路口走斑马线，要么请施工人员带过。”',
      ],
      dialog: false,
      timing: 'prePanel',
    },
    mission: {
      travel:
        '沿橙黄虚线和箭头走上主校道，前往被施工围挡占去的人行道。靠近围挡会自动弹出选项；处理后继续前往教学楼主入口。',
      near: '已到主校道施工围挡前：按 E / 空格打开选择面板。',
      panelOutcome:
        '选 A 退回下一个路口、往返两次过街走斑马线（+550m、约 16 分钟，含等灯 2–6 分钟，按 4 分钟计），继续走正门路线去教学楼主入口 F4；选 B 请施工人员带过（等待约 7–15 分钟，按 10 分钟计；求助 1 次；围挡内慢行 1 分钟），围挡保持原样。',
    },
    settlementStory: {
      A: '主校道施工围挡占去人行道和坡口：退回下一个路口、往返两次走斑马线，多走 550 米、多花 16 分钟（含两次等灯约 2–6 分钟，按 4 分钟计）。',
      B: '主校道施工围挡占去人行道和坡口：请施工人员带过，等约 7–15 分钟（按 10 分钟计）、求助 1 次；围挡内通道窄需慢行 1 分钟，围挡还是原样。',
    },
    resolvedText: {
      A: { markerLabel: 'F2 · 已绕两次斑马线 · 围挡原样', toast: '已绕两次斑马线 · 围挡保持原样' },
      B: { markerLabel: 'F2 · 施工人员带过 · 围挡原样', toast: '施工人员带你穿过围挡 · 围挡仍保持原样' },
    },
    resolveEffects: {
      A: [
        { kind: 'openGate', gate: 'f2DetourOpen' },
        {
          kind: 'dashedPolyline',
          points: GUIDE_TO_F4,
          color: DEST_TEAL,
          alpha: 0.5,
          width: 3,
          dash: 8,
          gap: 9,
        },
        {
          kind: 'rotatedRects',
          rects: Array.from({ length: 5 }, (_, i) => ({
            cx: 682 + i * 20,
            cy: 731 + i * 9,
            w: 12,
            h: 58,
            angle: -0.42,
            color: 0xffffff,
            alpha: 0.82,
          })),
        },
      ],
      B: [
        // 施工人员带过：围挡本身保持原样，角色沿绕行步道走到主入口
        { kind: 'openGate', gate: 'f2DetourOpen' },
        { kind: 'npc', label: '施工人员', x: 908, y: 706, color: 0x759ebb },
      ],
    },
    transitions: {
      A: {
        kind: 'advance',
        target: 'F4',
        guideId: 'GUIDE_TO_F4',
        toast: '已绕两次斑马线 · 下一步：前往教学楼主入口',
        appendNextStep: false,
      },
      B: {
        kind: 'advance',
        target: 'F4',
        guideId: 'GUIDE_TO_F4',
        toast: '施工人员带你穿过围挡 · 下一步：前往教学楼主入口',
        appendNextStep: false,
      },
    },
  },
  F3: {
    id: 'F3',
    name: '侧门坡道被电动车堵住',
    sub: '电动车堵住坡道口',
    lead: '侧门坡道的坡口被电动车堵死了。你可以：',
    promptVerb: '查看坡道',
    goalLabel: '侧门坡道',
    viewGoal: '查看坡道',
    travelGoal: '前往侧门坡道',
    activeMarkerLabel: 'F3 · 电动车堵坡道',
    routeStepLabel: 'F3 侧门坡道',
    promptOffsetY: 98,
    anchor: F3_ANCHOR,
    front: F3_FRONT,
    markerLabelOffset: { x: 0, y: 46 },
    panelOptsAriaLabel: '处理侧门坡道被电动车堵住的两个选择',
    sourceIds: ['待核实'],
    options: {
      A: {
        key: 'A',
        title: '自己挪开电动车',
        hint: '把堵在坡口的电动车一辆辆推到路侧停放区，再折返坡口；额外点击 1 次，不求助',
        extraMin: 6,
        waitMin: 0,
        detourM: 180,
        help: 0,
        extraClicks: 1,
        resolvedBy: 'move_bikes_self',
        stateUpdates: { bikesState: 'cleared', bikesMovedBy: 'self' },
        actionCard: {
          kicker: '清障操作 · 额外点击不计权重',
          title: '自己挪开电动车',
          sub: '额外点击 1 次 · 行程 +6 分钟 / 折返 180 米',
          button: '挪开电动车（空格 / 点击 · 额外点击 +1）',
          foot: '需要额外点击 1 次 · 期间计数器暂停',
          showBar: false,
          announce: '自己挪开电动车，需要额外点击 1 次，行程加 6 分钟、绕路 180 米。按空格或点击执行。',
          missionDetail:
            '正在挪开侧门坡口的电动车：按空格或点击完成额外点击，随后坡道清出，继续前往侧门连廊 F6。期间计数器暂停。',
        },
      },
      B: {
        key: 'B',
        title: '请保安 / 楼管挪车',
        hint: '请侧门岗亭的保安或楼管过来挪车；在坡口等候，不折返，等约 3–7 分钟',
        extraMin: 0,
        waitMin: 5,
        waitRange: [3, 7],
        detourM: 0,
        help: 1,
        extraClicks: 0,
        resolvedBy: 'move_bikes_staff',
        stateUpdates: { bikesState: 'cleared', bikesMovedBy: 'staff' },
        waitCard: {
          kicker: '时间跳切 · 不用真的等',
          title: '等待保安 / 楼管约 3–7 分钟（本趟按 5 分钟计）',
          sub: '本趟按 5 分钟计 / 求助 +1 · 请保安 / 楼管挪车',
          button: '跳过（空格 / 点击）',
          foot: '约 1.5 秒后自动继续 · 期间计数器暂停',
          showBar: true,
          announce: '等待保安或楼管约 3–7 分钟，本趟按 5 分钟计，行程加 5 分钟，求助加 1 次。可以按空格跳过。',
          missionDetail:
            '正在等待保安 / 楼管挪车：等待约 3–7 分钟（本趟按 5 分钟计）、求助 +1。等待卡结束后坡道清出，继续前往侧门连廊 F6；可点击或按空格 / Esc 跳过，期间计数器暂停。',
        },
      },
    },
    cg: {
      asset: 'cg-f3-side-ramp-ebikes.jpg',
      placeholder: false,
      ariaLabel: '侧门坡道被电动车堵住',
      lines: [
        '“侧门坡道的坡口被电动车堵死了，轮椅根本上不去。”',
        '“要么自己一辆辆挪开，要么请保安 / 楼管来挪。”',
      ],
      dialog: false,
      timing: 'prePanel',
    },
    mission: {
      travel:
        '沿橙黄虚线和箭头走到侧门坡道口，处理堵在坡道上的电动车。清开后沿坡道上行，继续前往侧门连廊 F6。',
      near: '已到侧门坡道口，坡道被电动车堵住：按 E / 空格打开选择面板。',
      panelOutcome:
        '两种选择都会清开侧门坡道；坡道露出后，路侧仍留 1–2 辆电动车。之后沿坡道上行，前往侧门连廊 F6。',
      panelAnnounce:
        'F3 侧门坡道被电动车堵住。A 自己挪开电动车：行程加 6 分钟，绕路 180 米，额外点击 1 次。B 请保安 / 楼管挪车：行程加 5 分钟，等待约 3–7 分钟（本趟按 5 分钟计），求助 1 次。',
    },
    settlementStory: {
      A: '侧门坡道被电动车堵死：自己把车一辆辆推到路侧停放区再折返，多走 180 米、多花 6 分钟（含清障慢行 2 分钟）、额外点击 1 次；坡道清出。',
      B: '侧门坡道被电动车堵死：请保安 / 楼管挪车，等约 3–7 分钟（按 5 分钟计）、求助 1 次；坡道清出，路侧仍留 1–2 辆电动车。',
    },
    resolvedText: {
      A: {
        markerLabel: 'F3 · 自己挪开 · 坡道清出',
        toast: '自己挪开了堵坡道的电动车 · 坡道清出，路侧留 1–2 辆',
      },
      B: {
        markerLabel: 'F3 · 保安楼管挪开 · 坡道清出',
        toast: '保安 / 楼管挪走了电动车 · 坡道清出，路侧留 1–2 辆',
      },
    },
    resolveEffects: {
      A: [
        { kind: 'setRampOpen' },
        { kind: 'setPropVisible', propId: 'prop-f3-ramp-clear', visible: true },
        {
          kind: 'dashedPolyline',
          points: GUIDE_TO_F6_FROM_F3,
          color: DEST_TEAL,
          alpha: 0.5,
          width: 3,
          dash: 8,
          gap: 9,
        },
      ],
      B: [
        { kind: 'setRampOpen' },
        { kind: 'setPropVisible', propId: 'prop-f3-ramp-clear', visible: true },
        { kind: 'npc', label: '保安 / 楼管', x: 1470, y: 1140, color: 0x5b8fb9 },
      ],
    },
    transitions: {
      A: {
        kind: 'advance',
        target: 'F6',
        guideId: 'GUIDE_TO_F6_FROM_F3',
        toast: '自己挪开了电动车 · 下一步：前往侧门连廊',
        appendNextStep: false,
      },
      B: {
        kind: 'advance',
        target: 'F6',
        guideId: 'GUIDE_TO_F6_FROM_F3',
        toast: '保安 / 楼管挪走了电动车 · 下一步：前往侧门连廊',
        appendNextStep: false,
      },
    },
  },
  F4: {
    id: 'F4',
    name: '教学楼主入口坡道门被锁',
    sub: '主入口只有台阶 · 坡道门锁着',
    lead: '主入口坡道尽头的门锁着。你可以：',
    promptVerb: '查看坡道门',
    goalLabel: '教学楼主入口',
    viewGoal: '查看坡道门',
    travelGoal: '前往教学楼主入口',
    activeMarkerLabel: 'F4 · 主入口坡道门',
    routeStepLabel: 'F4 主入口坡道',
    promptOffsetY: 98,
    anchor: F4_ANCHOR,
    front: F4_FRONT,
    markerLabelOffset: { x: 0, y: 46 },
    panelOptsAriaLabel: '处理教学楼主入口坡道门的两个选择',
    sourceIds: ['待核实'],
    options: {
      A: {
        key: 'A',
        title: '等楼管开侧面临时通道',
        hint: '等楼管打开侧面临时通道；临时坡道需慢行 2 分钟，等约 10–25 分钟',
        extraMin: 2,
        waitMin: 15,
        waitRange: [10, 25],
        detourM: 0,
        help: 1,
        extraClicks: 0,
        resolvedBy: 'wait_staff',
        waitCard: {
          title: '等待楼管约 10–25 分钟（本趟按 15 分钟计）',
          sub: '本趟按 15 分钟计（临时坡道慢行 2 分钟）/ 求助 +1 · 等楼管开侧面临时通道',
          announce: '等待楼管约 10–25 分钟，本趟按 15 分钟计，行程加 17 分钟，求助加 1 次。可以按空格跳过。',
          missionDetail:
            '正在等待楼管打开侧面临时通道：等待约 10–25 分钟（本趟按 15 分钟计），临时坡道慢行 2 分钟、求助 +1。等待卡结束后会进入电梯厅；可点击或按空格 / Esc 跳过，期间计数器暂停。',
        },
      },
      B: {
        key: 'B',
        title: '换去侧门电梯厅入口',
        hint: '换去侧门电梯厅入口，直接到 F5，不经过也不补算 F6、F3',
        extraMin: 15,
        waitMin: 3,
        waitRange: [2, 4],
        detourM: 660,
        help: 0,
        extraClicks: 0,
        resolvedBy: 'switch_side_lobby',
      },
    },
    cg: {
      asset: 'cg-f4-locked-ramp-door.jpg',
      placeholder: false,
      ariaLabel: '教学楼主入口坡道门被锁',
      lines: [
        '“坡道明明修到了门口，尽头的双扇门却挂着铁链和大锁。”',
        '“等楼管开侧面临时通道，或者换去侧门电梯厅。”',
      ],
      dialog: false,
      timing: 'prePanel',
    },
    mission: {
      travel:
        '继续沿橙黄虚线和箭头走到教学楼主入口。主入口只有台阶，侧面的坡道门锁着：可以等楼管开侧面临时通道，或换去侧门电梯厅入口。',
      near: '已到教学楼主入口，坡道门锁着：按 E / 空格打开选择面板。',
      panelOutcome:
        '选 A 留在主入口等楼管开侧面临时通道（等待约 10–25 分钟，按 15 分钟计；求助 1 次；临时坡道慢行 2 分钟）；选 B 换去侧门电梯厅入口（+660m、约 18 分钟，含内部道路/门禁等待 2–4 分钟，按 3 分钟计），直接到 F5，不经过也不补算 F6、F3。',
    },
    settlementStory: {
      A: '教学楼主入口的坡道门锁着：等楼管打开侧面临时通道，等约 10–25 分钟（按 15 分钟计）、求助 1 次；临时坡道需慢行 2 分钟，坡道门仍锁着。',
      B: '教学楼主入口的坡道门锁着：换去侧门电梯厅入口，多走 660 米、多花 18 分钟（含内部道路和门禁等待约 2–4 分钟，按 3 分钟计；不经过 F6、F3）。',
    },
    resolvedText: {
      A: { markerLabel: 'F4 · 临时通道已开 · 坡道门仍锁', toast: '楼管打开了侧面临时通道（坡道需慢行） · 坡道门仍锁' },
      B: { markerLabel: 'F4 · 已换侧门 · 主入口仍锁', toast: '已换到侧门电梯厅入口（门禁已刷开） · 直接到教学楼电梯 · 不补算 F6、F3' },
    },
    resolveEffects: {
      A: [
        {
          kind: 'dashedPolyline',
          points: [F4_ANCHOR, { x: 1276, y: 552 }, LANDINGS.F4_LOBBY_LANDING],
          color: DEST_TEAL,
          alpha: 0.55,
          width: 3,
          dash: 8,
          gap: 9,
        },
        { kind: 'npc', label: '楼管', x: 1296, y: 548, color: 0x5b8fb9 },
      ],
      B: [],
    },
    transitions: {
      A: {
        kind: 'fade',
        target: 'F5',
        guideId: 'GUIDE_TO_F5_FROM_F4',
        landing: LANDINGS.F4_LOBBY_LANDING,
        facing: 'right',
        preAnnounce: '等待楼管约 10–25 分钟（本趟按 15 分钟计），楼管打开了侧面临时通道。',
        toast: '楼管打开了侧面临时通道（坡道需慢行） · 下一步：前往教学楼电梯',
        missionDetail:
          '正在通过楼管打开的侧面临时通道进入电梯厅：等待约 10–25 分钟（本趟按 15 分钟计）、临时坡道慢行 2 分钟、求助 +1；坡道门仍锁着。接下来前往 F5 教学楼电梯。',
        endAnnounce:
          '已通过侧面临时通道进入电梯厅。行程 {time} 分钟，绕路 {detour} 米，等待 {wait} 分钟，求助 {help} 次。',
      },
      B: {
        kind: 'fade',
        target: 'F5',
        guideId: 'GUIDE_TO_F5_FROM_F4B',
        landing: LANDINGS.F4_LOBBY_LANDING,
        facing: 'right',
        skipPoints: ['F6', 'F3'],
        setsRouteSwitch: true,
        routeStepOverride: 'F4 换侧门',
        preAnnounce:
          '换去侧门电梯厅入口：绕路 660 米，行程加 18 分钟（含内部道路和门禁等待约 2–4 分钟，本趟按 3 分钟计）。',
        toast: '已换到侧门电梯厅入口（门禁已刷开） · 直接到教学楼电梯 · 不补算 F6、F3',
        missionDetail:
          '正在换到侧门电梯厅入口：绕路 +660 米、行程 +18 分钟（含内部道路和门禁等待约 2–4 分钟，本趟按 3 分钟计），直接前往教学楼电梯，不经过也不补算 F6、F3。',
        endAnnounce:
          '已换到侧门电梯厅入口，直接到教学楼电梯。行程 {time} 分钟，绕路 {detour} 米，等待 {wait} 分钟，求助 {help} 次。',
      },
    },
  },
  F5: {
    id: 'F5',
    name: '教学楼电梯停运',
    sub: '电梯停运 · 楼梯在旁',
    lead: '电梯停运了。你可以：',
    promptVerb: '查看电梯',
    goalLabel: '教学楼电梯',
    viewGoal: '查看电梯',
    travelGoal: '前往教学楼电梯',
    activeMarkerLabel: 'F5 · 教学楼电梯',
    routeStepLabel: 'F5 教学楼电梯',
    promptOffsetY: 98,
    anchor: F5_ANCHOR,
    front: F5_FRONT,
    markerLabelOffset: { x: 0, y: 46 },
    panelOptsAriaLabel: '处理教学楼电梯停运的两个选择',
    sourceIds: ['待核实'],
    options: {
      A: {
        key: 'A',
        title: '等工作人员启动备用电梯',
        hint: '等工作人员到场检查、切换并试运行备用电梯，送你到教室所在楼层',
        extraMin: 0,
        waitMin: 22,
        waitRange: [15, 35],
        detourM: 0,
        help: 1,
        extraClicks: 0,
        resolvedBy: 'wait_staff',
        waitCard: {
          title: '等待工作人员约 15–35 分钟（本趟按 22 分钟计）',
          sub: '本趟按 22 分钟计 / 求助 +1 · 等工作人员启动备用电梯',
          announce: '等待工作人员约 15–35 分钟，本趟按 22 分钟计，行程加 22 分钟，求助加 1 次。可以按空格跳过。',
          missionDetail:
            '正在等待工作人员启动备用电梯：等待约 15–35 分钟（本趟按 22 分钟计）、求助 +1。等待卡结束后会前往教室门口；可点击或按空格 / Esc 跳过，期间计数器暂停。',
        },
      },
      B: {
        key: 'B',
        title: '换到另一翼货梯',
        hint: '沿指引绕到另一翼货梯（含门禁与候梯等待），不求助',
        extraMin: 16,
        waitMin: 7,
        waitRange: [5, 10],
        detourM: 720,
        help: 0,
        extraClicks: 0,
        resolvedBy: 'other_freight_lift',
      },
    },
    cg: {
      asset: 'cg-f5-elevator-stopped.jpg',
      placeholder: false,
      ariaLabel: '教学楼电梯停运',
      lines: [
        '“教学楼电梯拉着维护带，琥珀灯亮着，轿厢门紧闭。”',
        '“等工作人员启动备用电梯，或换到另一翼货梯。”',
      ],
      dialog: false,
      timing: 'prePanel',
    },
    mission: {
      travel:
        '沿橙黄虚线和箭头走到教学楼电梯前。电梯停运：可以等工作人员启动备用电梯，或换到另一翼货梯；处理完就到教室门口。',
      near: '已到教学楼电梯前，电梯贴着停运带：按 E / 空格打开选择面板。',
      panelOutcome:
        '选 A 等工作人员启动备用电梯（等待约 15–35 分钟，按 22 分钟计；求助 1 次）；选 B 绕到另一翼货梯（+720m、约 23 分钟，含门禁/候梯等待 5–10 分钟，按 7 分钟计）。两种选择都会把你送到教室所在楼层，随后显示本段结算。',
      afterSwitchTravel:
        '已换到侧门电梯厅入口，不经过也不补算 F6、F3。沿橙黄虚线和箭头走到教学楼电梯前：电梯停运，可以等工作人员启动备用电梯，或换到另一翼货梯；处理完就到教室门口。',
    },
    settlementStory: {
      A: '教学楼电梯停运：等工作人员启动备用电梯，等约 15–35 分钟（按 22 分钟计）、求助 1 次。',
      B: '教学楼电梯停运：换到另一翼货梯，多走 720 米、多花 23 分钟（含门禁和候梯等待约 5–10 分钟，按 7 分钟计）。',
    },
    resolvedText: {
      A: { markerLabel: 'F5 · 备用电梯已启动', toast: '工作人员启动了备用电梯 · 即将抵达教室门口' },
      B: { markerLabel: 'F5 · 已从另一翼货梯上楼', toast: '已从另一翼货梯上楼 · 即将抵达教室门口' },
    },
    resolveEffects: {
      A: [{ kind: 'npc', label: '工作人员', x: 1331, y: 535, color: 0x57aeb3 }],
      B: [],
    },
    transitions: {
      A: {
        kind: 'finish',
        toast: '工作人员启动了备用电梯 · 即将抵达教室门口',
        announce: '工作人员启动了备用电梯，即将抵达教室门口。',
      },
      B: {
        kind: 'finish',
        toast: '已从另一翼货梯上楼 · 即将抵达教室门口',
        announce: '已从另一翼货梯上楼，即将抵达教室门口。',
      },
    },
  },
  F6: {
    id: 'F6',
    name: '侧门连廊只有台阶',
    sub: '只有台阶 · 没有坡道',
    lead: '侧门连廊中段只有台阶，没有坡道。你可以：',
    promptVerb: '查看连廊',
    goalLabel: '侧门连廊',
    viewGoal: '查看连廊',
    travelGoal: '前往侧门连廊',
    activeMarkerLabel: 'F6 · 侧门连廊',
    routeStepLabel: 'F6 侧门连廊',
    promptOffsetY: 98,
    anchor: F6_ANCHOR,
    front: F6_FRONT,
    markerLabelOffset: { x: 0, y: 46 },
    panelOptsAriaLabel: '处理侧门连廊台阶的两个选择',
    sourceIds: ['待核实'],
    options: {
      A: {
        key: 'A',
        title: '绕地面通道',
        hint: '退回侧门内广场，绕楼侧地面通道并过一次斑马线到连廊另一端；连廊保持原样，不求助',
        extraMin: 12,
        waitMin: 2,
        waitRange: [1, 4],
        detourM: 560,
        help: 0,
        extraClicks: 0,
        resolvedBy: 'ground_detour',
      },
      B: {
        key: 'B',
        title: '请同学抬过连廊',
        hint: '请路过的同学帮忙把轮椅抬过连廊台阶；连廊保持原样，等约 4–8 分钟',
        extraMin: 0,
        waitMin: 6,
        waitRange: [4, 8],
        detourM: 0,
        help: 1,
        extraClicks: 0,
        resolvedBy: 'classmate_carry',
        waitCard: {
          kicker: '时间跳切 · 不用真的等',
          title: '等待同学帮忙约 4–8 分钟（本趟按 6 分钟计）',
          sub: '本趟按 6 分钟计 / 求助 +1 · 请同学抬过连廊',
          button: '跳过（空格 / 点击）',
          foot: '约 1.5 秒后自动继续 · 期间计数器暂停',
          showBar: true,
          announce: '等待路过的同学帮忙约 4–8 分钟，本趟按 6 分钟计，行程加 6 分钟，求助加 1 次。可以按空格跳过。',
          missionDetail:
            '正在等待路过的同学帮忙抬轮椅过连廊台阶：等待约 4–8 分钟（本趟按 6 分钟计）、求助 +1。等待卡结束后继续前往教学楼电梯 F5；可点击或按空格 / Esc 跳过，期间计数器暂停。',
        },
      },
    },
    cg: {
      asset: 'cg-f6-side-corridor-stairs.jpg',
      placeholder: false,
      ariaLabel: '侧门连廊只有台阶',
      lines: [
        '“侧门连廊中段只有台阶，没有坡道，轮椅过不去。”',
        '“要么绕楼侧地面通道，要么请路过的同学帮忙抬过。”',
      ],
      dialog: false,
      timing: 'prePanel',
    },
    mission: {
      travel:
        '你从侧门坡道上来，沿橙黄虚线和箭头走到侧门连廊前。连廊只有台阶、没有坡道：处理完就可以前往教学楼电梯 F5。',
      near: '已到侧门连廊前，只有台阶没有坡道：按 E / 空格打开选择面板。',
      panelOutcome:
        '选 A 绕地面通道，连廊保持原样；选 B 请同学抬过连廊，连廊也保持原样。之后前往教学楼电梯 F5。',
      panelAnnounce:
        'F6 侧门连廊只有台阶。A 绕地面通道：行程加 14 分钟，绕路 560 米，等待约 1–4 分钟（本趟按 2 分钟计）。B 请同学抬过连廊：行程加 6 分钟，等待约 4–8 分钟（本趟按 6 分钟计），求助 1 次。',
    },
    settlementStory: {
      A: '侧门连廊只有台阶、没有坡道：退回侧门内广场、绕楼侧地面通道并过一次斑马线，多走 560 米、多花 14 分钟（含等灯约 1–4 分钟，按 2 分钟计）。',
      B: '侧门连廊只有台阶、没有坡道：请路过的同学抬轮椅过连廊，等约 4–8 分钟（按 6 分钟计）、求助 1 次；连廊还是原样。',
    },
    resolvedText: {
      A: {
        markerLabel: 'F6 · 已绕地面通道 · 连廊原样',
        toast: '绕地面通道前往教学楼电梯 · 连廊保持原样',
      },
      B: {
        markerLabel: 'F6 · 同学抬过连廊 · 连廊原样',
        toast: '同学帮忙抬过连廊 · 连廊保持原样',
      },
    },
    resolveEffects: {
      A: [
        {
          kind: 'dashedPolyline',
          points: [
            { x: 1595, y: 795 },
            { x: 1520, y: 850 },
            { x: 1440, y: 860 },
            { x: 1390, y: 800 },
            { x: 1430, y: 700 },
            { x: 1500, y: 650 },
            { x: 1560, y: 610 },
            { x: 1572, y: 594 },
          ],
          color: DEST_TEAL,
          alpha: 0.55,
          width: 3,
          dash: 8,
          gap: 9,
        },
      ],
      B: [{ kind: 'npc', label: '同学', x: 1650, y: 760, color: 0x759ebb }],
    },
    transitions: {
      A: {
        kind: 'fade',
        target: 'F5',
        guideId: 'GUIDE_TO_F5_FROM_F6',
        landing: LANDINGS.F4_LOBBY_LANDING,
        facing: 'right',
        preAnnounce:
          '沿地面通道绕过连廊台阶：绕路 560 米，行程加 14 分钟（含等灯约 1–4 分钟，本趟按 2 分钟计）。',
        toast: '绕地面通道前往教学楼电梯 · 连廊保持原样',
        missionDetail:
          '正在沿地面通道绕过连廊台阶前往教学楼侧门：绕路 +560 米、行程 +14 分钟（含等灯约 1–4 分钟，本趟按 2 分钟计）；连廊保持原样。接下来前往 F5 教学楼电梯。',
        endAnnounce:
          '已沿地面通道绕到教学楼侧门。行程 {time} 分钟，绕路 {detour} 米，等待 {wait} 分钟，求助 {help} 次。',
      },
      B: {
        kind: 'fade',
        target: 'F5',
        guideId: 'GUIDE_TO_F5_FROM_F6',
        landing: LANDINGS.F4_LOBBY_LANDING,
        facing: 'right',
        preAnnounce:
          '请路过的同学帮忙抬轮椅过连廊台阶：等待约 4–8 分钟（本趟按 6 分钟计）。',
        toast: '同学帮忙抬过连廊 · 连廊保持原样',
        missionDetail:
          '正在请路过的同学帮忙抬轮椅过连廊台阶：等待约 4–8 分钟（本趟按 6 分钟计）、求助 +1；连廊保持原样。接下来前往 F5 教学楼电梯。',
        endAnnounce:
          '同学帮忙抬过连廊台阶。行程 {time} 分钟，绕路 {detour} 米，等待 {wait} 分钟，求助 {help} 次。',
      },
    },
  },
};

// ---------------------------------------------------------------------------
// 关卡配置
// ---------------------------------------------------------------------------

export const level2: LevelConfig = {
  id: 'level2',
  documentTitle: '一平方米 · 第二关：从校门到教学楼',
  metaDescription: '《一平方米》第二关可走切片：从校门到教学楼，看见校园里的无障碍摩擦点。',
  baseMinutes: 8,
  world: {
    width: 2560,
    height: 1440,
    spawn: SPAWN,
    // 左侧留出 HUD 安全区：镜头可左移到世界外，让出生点/F1 的角色落在左上 HUD 右侧（与 HUD 0 重叠）；
    // 左侧留边由 scene.backgroundColor 对齐背景纸色后呈自然纸面留白
    cameraPadding: { left: 480 },
    // 基础可走多边形：沿用第一关四个基础段位承载主区域，其余用 extraWalkPolys 追加
    platformPoly: LOBBY,
    stepsPoly: [],
    roadPoly: MAIN_A,
    sidewalkPoly: OUT_FRONT,
    extraWalkPolys: [
      OUT_RIGHT,
      F1_GATE,
      F3_RAMP,
      F3_RAMP_NET,
      SIDE_RAMP_LANDING,
      SIDE_INNER,
      F6_CORRIDOR,
      MAIN_B,
      F4_RAMP,
      MAIN_ENTRY,
      SIDE_ENTRY,
      CLASS_CORRIDOR,
      F1_INNER_AREA,
    ],
    // F2-A 绕行 / F2-B 带过后打开西侧绕行步道与两条连接段；围挡本体阻挡始终保留
    gatedWalkPolys: [
      { gate: 'f2DetourOpen', points: DETOUR_WEST },
      { gate: 'f2DetourOpen', points: DETOUR_CROSS_WEST },
      { gate: 'f2DetourOpen', points: DETOUR_CROSS_BACK },
    ],
    blockers: [
      F1_GATE_BLOCK,
      F2_HOARD_BLOCK,
      ...F2_CONE_BLOCKS,
      F6_STAIRS_BLOCK,
      ...F6_COLUMN_BLOCKS,
      F4_RAMP_RAIL_FAR,
      F4_RAMP_RAIL_NEAR,
      F4_LOBBY_RAIL_BLOCK,
      F4_LOBBY_RAIL_L_BLOCK,
      F4_DOOR_BLOCK,
      SIDE_DOOR_BLOCK,
      F5_ELEV_BLOCK,
      CORE_WALL_BLOCK,
      CLASS_DOOR_BLOCK,
      GATEHOUSE_BLOCK,
      PERIM_FENCE_WEST,
      PERIM_FENCE_EAST,
      F2_TRENCH_BLOCK,
    ],
    // F3 清障前封坡口（F3_BIKES_BLOCK 从 blockers 移入），F3-A/B resolveEffects 的 setRampOpen 放行
    rampBlocker: F3_BIKES_BLOCK,
    // F5 以 finish 过场进入到达页，终点触发框暂未由引擎消费
    triggerRect: { x: 1882, y: 692, w: 96, h: 64 },
    guidePaths: {
      GUIDE_TO_F1,
      GUIDE_TO_F2,
      GUIDE_TO_F3_FROM_F1B,
      GUIDE_TO_F4,
      GUIDE_TO_F5_FROM_F4,
      GUIDE_TO_F5_FROM_F4B,
      GUIDE_TO_F6_FROM_F3,
      GUIDE_TO_F5_FROM_F6,
    },
    initialGuideId: 'GUIDE_TO_F1',
  },
  initialPoint: 'F1',
  pointOrder: ['F1', 'F2', 'F3', 'F4', 'F5', 'F6'],
  routes: {
    primary: { key: 'A', pointIds: ['F1', 'F2', 'F4', 'F5'] },
    // 负责人决定：B 路线按真实空间顺序 校门 → 侧门坡道 F3 → 侧门连廊 F6 → F5
    alternate: { key: 'B', pointIds: ['F1', 'F3', 'F6', 'F5'] },
    destinationLabel: '教室门口',
    pendingHintHtml:
      '处理 F1 后确定路线：A 正门（F2 施工围挡 → F4 主入口坡道 → F5 教学楼电梯）或 B 侧门（F3 侧门坡道 → F6 侧门连廊 → F5 教学楼电梯），终点教室门口',
    pendingAriaLabel: '本段路线：先处理 F1 校门入口闸机与石墩，之后按选择走 A 正门或 B 侧门路线到教室门口',
  },
  points,
  briefing: {
    kicker: '《一平方米》第二关',
    title: '从校门到教学楼',
    leadHtml: '你坐轮椅，独自去教学楼上课。这段路从<b>校门</b>开始，到<b>教学楼教室门口</b>结束。',
    tasksTitle: '你的任务',
    tasks: [
      '跟着橙黄虚线、头顶方向箭头和左上角「任务指引」，走到沿途的摩擦点。',
      '每个摩擦点有 A / B 两个办法：靠近会自动弹出面板，也可以按 E / 空格打开。',
      '一路处理完 4 个摩擦点，最后到达教室门口，本段就完成了。',
    ],
    routeTitle: '这一路会怎么走',
    routeBullets: [
      '<b>F1 校门入口</b>：先决定怎么进校。A 正门路线：F2 施工围挡 → F4 主入口坡道 → F5 教学楼电梯；<br/>B 侧门路线：F3 侧门坡道 → F6 侧门连廊 → F5 教学楼电梯。',
      '处理完 <b>F5 教学楼电梯</b>后，你就到达教室门口，会看到「到达目的地」并查看本趟结算。',
    ],
    noteHtml:
      '<b>没有失败、没有倒计时。</b>每个选择只会改变四件事：行程时间、绕路里程、等待时间、求助次数。等待与绕行按现场情况给出区间，本趟结算按基线值计。',
    missionDetail:
      '先看清楚这趟任务：你坐轮椅从校门出发，要去教学楼教室门口。点击「开始出发 · 去教学楼」或按 Enter / 空格，开始这一段路。',
    startButton: '开始出发 · 去教学楼',
    continueButton: '继续这一段',
    announce: '任务说明：你坐轮椅从校门出发，要去教学楼教室门口。看完后按 Enter 或空格开始出发。',
    startAnnounce: '出发。跟着橙黄虚线、箭头和左上角任务指引，先走到校门入口。',
    continueAnnounce: '继续这一段。跟着橙黄虚线、箭头和左上角任务指引前进。',
  },
  arrival: {
    kicker: '抵达目的地',
    title: '教学楼教室门口',
    text: '电梯把你送到教室所在楼层。从校门到教室门口，这一趟走完了。',
    hint: '接下来看看这一趟多花了多少时间、卡在了哪里。',
    nextButton: '查看本趟结算',
    routeLinePrefix: '本次路线：',
    statsTemplate: '行程 {time} 分钟 · 绕路 {detour} 米 · 等待 {wait} 分钟 · 求助 {help} 次',
    announceTemplate: '已到达目的地：{title}。本次路线：{labels}。按 Enter 或空格查看本趟结算。',
  },
  settlement: {
    kicker: '任务完成 · 这一趟走完了',
    titleTemplate: '这一趟，你用了 {time} 分钟',
    leadTemplate:
      '如果一路无障碍，这段路只要 {base} 分钟；这一趟，你多花了 <strong>{extra} 分钟</strong>。',
    stats: [
      { label: '行程时间', valueTemplate: '{time} 分钟' },
      { label: '绕路里程', valueTemplate: '{detour} 米' },
      { label: '等待时间', valueTemplate: '{wait} 分钟' },
      { label: '求助次数', valueTemplate: '{help} 次' },
    ],
    storySubhead: '这一路，卡在哪',
    quoteTemplate:
      '不是轮椅走得慢，是校门、围挡、坡道门和停运的电梯，把同一段路拉长了 {extra} 分钟。<br/>对轮椅使用者来说，这不是偶然，而是每天上学都要面对的一段路。',
    note: '教学楼之后的路，这里还没做到。',
    footer: '这一段走完了 · 谢谢你走这一段',
    announceTemplate:
      '任务完成，已到达 {title}。这一趟用了 {time} 分钟，比无障碍直达多花 {extra} 分钟，绕路 {detour} 米，等待 {wait} 分钟，求助 {help} 次，共经过 {count} 个摩擦点。',
  },
  copy: {
    finalDestination: '最终目的地：教学楼教室门口',
    loadingDetail: '正在加载场景…',
    briefingDetail:
      '先看清楚这趟任务：你坐轮椅从校门出发，要去教学楼教室门口。点击「开始出发 · 去教学楼」或按 Enter / 空格，开始这一段路。',
    arrivalDetail:
      '已到达最终目的地：教学楼教室门口。这一段走完了；点击「查看本趟结算」或按 Enter / 空格，看看这一趟多花了多少时间、卡在了哪里。',
    settlementDetail:
      '任务完成：你已到达教学楼教室门口。这一页记录了这一趟多花的时间，以及一路上让你停下来、绕路或求助的地方。',
    finishingDetail: '电梯已处理好，正在前往教室门口……马上到达最终目的地「教学楼教室门口」。',
    goalBriefing: '准备出发 · 去教学楼',
    goalArrival: '已到达教学楼教室门口',
    goalSettlement: '任务完成 · 已到达教学楼教室门口',
    goalFinishing: '前往教室门口',
    transitionDefaultDetail: '正在转场…',
    advanceAnnounceTemplate:
      '{toast}。当前行程 {time} 分钟，绕路 {detour} 米，等待 {wait} 分钟，求助 {help} 次。',
  },
  scene: {
    backgroundAsset: 'level2-bg-2x1.jpg',
    backgroundPlaceholder: false,
    fallbackBackground: FALLBACK_GROUND,
    occluders: [],
    props: [
      {
        // F3 清障净版局部补丁 v2（400×348，直通 alpha，四边 28px 羽化已烘焙）：清障前隐藏（背景保留车堆），
        // 清障后覆盖车堆露出净版坡道。center 锚点 (200,174) ↔ 世界 (1760,954)，左上角 (0,0) ↔ (1560,780)；
        // depth 0.5 位于背景之上、角色/引导线/标记与 UI 之下；懒加载半径 360；失败时隐藏本道具回退堵车底图。
        id: 'prop-f3-ramp-clear',
        x: 1760,
        y: 954,
        depth: 0.5,
        visible: false,
        lazyImage: {
          key: 'prop-f3-ramp-clear',
          file: 'prop-f3-ramp-clear.png',
          srcW: 400,
          srcH: 348,
          anchorX: 200,
          anchorY: 174,
          scale: 1,
          radius: 360,
          overlayShapes: [],
        },
      },
    ],
    // 背景门扇净高约 116–130px（0.08–0.09H），角色按门高收小到有效高约 78.7px（比值约 0.61–0.68）；
    // 脚底碰撞盒仍为 24×16，不随视觉缩放变化。
    characterScale: 0.08,
    // 背景图边缘纸色（实测 #FEF4E8）：镜头为左侧 HUD 留出安全区时，画布留边与背景纸色一致，避免突兀空白
    backgroundColor: '#FEF4E8',
    // CG 顶部 8% / 底部 10% 为 UI 安全区：顶部承载跳过条，底部以紧凑独白带承载两行独白，不拉伸；
    // 底部裁切已压到独白可容纳的最小值（10%），人物上身/主障碍保留，轮椅下轮与底区前景仍会部分被裁
    cgSafeArea: { top: 0.08, bottom: 0.1 },
  },
  initialVisualState: {
    gateState: 'narrow',
    roadworkState: 'blocked',
    rampDoorState: 'locked',
    elevatorState: 'out_of_service',
    corridorState: 'stairs_only',
    bikesState: 'blocked',
    bikesMovedBy: null,
  },
  degradationLabels: {
    background: '背景',
    character: '角色',
    props: { 'prop-f3-ramp-clear': 'F3 坡道净版补丁' },
  },
  debugCompat: {
    initialChoiceKey: 'f1Choice',
    initialResolvedKey: 'f1Resolved',
    initialAutoOpenedKey: 'f1AutoOpened',
    routeSwitchedKey: 'f4SwitchedToSide',
    skippedKey: 'f3Skipped',
  },
};

export default level2;
