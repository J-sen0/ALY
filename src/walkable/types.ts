// 可走切片：场景与控制层之间的接口
import type { ChoiceKey, Facing, FrictionId, Point } from './levels/types';
import type { Proximity } from './world';

export type { ChoiceKey, Facing, FrictionId, Point };

export type MarkerState = 'hidden' | 'active' | 'resolved';

export interface ScreenPoint {
  x: number;
  y: number;
}

/** 场景对外能力（由 DOM 控制层调用） */
export interface WalkSceneApi {
  /** 初始台阶解决后开放台阶/坡道 */
  setStepsOpen(open: boolean): void;
  /** 当前可交互目标；null 表示无目标 */
  setActiveTarget(pointId: FrictionId | null, anchor?: Point, front?: Point): void;
  /** 切换低调路径提示；传空数组隐藏 */
  setGuide(points: readonly Point[]): void;
  /** 设置锚点标记（脉冲环 + 标签）显隐与文案 */
  setMarker(pointId: FrictionId, state: MarkerState, label: string): void;
  /** 选项落定后的场景视觉状态：由关卡配置的 resolveEffects 驱动 */
  resolvePointVisual(pointId: FrictionId, choice: ChoiceKey, resolvedBy: string): void;
  placePlayer(x: number, y: number, facing: Facing, snapCamera?: boolean): void;
  snapCamera(): void;
  worldToScreen(x: number, y: number): ScreenPoint;
  getPlayerPosition(): Point;
}

/** 控制层向场景暴露的能力（由 Phaser 场景调用） */
export interface WalkHost {
  isReducedMotion(): boolean;
  getMoveVector(): Point;
  isMovementAllowed(): boolean;
  onLoadProgress(progress: number): void;
  onLoadDegraded(failedKeys: readonly string[]): void;
  onSceneReady(scene: WalkSceneApi): void;
  onProximity(proximity: Proximity): void;
}
