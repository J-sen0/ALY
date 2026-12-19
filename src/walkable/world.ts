// 「可操控等距切片」世界几何：
// 背景整图为 2560×1440，视口 1280×720（1:1 世界像素，镜头在场景内夹取并轻微跟随）。
// 可行走区域用屏幕/世界空间多边形定义，不做 2:1 网格对齐（详见 README）。

export interface Point {
  x: number;
  y: number;
}

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 2560;
export const WORLD_H = 1440;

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

/** 单元门平台出生点（平台面中心偏后，面向台阶） */
export const SPAWN: Point = { x: 548, y: 532 };

/** F1 台阶锚点（平台前缘台阶顶） */
export const F1_ANCHOR: Point = { x: 590, y: 640 };
/** 台阶正面方向（从台阶指向平台一侧），用于 160° 扇形判定 */
export const F1_FRONT: Point = normalize({ x: SPAWN.x - F1_ANCHOR.x, y: SPAWN.y - F1_ANCHOR.y });
/** 80px 显示提示；56px 且位于正面 160° 扇形内首次自动打开 */
export const F1_HINT_RADIUS = 80;
export const F1_AUTO_RADIUS = 56;
export const F1_FRONT_COS = Math.cos((80 * Math.PI) / 180); // 160° 扇形半角 80°

/** A 选项结束后：台阶下方接驳点（小区路上） */
export const STEP_BOTTOM: Point = { x: 592, y: 772 };
/** B 选项结束后：楼侧通道出口（接回小区路） */
export const SIDE_EXIT: Point = { x: 880, y: 700 };

/** 终点触发区：地铁口电梯门前 96×64 */
export const TRIGGER_RECT = { x: 1612, y: 926, w: 96, h: 64 } as const;
export const TRIGGER_CENTER: Point = {
  x: TRIGGER_RECT.x + TRIGGER_RECT.w / 2,
  y: TRIGGER_RECT.y + TRIGGER_RECT.h / 2,
};

// ---------------------------------------------------------------------------
// 可行走多边形（2560×1440 世界坐标）
// ---------------------------------------------------------------------------

/** 单元门平台（门前小平台顶面） */
export const PLATFORM_POLY: readonly Point[] = [
  { x: 420, y: 556 },
  { x: 582, y: 478 },
  { x: 690, y: 534 },
  { x: 536, y: 630 },
];

/** 台阶连接段：F1 解决后开放，连接平台与小区路 */
export const STEPS_POLY: readonly Point[] = [
  { x: 600, y: 500 },
  { x: 690, y: 534 },
  { x: 752, y: 642 },
  { x: 745, y: 705 },
  { x: 650, y: 752 },
  { x: 520, y: 760 },
  { x: 446, y: 692 },
  { x: 424, y: 628 },
  { x: 455, y: 585 },
];

/** 小区路（含楼前广场与地铁口前平台） */
export const ROAD_POLY: readonly Point[] = [
  { x: 200, y: 750 },
  { x: 420, y: 738 },
  { x: 560, y: 734 },
  { x: 690, y: 742 },
  { x: 778, y: 690 },
  { x: 815, y: 612 },
  { x: 1030, y: 660 },
  { x: 1048, y: 700 },
  { x: 1268, y: 808 },
  { x: 1600, y: 612 },
  { x: 1600, y: 895 },
  { x: 1645, y: 895 },
  { x: 1785, y: 958 },
  { x: 1655, y: 1035 },
  { x: 1500, y: 940 },
  { x: 1455, y: 1046 },
  { x: 1030, y: 1288 },
  { x: 0, y: 716 },
];

/** 人行道（自行车停放区前的瓷砖步道，避开停放车辆） */
export const SIDEWALK_POLY: readonly Point[] = [
  { x: 1030, y: 655 },
  { x: 1052, y: 722 },
  { x: 1280, y: 848 },
  { x: 1585, y: 645 },
  { x: 1585, y: 545 },
  { x: 1470, y: 465 },
  { x: 1335, y: 492 },
  { x: 1200, y: 538 },
];

/** 阻挡区：三辆共享单车（位于人行道上，不可穿越） */
export const BLOCKERS: readonly (readonly Point[])[] = [
  [
    { x: 1190, y: 395 },
    { x: 1530, y: 395 },
    { x: 1530, y: 550 },
    { x: 1190, y: 550 },
  ],
  [
    { x: 1190, y: 550 },
    { x: 1412, y: 550 },
    { x: 1412, y: 612 },
    { x: 1190, y: 612 },
  ],
];

/** 引擎绘制的橙黄引导线（F1 解决后显示）：台阶下 → 小区路 → 盲道/人行道 → 地铁口 */
export const GUIDE_PATH: readonly Point[] = [
  { x: 592, y: 772 },
  { x: 900, y: 770 },
  { x: 1070, y: 730 },
  { x: 1160, y: 690 },
  { x: 1300, y: 680 },
  { x: 1440, y: 630 },
  { x: 1500, y: 740 },
  { x: 1550, y: 860 },
  { x: 1650, y: 946 },
];

// ---------------------------------------------------------------------------
// 几何工具
// ---------------------------------------------------------------------------

function normalize(v: Point): Point {
  const len = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / len, y: v.y / len };
}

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

/** 单点是否位于可行走区域（stepsOpen 表示 F1 已解决、台阶可通行） */
export function isWalkablePoint(px: number, py: number, stepsOpen: boolean): boolean {
  if (px < 0 || py < 0 || px > WORLD_W || py > WORLD_H) return false;
  for (const blocker of BLOCKERS) {
    if (pointInPoly(px, py, blocker)) return false;
  }
  if (pointInPoly(px, py, PLATFORM_POLY)) return true;
  if (pointInPoly(px, py, ROAD_POLY)) return true;
  if (pointInPoly(px, py, SIDEWALK_POLY)) return true;
  if (stepsOpen && pointInPoly(px, py, STEPS_POLY)) return true;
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
export function canStand(x: number, y: number, stepsOpen: boolean): boolean {
  for (const [ox, oy] of FOOT_SAMPLES) {
    if (!isWalkablePoint(x + ox, y + oy, stepsOpen)) return false;
  }
  return true;
}

export interface Proximity {
  dist: number;
  near80: boolean;
  front56: boolean;
}

export function getF1Proximity(x: number, y: number): Proximity {
  const dx = x - F1_ANCHOR.x;
  const dy = y - F1_ANCHOR.y;
  const dist = Math.hypot(dx, dy);
  const len = dist || 1;
  const dot = (dx / len) * F1_FRONT.x + (dy / len) * F1_FRONT.y;
  const inFront = dist < 1 || dot >= F1_FRONT_COS;
  return {
    dist,
    near80: dist <= F1_HINT_RADIUS,
    front56: dist <= F1_AUTO_RADIUS && inFront,
  };
}

export function inTriggerRect(x: number, y: number): boolean {
  return (
    x >= TRIGGER_RECT.x &&
    x <= TRIGGER_RECT.x + TRIGGER_RECT.w &&
    y >= TRIGGER_RECT.y &&
    y <= TRIGGER_RECT.y + TRIGGER_RECT.h
  );
}

/** 镜头中心夹取在场景内 */
export function clampCameraCenter(cx: number, cy: number): Point {
  return {
    x: Math.min(Math.max(cx, VIEW_W / 2), WORLD_W - VIEW_W / 2),
    y: Math.min(Math.max(cy, VIEW_H / 2), WORLD_H - VIEW_H / 2),
  };
}
