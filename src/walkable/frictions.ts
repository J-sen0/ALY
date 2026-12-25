// 摩擦点通用查询：权重公式与并列排序保持原口径，具体点位/代价全部来自关卡配置。
import type {
  ChoiceKey,
  FrictionId,
  FrictionOptionConfig,
  LevelConfig,
  OptionCost,
} from './levels/types';

export type { FrictionOptionConfig as FrictionOption, OptionCost };

/** 结算权重（与设计单一致，保留两位小数避免浮点误差） */
export function weightOf(cost: Pick<OptionCost, 'extraMin' | 'waitMin' | 'detourM' | 'help'>): number {
  return Math.round((cost.extraMin + cost.waitMin + 0.02 * cost.detourM + 2 * cost.help) * 100) / 100;
}

export interface ChosenOptionInfo extends OptionCost {
  pointId: FrictionId;
  choice: ChoiceKey;
  title: string;
  resolvedBy: string;
  weight: number;
}

export function getChosenOptionInfo(
  level: LevelConfig,
  pointId: FrictionId,
  choice: ChoiceKey,
): ChosenOptionInfo {
  const opt = level.points[pointId].options[choice];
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
    weight: weightOf(opt),
  };
}

/** 结算排序：权重降序；并列依次比较等待分钟、求助次数、绕路米数，再按关卡点位顺序 */
export function sortByWeight(
  level: LevelConfig,
  list: readonly ChosenOptionInfo[],
): ChosenOptionInfo[] {
  const order = level.pointOrder;
  return [...list].sort((a, b) => {
    if (Math.abs(b.weight - a.weight) > 1e-6) return b.weight - a.weight;
    if (b.waitMin !== a.waitMin) return b.waitMin - a.waitMin;
    if (b.help !== a.help) return b.help - a.help;
    if (b.detourM !== a.detourM) return b.detourM - a.detourM;
    return order.indexOf(a.pointId) - order.indexOf(b.pointId);
  });
}
