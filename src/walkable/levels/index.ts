// 关卡注册表：按 levelId 注入关卡配置；当前只注册第一关，第二关在后续 Phase 单独接入。
import type { LevelConfig } from './types';
import { level1 } from './level1';

export type {
  ArrivalConfig,
  BriefingConfig,
  CardCopy,
  CgConfig,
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
};

export const LEVELS = LEVEL_REGISTRY;

/** 按 levelId 取关卡；未注册或留空时回落到默认关卡（第一关） */
export function getLevelConfig(levelId?: string | null): LevelConfig {
  if (levelId && LEVEL_REGISTRY[levelId]) return LEVEL_REGISTRY[levelId];
  return LEVEL_REGISTRY[DEFAULT_LEVEL_ID];
}

/** 从 URL 查询串解析关卡（只认注册表里的 id；不改变 ?mode=walkable 的兼容语义） */
export function resolveLevelFromSearch(search: string): LevelConfig {
  const params = new URLSearchParams(search);
  return getLevelConfig(params.get('level'));
}

export { level1 };
