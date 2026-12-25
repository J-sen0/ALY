// 「可操控等距切片」计数器纯逻辑：基准分钟由关卡配置提供，代价来自当前选项。
import type { OptionCost } from './levels/types';

export interface Counters {
  /** 行程时间（含关卡基准分钟） */
  timeMin: number;
  /** 绕路里程（米） */
  detourM: number;
  /** 等待时间（分钟） */
  waitMin: number;
  /** 求助次数 */
  helpCount: number;
}

export function createInitialCounters(baseMinutes: number): Counters {
  return { timeMin: baseMinutes, detourM: 0, waitMin: 0, helpCount: 0 };
}

/** 将一次选项代价计入计数器（额外步行 + 等待都计入行程时间） */
export function applyOptionCost(
  counters: Counters,
  cost: Pick<OptionCost, 'extraMin' | 'waitMin' | 'detourM' | 'help'>,
): Counters {
  return {
    timeMin: counters.timeMin + cost.extraMin + cost.waitMin,
    detourM: counters.detourM + cost.detourM,
    waitMin: counters.waitMin + cost.waitMin,
    helpCount: counters.helpCount + cost.help,
  };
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
