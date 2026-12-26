// 关卡注册表：按 levelId 注入关卡配置；当前注册第一关与第二关首期（A 路线四点）。
import type { LevelConfig } from './types';
import { level1 } from './level1';
import { level2 } from './level2';
import { LEVEL_META, LEVEL_ORDER, getLevelMeta, type LevelMeta } from './meta';

export { LEVEL_META, LEVEL_ORDER, getLevelMeta };
export type { LevelMeta };

export type {
  ArrivalConfig,
  BriefingConfig,
  CardCopy,
  CgConfig,
  CgSafeArea,
  ChoiceKey,
  CostTag,
  DebugCompatConfig,
  DegradationLabels,
  Facing,
  FallbackBgConfig,
  FrictionId,
  FrictionOptionConfig,
  FrictionPointConfig,
  LazyImageConfig,
  LevelConfig,
  LevelCopy,
  OccluderConfig,
  OptionCost,
  Point,
  ResolveEffect,
  RouteConfig,
  RouteKey,
  RoutesConfig,
  SceneConfig,
  SceneLabelConfig,
  ScenePropConfig,
  SceneShape,
  SettlementConfig,
  SettlementStatConfig,
  TransitionConfig,
  TriggerRect,
  WorldConfig,
} from './types';

export const DEFAULT_LEVEL_ID = 'level1';

export const LEVEL_REGISTRY: Record<string, LevelConfig> = {
  [level1.id]: level1,
  [level2.id]: level2,
};

/** URL 关卡别名：?level=1 → level1，?level=2 → level2（同时兼容 ?level=level2） */
const LEVEL_ALIASES: Record<string, string> = {
  '1': 'level1',
  '2': 'level2',
};

export const LEVELS = LEVEL_REGISTRY;

/** 按 levelId 取关卡；未注册或留空时回落到默认关卡（第一关） */
export function getLevelConfig(levelId?: string | null): LevelConfig {
  if (!levelId) return LEVEL_REGISTRY[DEFAULT_LEVEL_ID];
  const canonical = LEVEL_ALIASES[levelId] ?? levelId;
  return LEVEL_REGISTRY[canonical] ?? LEVEL_REGISTRY[DEFAULT_LEVEL_ID];
}

/** 从 URL 查询串解析关卡（只认注册表里的 id / 别名；不改变 ?mode=walkable 的兼容语义） */
export function resolveLevelFromSearch(search: string): LevelConfig {
  const params = new URLSearchParams(search);
  return getLevelConfig(params.get('level'));
}

export type EntryRoute =
  | { kind: 'level'; level: LevelConfig }
  | { kind: 'select' };

/**
 * 入口路由：
 * - ?level=… → 直达对应关卡（未知值按旧行为回落第一关）
 * - ?mode=walkable → 直达第一关（旧链接兼容）
 * - 无参数 → 关卡选择面板
 */
export function resolveEntryFromSearch(search: string): EntryRoute {
  const params = new URLSearchParams(search);
  if (params.has('level')) {
    return { kind: 'level', level: getLevelConfig(params.get('level')) };
  }
  if (params.get('mode') === 'walkable') {
    return { kind: 'level', level: LEVEL_REGISTRY[DEFAULT_LEVEL_ID] };
  }
  return { kind: 'select' };
}

export { level1, level2 };
