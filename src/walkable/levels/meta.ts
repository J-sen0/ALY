// 关卡元信息与入口路由解析：不依赖关卡配置与游戏引擎，供关卡选择页和入口首屏轻量使用。

/** 关卡选择面板与结算页共用的关卡元信息（顺序、卡片文案、URL 参数、下一关） */
export interface LevelMeta {
  id: string;
  label: string;
  title: string;
  summary: string;
  urlParam: string;
  nextLevelId?: string;
  continueLabel?: string;
}

export const LEVEL_ORDER: readonly string[] = ['level1', 'level2'];

export const LEVEL_META: Record<string, LevelMeta> = {
  level1: {
    id: 'level1',
    label: '第一关',
    title: '家 → 地铁站',
    summary: '从家门口的单元门到地铁站台，6 个摩擦点、A / B 两条路线。',
    urlParam: '1',
    nextLevelId: 'level2',
    continueLabel: '继续，去学校',
  },
  level2: {
    id: 'level2',
    label: '第二关',
    title: '校门 → 教学楼',
    summary: '从校门到教学楼教室门口，A / B 两条路线与 F4-B 换路。',
    urlParam: '2',
  },
};

export function getLevelMeta(levelId: string): LevelMeta | undefined {
  return LEVEL_META[levelId];
}

export type EntryRouteSpec =
  | { kind: 'level'; levelParam: string | null }
  | { kind: 'select' };

/**
 * 入口路由（轻量版，只返回 ?level= 原始参数，由调用方按需加载关卡配置后再解析）：
 * - ?level=… → 直达对应关卡（未知值/空值按原行为回落第一关）
 * - ?mode=walkable → 直达第一关（旧链接兼容）
 * - 无参数 → 关卡选择面板
 */
export function resolveEntryRouteSpec(search: string): EntryRouteSpec {
  const params = new URLSearchParams(search);
  if (params.has('level')) {
    return { kind: 'level', levelParam: params.get('level') };
  }
  if (params.get('mode') === 'walkable') {
    return { kind: 'level', levelParam: 'level1' };
  }
  return { kind: 'select' };
}
