// 可走切片：场景与控制层之间的接口
import type { Point, Proximity } from './world';

export type Facing = 'front' | 'back' | 'left' | 'right';

export interface ScreenPoint {
  x: number;
  y: number;
}

/** 场景对外能力（由 DOM 控制层调用） */
export interface WalkSceneApi {
  setF1Resolved(resolved: boolean): void;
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
  onReachDestination(): void;
}
