// 「可操控等距切片」计数器与 F1 选项代价（纯逻辑，便于核对闭合）

export const BASE_MINUTES = 9;

export type F1Choice = 'A' | 'B';

export interface Counters {
  /** 行程时间（含基础 9 分钟） */
  timeMin: number;
  /** 绕路里程（米） */
  detourM: number;
  /** 等待时间（分钟） */
  waitMin: number;
  /** 求助次数 */
  helpCount: number;
}

export interface F1Cost {
  key: F1Choice;
  title: string;
  hint: string;
  /** 计入行程的附加分钟 */
  extraMin: number;
  waitMin: number;
  detourM: number;
  help: number;
  /** 选择前显示给玩家的代价标签 */
  costLabels: readonly string[];
}

export const F1_COSTS: Record<F1Choice, F1Cost> = {
  A: {
    key: 'A',
    title: '等物业送临时坡道',
    hint: '物业送来临时坡道，从台阶下去',
    extraMin: 12,
    waitMin: 12,
    detourM: 0,
    help: 1,
    costLabels: ['等待 12 分钟', '求助 +1'],
  },
  B: {
    key: 'B',
    title: '绕楼后无障碍入口',
    hint: '走楼侧通道，接回小区路，不求助',
    extraMin: 10,
    waitMin: 0,
    detourM: 600,
    help: 0,
    costLabels: ['+600m', '+10 分钟'],
  },
};

export function createInitialCounters(): Counters {
  return { timeMin: BASE_MINUTES, detourM: 0, waitMin: 0, helpCount: 0 };
}

export function applyF1Choice(counters: Counters, choice: F1Choice): Counters {
  const cost = F1_COSTS[choice];
  return {
    timeMin: counters.timeMin + cost.extraMin,
    detourM: counters.detourM + cost.detourM,
    waitMin: counters.waitMin + cost.waitMin,
    helpCount: counters.helpCount + cost.help,
  };
}

/** 行程时间的拆分说明（结算用） */
export function timeBreakdown(choice: F1Choice): string {
  const cost = F1_COSTS[choice];
  if (cost.waitMin > 0) return `基础 ${BASE_MINUTES} 分钟 + 等待 ${cost.waitMin} 分钟`;
  return `基础 ${BASE_MINUTES} 分钟 + 绕路 ${cost.extraMin} 分钟`;
}

export function formatHud(counters: Counters): {
  time: string;
  detour: string;
  wait: string;
  help: string;
} {
  return {
    time: `${counters.timeMin}′`,
    detour: `${counters.detourM}m`,
    wait: `${counters.waitMin}′`,
    help: `${counters.helpCount} 次`,
  };
}

export function hudAriaLabel(counters: Counters): string {
  return `行程 ${counters.timeMin} 分钟，绕路 ${counters.detourM} 米，等待 ${counters.waitMin} 分钟，求助 ${counters.helpCount} 次`;
}
