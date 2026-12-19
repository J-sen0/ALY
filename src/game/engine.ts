// 《一平方米》第一关纯逻辑引擎
// 设计要点：状态只记录「按顺序做出的选择」，四个计数器与主要摩擦点全部由历史派生，
// 保证计数器闭合、重复经过已处理点不重复计费、读档恢复结果一致。

import {
  BASE_MINUTES,
  POINT_ORDER,
  POINTS,
  SKIPPED_BY_SWITCH_B,
  getChoice,
  getPoint,
  getSource,
  type Choice,
  type FrictionId,
  type FrictionPoint,
  type SourceEntry,
} from './level1';

export type RouteId = 'A' | 'B';

export interface HistoryEntry {
  pointId: FrictionId;
  choiceKey: string;
}

export interface GameState {
  started: boolean;
  history: HistoryEntry[];
  advicePointId: FrictionId | null;
  muted: boolean;
}

export function createInitialState(muted = false): GameState {
  return { started: false, history: [], advicePointId: null, muted };
}

export interface Progress {
  /** 合法的、按顺序去重后的已处理记录 */
  entries: HistoryEntry[];
  route: RouteId;
  nextPointId: FrictionId | null;
  finished: boolean;
  skipped: FrictionId[];
  handled: Set<FrictionId>;
}

/**
 * 根据历史推导当前进度：
 * - 顺序严格按 A 路线 F1→F6；
 * - F4 选择 switchB 即换 B 路线，直接进站厅/站台并跳过 F5、F6；
 * - 重复的已处理点会被忽略（回头重走不重复计费）。
 */
export function deriveProgress(history: readonly HistoryEntry[]): Progress {
  const entries: HistoryEntry[] = [];
  const handled = new Set<FrictionId>();
  let route: RouteId = 'A';

  for (const entry of history) {
    if (handled.has(entry.pointId)) break;
    const expected = POINT_ORDER[entries.length];
    if (!expected || entry.pointId !== expected) break;
    const choice = getChoice(expected, entry.choiceKey);
    if (!choice) break;

    entries.push({ pointId: expected, choiceKey: entry.choiceKey });
    handled.add(expected);

    if (expected === 'F4' && choice.switchToB) {
      return {
        entries,
        route: 'B',
        nextPointId: null,
        finished: true,
        skipped: [...SKIPPED_BY_SWITCH_B],
        handled,
      };
    }
  }

  const nextPointId = POINT_ORDER[entries.length] ?? null;
  return {
    entries,
    route,
    nextPointId,
    finished: entries.length > 0 && nextPointId === null,
    skipped: [],
    handled,
  };
}

export type ResolveReason = 'ok' | 'already-resolved' | 'not-current' | 'invalid-choice';

export interface ResolveResult {
  state: GameState;
  applied: boolean;
  reason: ResolveReason;
}

/**
 * 在指定摩擦点做出选择。
 * 对已处理的点再次调用会返回 already-resolved 且不改变状态（不重复计费）。
 */
export function resolveChoice(
  state: GameState,
  pointId: FrictionId,
  choiceKey: string,
): ResolveResult {
  const progress = deriveProgress(state.history);

  if (progress.handled.has(pointId)) {
    return { state, applied: false, reason: 'already-resolved' };
  }
  if (progress.nextPointId !== pointId) {
    return { state, applied: false, reason: 'not-current' };
  }
  const choice = getChoice(pointId, choiceKey);
  if (!choice) {
    return { state, applied: false, reason: 'invalid-choice' };
  }

  return {
    state: {
      ...state,
      history: [...state.history, { pointId, choiceKey }],
    },
    applied: true,
    reason: 'ok',
  };
}

export interface SummaryItem {
  point: FrictionPoint;
  choice: Choice;
  order: number;
  isMain: boolean;
}

export interface Summary {
  baseMin: number;
  tripMin: number;
  addedMin: number;
  addedPct: number;
  detourM: number;
  waitMin: number;
  helpCount: number;
  waitCardCount: number;
  route: RouteId;
  items: SummaryItem[];
  skipped: FrictionId[];
  mainPointId: FrictionId | null;
}

export function summarize(state: GameState): Summary {
  const progress = deriveProgress(state.history);
  const raw: Array<{ point: FrictionPoint; choice: Choice; order: number }> = [];

  progress.entries.forEach((entry, order) => {
    const point = getPoint(entry.pointId);
    const choice = getChoice(entry.pointId, entry.choiceKey);
    if (choice) raw.push({ point, choice, order });
  });

  // 主要摩擦点：按附加行程时间取最大；并列时依次比较等待、绕路，再取先发生者
  let mainIndex = -1;
  raw.forEach((item, index) => {
    if (mainIndex < 0) {
      mainIndex = index;
      return;
    }
    const cur = raw[mainIndex];
    const better =
      item.choice.timeMin > cur.choice.timeMin ||
      (item.choice.timeMin === cur.choice.timeMin && item.choice.waitMin > cur.choice.waitMin) ||
      (item.choice.timeMin === cur.choice.timeMin &&
        item.choice.waitMin === cur.choice.waitMin &&
        item.choice.detourM > cur.choice.detourM);
    if (better) mainIndex = index;
  });

  const items: SummaryItem[] = raw.map((item, index) => ({
    ...item,
    isMain: index === mainIndex,
  }));

  const addedMin = items.reduce((sum, item) => sum + item.choice.timeMin, 0);
  const detourM = items.reduce((sum, item) => sum + item.choice.detourM, 0);
  const waitMin = items.reduce((sum, item) => sum + item.choice.waitMin, 0);
  const helpCount = items.reduce((sum, item) => sum + item.choice.help, 0);
  const waitCardCount = items.filter((item) => item.choice.waitMin > 0).length;

  return {
    baseMin: BASE_MINUTES,
    tripMin: BASE_MINUTES + addedMin,
    addedMin,
    addedPct: Math.round((addedMin / BASE_MINUTES) * 100),
    detourM,
    waitMin,
    helpCount,
    waitCardCount,
    route: progress.route,
    items,
    skipped: progress.skipped,
    mainPointId: mainIndex >= 0 ? raw[mainIndex].point.id : null,
  };
}

/** 选项代价的短文案（用于结算、依据与按钮） */
export function formatChoiceCost(choice: Choice): string {
  const parts: string[] = [];
  if (choice.detourM > 0) parts.push(`绕行 ${choice.detourM} 米`);
  if (choice.waitMin > 0) parts.push(`等待 ${choice.waitMin} 分钟`);
  if (choice.kind === 'self') parts.push(`自己动手 ${choice.timeMin} 分钟`);
  if (choice.waitMin === 0 && choice.kind !== 'self' && choice.timeMin > 0) {
    parts.push(`多花 ${choice.timeMin} 分钟`);
  }
  if (choice.help > 0) parts.push(`求助 +${choice.help} 次`);
  if (choice.switchToB) parts.push('换 B 口直达站厅/站台');
  return parts.join(' · ');
}

export interface Advice {
  point: FrictionPoint;
  choice: Choice;
  alternative: Choice;
  isMain: boolean;
  sharePct: number;
  status: string;
  basis: string;
  suggestion: string;
  owner: string;
  source: SourceEntry;
  summary: Summary;
  filename: string;
}

/** 基于本次行程数据与模板生成建议卡内容；未经过的摩擦点返回 null */
export function buildAdvice(state: GameState, pointId: FrictionId): Advice | null {
  const progress = deriveProgress(state.history);
  const entry = progress.entries.find((item) => item.pointId === pointId);
  if (!entry) return null;

  const point = getPoint(pointId);
  const choice = getChoice(pointId, entry.choiceKey);
  if (!choice) return null;
  const alternative = point.choices.find((item) => item.key !== choice.key) ?? point.choices[0];
  const summary = summarize(state);
  const item = summary.items.find((it) => it.point.id === pointId)!;
  const mainItem = summary.items.find((it) => it.isMain) ?? null;
  const sharePct = summary.addedMin > 0 ? Math.round((choice.timeMin / summary.addedMin) * 100) : 0;

  const mainClause = item.isMain
    ? `是本趟最大摩擦点（占附加时长 ${sharePct}%）`
    : `占本趟附加时长 ${sharePct}%${
        mainItem
          ? `；本趟最大摩擦点为 ${mainItem.point.id}「${mainItem.point.shortName}」（${formatChoiceCost(
              mainItem.choice,
            )}，+${mainItem.choice.timeMin} 分钟）`
          : ''
      }`;

  const basis =
    `本次行程在 ${point.id}「${point.shortName}」选择「${choice.label}」：${formatChoiceCost(choice)}，` +
    `行程时间 +${choice.timeMin} 分钟，${mainClause}。` +
    `另一方案「${alternative.label}」的代价为：${formatChoiceCost(alternative)}。`;

  return {
    point,
    choice,
    alternative,
    isMain: item.isMain,
    sharePct,
    status: point.advice.status,
    basis,
    suggestion:
      point.advice.suggestionByChoice[choice.key] ?? Object.values(point.advice.suggestionByChoice)[0],
    owner: point.advice.owner,
    source: getSource(point.advice.sourceId),
    summary,
    filename: `一平方米-建议卡-${point.id}.png`,
  };
}

/** 读档时把任意历史裁剪为合法前缀，避免脏数据造成计数器错乱 */
export function normalizeState(input: Partial<GameState> | null | undefined): GameState | null {
  if (!input || typeof input !== 'object') return null;
  const rawHistory = Array.isArray(input.history) ? input.history : [];
  const safeHistory: HistoryEntry[] = [];
  for (const item of rawHistory) {
    if (!item || typeof item !== 'object') break;
    const pointId = (item as HistoryEntry).pointId;
    const choiceKey = (item as HistoryEntry).choiceKey;
    if (typeof pointId !== 'string' || typeof choiceKey !== 'string') break;
    if (!(pointId in POINTS)) break;
    safeHistory.push({ pointId: pointId as FrictionId, choiceKey });
  }
  const progress = deriveProgress(safeHistory);
  const adviceCandidate = input.advicePointId;
  const advicePointId =
    typeof adviceCandidate === 'string' &&
    progress.entries.some((entry) => entry.pointId === adviceCandidate)
      ? (adviceCandidate as FrictionId)
      : null;

  return {
    started: Boolean(input.started) || progress.entries.length > 0,
    history: progress.entries,
    advicePointId,
    muted: Boolean(input.muted),
  };
}
