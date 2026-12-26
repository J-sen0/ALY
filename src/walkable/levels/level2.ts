// 第二关「校门 → 教学楼」首期配置：只做 A 路线四个摩擦点（F1 → F2 → F4 → F5）。
// 坐标、可行走多边形、阻挡多边形与引导线采用美术 r1 重测几何（art/level2-assets @ 9002daa，
// docs/art/level2-geometry.json 与 level2-geometry-r1.snippet.ts），已用真实 24×16 脚底盒复核。
// 背景与 F1/F2/F4/F5 CG 已接入真实资产（F2 沿用原图不改动）；B 侧门路线（F6/F3）与 F4-B 换路属后续 Phase，
// 本期 F1-B 在面板中禁用并标明二期开放。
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
const F3_RAMP = poly([[1475, 1175], [1645, 1088], [1688, 1135], [1515, 1228]]);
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

// F2 绕行门控段：仅在 f2DetourOpen 打开后可走
const DETOUR_WEST = poly([[754, 588], [1072, 432], [1094, 462], [776, 618]]);
const DETOUR_CROSS_WEST = poly([[766, 568], [814, 564], [748, 790], [712, 776]]);
const DETOUR_CROSS_BACK = poly([[1015, 472], [1072, 444], [1085, 698], [1035, 670]]);

const F1_GATE_BLOCK = poly([[428, 862], [706, 1004], [690, 1048], [412, 906]]);
const F2_HOARD_BLOCK = poly([[812, 624], [1188, 812], [1172, 854], [796, 666]]);
const F3_BIKES_BLOCK = poly([[1615, 858], [1888, 992], [1825, 1072], [1598, 938]]);
const F6_STAIRS_BLOCK = poly([[1638, 644], [1782, 716], [1722, 752], [1605, 682]]);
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
const F2_TRENCH_BLOCK = poly([[1182, 842], [1382, 944], [1340, 976], [1168, 872]]);

// 出生点：校外人行道起点，距 F1 锚点约 172.7px（GUIDE_TO_F1 全程可站），开局不进入 80px 提示范围。
const SPAWN: Point = { x: 210, y: 834 };

const F1_ANCHOR: Point = { x: 366, y: 908 };
const F2_ANCHOR: Point = { x: 855, y: 745 };
const F4_ANCHOR: Point = { x: 1238, y: 602 };
const F5_ANCHOR: Point = { x: 1380, y: 504 };

const F1_FRONT = normalize({ x: 0.9473, y: 0.3203 });
const F2_FRONT = normalize({ x: 0.9959, y: -0.0905 });
const F4_FRONT = normalize({ x: -0.9271, y: -0.3747 });
const F5_FRONT = normalize({ x: -0.9923, y: 0.124 });

// 本期实际被转场引用的落点（r1 实测）：F1-A 落到 F1_INNER，F4-A 落到 F4_LOBBY_LANDING。
const LANDINGS = {
  F1_INNER: { x: 685, y: 805 },
  F4_LOBBY_LANDING: { x: 1314, y: 498 },
} as const;

// Phase 2 预留（本期未接线，勿当作已生效）：
// - F2 绕行落点 (935,525)：位于 f2DetourOpen 门控段内，仅在门控开启后可站；本期 F2 为 advance 原地沿
//   GUIDE_TO_F4 继续走，不落点。二期若把 F2 改成 fade 转场，先开 f2DetourOpen 再落到该点。
// - 终点落点 (1930,724) 与 world.triggerRect (1882,692,96,64)：本期 F5 以 finish 过场直接进入到达页，
//   不使用触发框；二期若改为走到教室门口触发，再接入该落点与触发框。

// 引导路径（美术按真实 canStand 图 BFS 生成并以 0.5px 步长复核）
const GUIDE_TO_F1: readonly Point[] = [
  { x: 210, y: 834 },
  { x: 366, y: 908 },
];

const GUIDE_TO_F2: readonly Point[] = [
  { x: 685, y: 805 },
  { x: 855, y: 745 },
];

const GUIDE_TO_F4: readonly Point[] = [
  { x: 855, y: 745 },
  { x: 756, y: 753 },
  { x: 750, y: 753 },
  { x: 747, y: 744 },
  { x: 789, y: 594 },
  { x: 1008, y: 489 },
  { x: 1032, y: 489 },
  { x: 1068, y: 621 },
  { x: 1086, y: 627 },
  { x: 1218, y: 624 },
  { x: 1238, y: 602 },
];

const GUIDE_TO_F5_FROM_F4: readonly Point[] = [
  { x: 1314, y: 498 },
  { x: 1380, y: 504 },
];

const GUIDE_TO_F5_FROM_F4B: readonly Point[] = [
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
    { points: F3_BIKES_BLOCK, fill: '#9AA1AA', stroke: '#182C47', width: 2 },
    { points: F6_STAIRS_BLOCK, fill: '#B8B2A6', stroke: '#182C47', width: 2 },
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
    { text: 'F3 / F6 二期区域（未开放）', x: 1180, y: 1140, size: 20, weight: '600', color: '#6B5B45' },
  ],
};

// ---------------------------------------------------------------------------
// 四个摩擦点（只做 A 路线；F1-B 侧门路线与 F4-B 换路在面板中禁用并标二期）
// ---------------------------------------------------------------------------

const points: Record<'F1' | 'F2' | 'F4' | 'F5', FrictionPointConfig> = {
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
        unavailable: 'F6 侧门连廊 → F3 侧门坡道 将在二期开放，本期请选 A 走正门路线',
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
        '选 A 走正门路线：绕正门侧无障碍坡道（+450m、约 12 分钟，含过街/门禁等待 1–3 分钟，按 2 分钟计），再走 F2 主校道围挡 → F4 主入口坡道 → F5 教学楼电梯；B 侧门路线：请保安开侧门（等待约 7–15 分钟，按 10 分钟计；求助 1 次；门槛慢行 1 分钟；后续 F6 侧门连廊 → F3 侧门坡道 → F5 教学楼电梯）将在二期开放。',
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
        // 侧门路线属二期，选项已禁用；保留目标配置以便二期接入 F6
        kind: 'fade',
        target: 'F6',
        route: 'B',
        toast: '保安打开了侧门（有门槛，需慢行） · 下一步：前往侧门连廊',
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
        unavailable: '换去侧门电梯厅入口的换路将在二期开放，本期请选 A 留在主入口',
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
        '选 A 留在主入口等楼管开侧面临时通道（等待约 10–25 分钟，按 15 分钟计；求助 1 次；临时坡道慢行 2 分钟）；B 换去侧门电梯厅入口（+660m、约 18 分钟，含内部道路/门禁等待 2–4 分钟，按 3 分钟计；直接到 F5，不经过也不补算 F6、F3）将在二期开放。',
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
      F3_BIKES_BLOCK,
      F6_STAIRS_BLOCK,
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
    rampBlocker: [],
    // Phase 2 预留：本期 F5 以 finish 过场进入到达页，不消费该触发框（见文件头「Phase 2 预留」）
    triggerRect: { x: 1882, y: 692, w: 96, h: 64 },
    guidePaths: {
      GUIDE_TO_F1,
      GUIDE_TO_F2,
      GUIDE_TO_F4,
      GUIDE_TO_F5_FROM_F4,
      GUIDE_TO_F5_FROM_F4B,
    },
    initialGuideId: 'GUIDE_TO_F1',
  },
  initialPoint: 'F1',
  pointOrder: ['F1', 'F2', 'F4', 'F5'],
  routes: {
    primary: { key: 'A', pointIds: ['F1', 'F2', 'F4', 'F5'] },
    // Phase 2 侧门路线（F6/F3 尚未接入）；本期 F1-B 已禁用，不会进入 alternate
    alternate: { key: 'B', pointIds: ['F1', 'F6', 'F3', 'F5'] },
    destinationLabel: '教室门口',
    pendingHintHtml:
      '处理 F1 后确定路线：A 正门（F2 施工围挡 → F4 主入口坡道 → F5 教学楼电梯）；B 侧门路线（F6 侧门连廊 → F3 侧门坡道 → F5 教学楼电梯）将在二期开放',
    pendingAriaLabel: '本段路线：先处理 F1 校门入口闸机与石墩，之后走 A 正门路线到教室门口',
  },
  points,
  briefing: {
    kicker: '《一平方米》第二关',
    title: '从校门到教学楼',
    leadHtml: '你坐轮椅，独自去教学楼上课。这段路从<b>校门</b>开始，到<b>教学楼教室门口</b>结束。',
    tasksTitle: '你的任务',
    tasks: [
      '跟着橙黄虚线、头顶方向箭头和左上角「任务指引」，走到沿途的摩擦点。',
      '每个摩擦点有 A / B 两个办法：靠近会自动弹出面板，也可以按 E / 空格打开（F1-B、F4-B 本期暂未开放）。',
      '一路处理完 4 个摩擦点，最后到达教室门口，本段就完成了。',
    ],
    routeTitle: '这一路会怎么走',
    routeBullets: [
      '<b>F1 校门入口</b>：先决定怎么进校。A 正门路线：F2 施工围挡 → F4 主入口坡道 → F5 教学楼电梯；<br/>B 侧门路线：F6 侧门连廊 → F3 侧门坡道 → F5 教学楼电梯（本期先开放 A 正门路线，B 侧门路线将在二期开放）。',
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
    endButton: '完成 · 返回标题',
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
    props: [],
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
    props: {},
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
