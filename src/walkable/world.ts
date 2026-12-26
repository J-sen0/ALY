// 「可操控等距切片」通用几何与碰撞工具：
// 世界尺寸、可行走多边形、阻挡与锚点全部来自关卡配置（LevelConfig.world / points），
// 这里只保留引擎级视口/碰撞/镜头常量与纯几何函数。
import type { FrictionId, Point, WorldConfig } from './levels/types';

export type { ChoiceKey, FrictionId, Point } from './levels/types';

export const VIEW_W = 1280;
export const VIEW_H = 720;

/** 脚底碰撞盒（24×16，居中于角色锚点） */
export const FOOT_W = 24;
export const FOOT_H = 16;

/** 角色移动速度（虚拟像素/秒） */
export const MOVE_SPEED = 140;

/** 镜头死区：画面中央 35% 安全区 */
export const CAM_DEAD_W = VIEW_W * 0.35;
export const CAM_DEAD_H = VIEW_H * 0.35;
/** 镜头平滑跟随速率（约 6/s） */
export const CAM_FOLLOW_RATE = 6;

/** 统一触发距离：80px 显示提示；56px 且位于正面 160° 扇形内首次自动打开 */
export const POINT_HINT_RADIUS = 80;
export const POINT_AUTO_RADIUS = 56;
export const POINT_FRONT_COS = Math.cos((80 * Math.PI) / 180); // 160° 扇形半角 80°

// ---------------------------------------------------------------------------
// 几何工具
// ---------------------------------------------------------------------------

function pointOnSegment(px: number, py: number, a: Point, b: Point): boolean {
  const cross = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x);
  if (Math.abs(cross) > 1.2) return false;
  const dot = (px - a.x) * (b.x - a.x) + (py - a.y) * (b.y - a.y);
  if (dot < -1) return false;
  const lenSq = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  return dot <= lenSq + 1;
}

/** 射线法判断点是否在多边形内（含边界） */
export function pointInPoly(px: number, py: number, poly: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (pointOnSegment(px, py, a, b)) return true;
    const intersects =
      a.y > py !== b.y > py && px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

/** 单点是否位于可行走区域（stepsOpen：初始台阶已解决可通行；rampOpen：坡口已清障可通行；openGates：已打开的门控段） */
export function isWalkablePoint(
  world: WorldConfig,
  px: number,
  py: number,
  stepsOpen: boolean,
  rampOpen = true,
  openGates?: ReadonlySet<string>,
): boolean {
  if (px < 0 || py < 0 || px > world.width || py > world.height) return false;
  for (const blocker of world.blockers) {
    if (pointInPoly(px, py, blocker)) return false;
  }
  if (!rampOpen && world.rampBlocker.length > 0 && pointInPoly(px, py, world.rampBlocker)) return false;
  if (pointInPoly(px, py, world.platformPoly)) return true;
  if (pointInPoly(px, py, world.roadPoly)) return true;
  if (pointInPoly(px, py, world.sidewalkPoly)) return true;
  if (stepsOpen && pointInPoly(px, py, world.stepsPoly)) return true;
  if (world.extraWalkPolys) {
    for (const poly of world.extraWalkPolys) {
      if (pointInPoly(px, py, poly)) return true;
    }
  }
  if (openGates && world.gatedWalkPolys) {
    for (const gated of world.gatedWalkPolys) {
      if (openGates.has(gated.gate) && pointInPoly(px, py, gated.points)) return true;
    }
  }
  return false;
}

const FOOT_SAMPLES: readonly (readonly [number, number])[] = [
  [0, 0],
  [-FOOT_W / 2, -FOOT_H / 2],
  [FOOT_W / 2, -FOOT_H / 2],
  [-FOOT_W / 2, FOOT_H / 2],
  [FOOT_W / 2, FOOT_H / 2],
  [-FOOT_W / 2, 0],
  [FOOT_W / 2, 0],
  [0, -FOOT_H / 2],
  [0, FOOT_H / 2],
];

/** 脚底碰撞盒（24×16）是否完全落在可行走区域内 */
export function canStand(
  world: WorldConfig,
  x: number,
  y: number,
  stepsOpen: boolean,
  rampOpen = true,
  openGates?: ReadonlySet<string>,
): boolean {
  for (const [ox, oy] of FOOT_SAMPLES) {
    if (!isWalkablePoint(world, x + ox, y + oy, stepsOpen, rampOpen, openGates)) return false;
  }
  return true;
}

export interface Proximity {
  pointId: FrictionId | null;
  dist: number;
  near80: boolean;
  front56: boolean;
}

export const EMPTY_PROXIMITY: Proximity = {
  pointId: null,
  dist: Infinity,
  near80: false,
  front56: false,
};

/** 统一触发：距锚点 80px 提示；56px 且位于正面 160° 扇形内自动打开 */
export function getPointProximity(
  pointId: FrictionId,
  anchor: Point,
  front: Point,
  x: number,
  y: number,
): Proximity {
  const dx = x - anchor.x;
  const dy = y - anchor.y;
  const dist = Math.hypot(dx, dy);
  const len = dist || 1;
  const dot = (dx / len) * front.x + (dy / len) * front.y;
  const inFront = dist < 1 || dot >= POINT_FRONT_COS;
  return {
    pointId,
    dist,
    near80: dist <= POINT_HINT_RADIUS,
    front56: dist <= POINT_AUTO_RADIUS && inFront,
  };
}

// 供二期「走到终点触发框」使用；当前两关均由 finish 过场进入到达页，引擎尚未调用
export function inTriggerRect(world: WorldConfig, x: number, y: number): boolean {
  const r = world.triggerRect;
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

/** 镜头中心夹取在场景内（含关卡可选的安全区边距） */
export function clampCameraCenter(world: WorldConfig, cx: number, cy: number): Point {
  const pad = world.cameraPadding;
  const left = pad?.left ?? 0;
  const right = pad?.right ?? 0;
  const top = pad?.top ?? 0;
  const bottom = pad?.bottom ?? 0;
  return {
    x: Math.min(Math.max(cx, VIEW_W / 2 - left), world.width - VIEW_W / 2 + right),
    y: Math.min(Math.max(cy, VIEW_H / 2 - top), world.height - VIEW_H / 2 + bottom),
  };
}
