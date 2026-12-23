// 第一关 F1–F6 摩擦点数据（F2–F6 规格见 walkable-level1-full-design-v1.md）。
// CG 一律读取 cgAsset 字段，不按 F${id} 自动拼路径；F5/F6 的专用 CG 仍为 placeholder 占位。
import type { ChoiceKey, FrictionId, Point } from './world';
import {
  F1_ANCHOR,
  F1_FRONT,
  F2_ANCHOR,
  F2_FRONT,
  F3_ANCHOR,
  F3_FRONT,
  F4_ANCHOR,
  F4_FRONT,
  F5_ANCHOR,
  F5_FRONT,
  F6_ANCHOR,
  F6_FRONT,
} from './world';

export interface OptionCost {
  /** 步行 / 绕行额外分钟（不含等待） */
  extraMin: number;
  waitMin: number;
  detourM: number;
  help: number;
  extraClicks: number;
}

export interface FrictionOption extends OptionCost {
  key: ChoiceKey;
  title: string;
  hint: string;
  resolvedBy: string;
  /** 结算权重 = 步行额外分钟 + 等待分钟 + 0.02 × 绕路米数 + 2 × 求助次数 */
  weight: number;
  /** 是否是不求助出口 */
  noHelp: boolean;
}

export interface FrictionDef {
  id: Exclude<FrictionId, 'F1'>;
  name: string;
  sub: string;
  lead: string;
  /** 80px 提示与 56px 自动打开文案里的动作 */
  promptVerb: string;
  /** 目标点简短名（HUD 目标文字） */
  goalLabel: string;
  cgAsset: string;
  cgPlaceholder: boolean;
  cgAriaLabel: string;
  cgLines: readonly [string, string];
  options: Record<ChoiceKey, FrictionOption>;
  sourceIds: readonly string[];
}

/** 结算权重（与设计单一致，保留两位小数避免浮点误差） */
export function weightOf(cost: Pick<OptionCost, 'extraMin' | 'waitMin' | 'detourM' | 'help'>): number {
  return Math.round((cost.extraMin + cost.waitMin + 0.02 * cost.detourM + 2 * cost.help) * 100) / 100;
}

function option(
  key: ChoiceKey,
  title: string,
  hint: string,
  cost: OptionCost,
  resolvedBy: string,
): FrictionOption {
  return { key, title, hint, ...cost, resolvedBy, weight: weightOf(cost), noHelp: cost.help === 0 };
}

const ZERO: OptionCost = { extraMin: 0, waitMin: 0, detourM: 0, help: 0, extraClicks: 0 };

export const FRICTION_DEFS: Record<Exclude<FrictionId, 'F1'>, FrictionDef> = {
  F2: {
    id: 'F2',
    name: '小区正门缘石坡道',
    sub: '路缘高差 · 没有坡口',
    lead: '路缘没有坡口。你可以：',
    promptVerb: '查看路缘',
    goalLabel: '小区正门',
    cgAsset: 'cg-f4-curb-closeup.jpg',
    cgPlaceholder: false,
    cgAriaLabel: '小区正门路缘近景',
    cgLines: [
      '“小区正门就在前面，路缘这一级没有坡口。”',
      '“要么绕到下一个路口，要么请路过的人搭把手。”',
    ],
    options: {
      A: option(
        'A',
        '绕到下一个路口',
        '沿人行道多走一段，从下一个坡口下路缘',
        { ...ZERO, extraMin: 6, detourM: 350 },
        'detour',
      ),
      B: option(
        'B',
        '请路人抬轮下路缘',
        '路人搭把手把轮椅抬下路缘，路缘本身不改',
        { ...ZERO, waitMin: 3, help: 1 },
        'helper',
      ),
    },
    sourceIds: ['[法1] 第12条', '[标1] 3.1.2、3.1.3', '[法2] 缘石坡道坡口与车行道之间有高差'],
  },
  F3: {
    id: 'F3',
    name: 'B 口共享单车堵坡道',
    sub: '单车挡住坡道与盲道',
    lead: '坡口被单车堵住了。你可以：',
    promptVerb: '查看坡道',
    goalLabel: 'B 口坡道',
    cgAsset: 'cg-f5-bikes-closeup.jpg',
    cgPlaceholder: false,
    cgAriaLabel: 'B 口共享单车堵坡道近景',
    cgLines: [
      '“B 口的坡道和盲道，被几辆共享单车堵住了。”',
      '“自己挪开，或者请保安、店员来搭把手。”',
    ],
    options: {
      A: option(
        'A',
        '自己挪开占道单车',
        '把堵在坡口的单车一辆辆挪到路侧',
        { ...ZERO, extraMin: 4, extraClicks: 1 },
        'self',
      ),
      B: option(
        'B',
        '请保安 / 店员挪车',
        '请附近保安或店员帮忙清出坡道',
        { ...ZERO, waitMin: 3, help: 1 },
        'staff',
      ),
    },
    sourceIds: ['[法1] 第26、28条', '[报2] 鼓楼大街 B 口、雍和宫站', '[报4] 金科路站仅约 50cm', '[报7] 共享单车挤占坡道'],
  },
  F4: {
    id: 'F4',
    name: 'A 口直梯停运',
    sub: '直梯停运 · 台阶通道在旁',
    lead: 'A 口直梯贴着停运带。你可以：',
    promptVerb: '查看直梯',
    goalLabel: 'A 口直梯',
    cgAsset: 'cg-f6-subway-stairs.jpg',
    cgPlaceholder: false,
    cgAriaLabel: 'A 口直梯停运近景',
    cgLines: [
      '“A 口直梯贴着停运带，琥珀灯还亮着。”',
      '“等工作人员，还是换去 B 口？”',
    ],
    options: {
      A: option(
        'A',
        '按呼叫按钮等工作人员',
        '工作人员来打开侧门通道，直梯仍停运',
        { ...ZERO, waitMin: 15, help: 1 },
        'wait_staff',
      ),
      B: option(
        'B',
        '换去 B 口（站前换路）',
        '直接换到 B 口进站，不经过 F3，也不补算',
        { ...ZERO, extraMin: 7, detourM: 350 },
        'switch_b',
      ),
    },
    sourceIds: ['[法1] 第25、42条', '[报2] 西直门 D 口无电梯、C 口隔西二环', '[报5] 水城路唯一电梯停运 1 个月', '[报6] 龙翔桥垂梯停运接驳'],
  },
  F5: {
    id: 'F5',
    name: '站厅→站台升降平台停运',
    sub: '升降平台停用 · 站台另一端可绕行',
    lead: '升降平台停着。你可以：',
    promptVerb: '查看升降平台',
    goalLabel: '站厅升降平台',
    cgAsset: 'cg-f6-subway-stairs.jpg',
    cgPlaceholder: true,
    cgAriaLabel: '站厅升降平台停运（占位画面）',
    cgLines: [
      '“站厅到站台的升降平台停着。”',
      '“等工作人员启动备用平台，或走到站台另一端。”',
    ],
    options: {
      A: option(
        'A',
        '等工作人员启动备用升降平台',
        '工作人员来开启备用平台，送你下到站台',
        { ...ZERO, waitMin: 20, help: 1 },
        'wait_staff',
      ),
      B: option(
        'B',
        '走到站台另一端',
        '沿站台端部绕到另一头，从可用直梯下站台',
        { ...ZERO, extraMin: 10, detourM: 400 },
        'other_end',
      ),
    },
    sourceIds: ['[法1] 第25、42条', '[报3] 建国门站升降平台故障、北京西站故障一个多月', '[报4] 非自助电梯等 5–30 分钟、中山公园绕行 200m、世纪大道升降平台故障'],
  },
  F6: {
    id: 'F6',
    name: '侧门天桥 / 地下通道无坡道',
    sub: '只有台阶 · 没有坡道',
    lead: '天桥只有台阶。你可以：',
    promptVerb: '查看天桥',
    goalLabel: '侧门天桥',
    cgAsset: 'cg-f4-curb-closeup.jpg',
    cgPlaceholder: true,
    cgAriaLabel: '侧门天桥无坡道（占位画面）',
    cgLines: [
      '“侧门外的天桥只有台阶，没有坡道。”',
      '“绕地面斑马线，或者请路人抬一把。”',
    ],
    options: {
      A: option(
        'A',
        '绕地面斑马线',
        '沿地面斑马线绕到 B 口，天桥保持原样',
        { ...ZERO, extraMin: 8, detourM: 500 },
        'zebra',
      ),
      B: option(
        'B',
        '请路人抬过天桥',
        '请路人帮忙把轮椅抬过天桥台阶',
        { ...ZERO, waitMin: 5, help: 1 },
        'help',
      ),
    },
    sourceIds: ['[法1] 第23条', '[报2] 蓟门桥 A 口出站后 27 级台阶、桥洞下 7/20 级台阶', '[报3] 天安门东 D 口无升降平台、需绕行'],
  },
};

export const POINT_GEO: Record<FrictionId, { anchor: Point; front: Point }> = {
  F1: { anchor: F1_ANCHOR, front: F1_FRONT },
  F2: { anchor: F2_ANCHOR, front: F2_FRONT },
  F3: { anchor: F3_ANCHOR, front: F3_FRONT },
  F4: { anchor: F4_ANCHOR, front: F4_FRONT },
  F5: { anchor: F5_ANCHOR, front: F5_FRONT },
  F6: { anchor: F6_ANCHOR, front: F6_FRONT },
};

export const POINT_NAMES: Record<FrictionId, string> = {
  F1: '单元门台阶',
  F2: FRICTION_DEFS.F2.name,
  F3: FRICTION_DEFS.F3.name,
  F4: FRICTION_DEFS.F4.name,
  F5: FRICTION_DEFS.F5.name,
  F6: FRICTION_DEFS.F6.name,
};

export const POINT_ORDER: readonly FrictionId[] = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6'];

/** F1 沿用现有切片的选项与文案；这里只补充权重/结算口径（A 权重 14 / B 权重 22） */
export const F1_SETTLEMENT_INFO: Record<ChoiceKey, OptionCost & { resolvedBy: string; title: string }> = {
  A: {
    title: '等物业送临时坡道',
    extraMin: 0,
    waitMin: 12,
    detourM: 0,
    help: 1,
    extraClicks: 0,
    resolvedBy: 'wait_property',
  },
  B: {
    title: '绕楼后无障碍入口',
    extraMin: 10,
    waitMin: 0,
    detourM: 600,
    help: 0,
    extraClicks: 0,
    resolvedBy: 'detour_building',
  },
};

export interface ChosenOptionInfo extends OptionCost {
  pointId: FrictionId;
  choice: ChoiceKey;
  title: string;
  resolvedBy: string;
  weight: number;
}

export function getChosenOptionInfo(pointId: FrictionId, choice: ChoiceKey): ChosenOptionInfo {
  if (pointId === 'F1') {
    const info = F1_SETTLEMENT_INFO[choice];
    return { pointId, choice, ...info, weight: weightOf(info) };
  }
  const opt = FRICTION_DEFS[pointId].options[choice];
  return {
    pointId,
    choice,
    title: opt.title,
    extraMin: opt.extraMin,
    waitMin: opt.waitMin,
    detourM: opt.detourM,
    help: opt.help,
    extraClicks: opt.extraClicks,
    resolvedBy: opt.resolvedBy,
    weight: opt.weight,
  };
}

/** 结算排序：权重降序；并列依次比较等待分钟、求助次数、绕路米数 */
export function sortByWeight(list: readonly ChosenOptionInfo[]): ChosenOptionInfo[] {
  return [...list].sort((a, b) => {
    if (Math.abs(b.weight - a.weight) > 1e-6) return b.weight - a.weight;
    if (b.waitMin !== a.waitMin) return b.waitMin - a.waitMin;
    if (b.help !== a.help) return b.help - a.help;
    if (b.detourM !== a.detourM) return b.detourM - a.detourM;
    return POINT_ORDER.indexOf(a.pointId) - POINT_ORDER.indexOf(b.pointId);
  });
}
