// 「可操控等距切片」世界几何：
// 背景整图为 2560×1440，视口 1280×720（1:1 世界像素，镜头在场景内夹取并轻微跟随）。
// 可行走区域用屏幕/世界空间多边形定义，不做 2:1 网格对齐（详见 README）。

export interface Point {
  x: number;
  y: number;
}

export type FrictionId = 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F6';
export type ChoiceKey = 'A' | 'B';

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

/** 单元门平台出生点（最终背景：门已放大，平台变浅，出生点贴近门槛） */
export const SPAWN: Point = { x: 1035, y: 487 };

/** F1 台阶锚点（门厅平台前缘台阶上） */
export const F1_ANCHOR: Point = { x: 1042, y: 560 };
/** 台阶正面方向（从台阶指向平台一侧），用于 160° 扇形判定 */
export const F1_FRONT: Point = normalize({ x: SPAWN.x - F1_ANCHOR.x, y: SPAWN.y - F1_ANCHOR.y });
/** 80px 显示提示；56px 且位于正面 160° 扇形内首次自动打开 */
export const F1_HINT_RADIUS = 80;
export const F1_AUTO_RADIUS = 56;
export const F1_FRONT_COS = Math.cos((80 * Math.PI) / 180); // 160° 扇形半角 80°

/** A 选项结束后：台阶下方接驳点（台阶/坡道落地处的地砖上） */
export const STEP_BOTTOM: Point = { x: 1130, y: 700 };
/** B 选项结束后：楼侧通道出口（接回小区路） */
export const SIDE_EXIT: Point = { x: 960, y: 835 };

// F2–F6 锚点与正面朝向（沿用背景上的既有道具/区域，不新增地图）
/** F2 小区正门缘石坡道：台阶下方左侧、路缘石上方地砖窄带 */
export const F2_ANCHOR: Point = { x: 1035, y: 659 };
export const F2_FRONT: Point = normalize({ x: 95, y: 41 });
/** F3 B 口共享单车堵坡道：盲道坡口下方的路面上 */
export const F3_ANCHOR: Point = { x: 1490, y: 1045 };
export const F3_FRONT: Point = normalize({ x: -100, y: -30 });
/** F4 A 口直梯停运：电梯亭门前 */
export const F4_ANCHOR: Point = { x: 1712, y: 900 };
export const F4_FRONT: Point = normalize({ x: -75, y: 25 });
/** F4-B 换路后落点：站前 B 口 / 站厅入口侧 */
export const F4B_LANDING: Point = { x: 1680, y: 940 };
/** F5 站厅→站台升降平台停运：电梯亭右侧地砖（道具底图 + 未处理态矢量叠加设施） */
export const F5_ANCHOR: Point = { x: 1810, y: 965 };
export const F5_FRONT: Point = normalize({ x: -1, y: -0.08 });
/** F6 侧门→B 口天桥/地下通道无坡道：楼侧出口旁的小区路（道具底图 + 未处理态矢量叠加设施） */
export const F6_ANCHOR: Point = { x: 880, y: 925 };
export const F6_FRONT: Point = normalize({ x: 80, y: -90 });

/** F3 未清障前：盲道坡口（菱形，含与路缘的接缝）被占道单车堵住 */
export const F3_RAMP_BLOCKER: readonly Point[] = [
  { x: 1350, y: 905 },
  { x: 1485, y: 830 },
  { x: 1670, y: 915 },
  { x: 1640, y: 970 },
  { x: 1570, y: 985 },
  { x: 1540, y: 1020 },
  { x: 1420, y: 975 },
];

/** 动态路径提示（每个目标一段，玩家移动 120px 后淡出） */
export const GUIDE_TO_F2: readonly Point[] = [
  { x: 1130, y: 700 },
  { x: 1080, y: 684 },
  { x: 1035, y: 659 },
];
export const GUIDE_TO_F4: readonly Point[] = [
  { x: 1035, y: 659 },
  { x: 1150, y: 690 },
  { x: 1324, y: 708 },
  { x: 1428, y: 736 },
  { x: 1588, y: 812 },
  { x: 1626, y: 830 },
  { x: 1712, y: 900 },
];
export const GUIDE_TO_F5_FROM_F4: readonly Point[] = [
  { x: 1712, y: 900 },
  { x: 1744, y: 905 },
  { x: 1790, y: 935 },
  { x: 1810, y: 965 },
];
export const GUIDE_TO_F5_FROM_F4B: readonly Point[] = [
  { x: 1680, y: 940 },
  { x: 1750, y: 946 },
  { x: 1810, y: 965 },
];
export const GUIDE_TO_F5_FROM_F3: readonly Point[] = [
  { x: 1490, y: 1045 },
  { x: 1512, y: 985 },
  { x: 1545, y: 930 },
  { x: 1600, y: 902 },
  { x: 1680, y: 920 },
  { x: 1755, y: 945 },
  { x: 1810, y: 965 },
];
export const GUIDE_TO_F6: readonly Point[] = [
  { x: 960, y: 835 },
  { x: 956, y: 858 },
  { x: 918, y: 895 },
  { x: 880, y: 925 },
];
export const GUIDE_TO_F3: readonly Point[] = [
  { x: 880, y: 925 },
  { x: 1100, y: 940 },
  { x: 1300, y: 955 },
  { x: 1400, y: 1010 },
  { x: 1490, y: 1045 },
];

/** 终点触发区：地铁口电梯门前地砖上 96×64（门中心约 x=1712） */
export const TRIGGER_RECT = { x: 1664, y: 868, w: 96, h: 64 } as const;
export const TRIGGER_CENTER: Point = {
  x: TRIGGER_RECT.x + TRIGGER_RECT.w / 2,
  y: TRIGGER_RECT.y + TRIGGER_RECT.h / 2,
};

// ---------------------------------------------------------------------------
// 可行走多边形（2560×1440 世界坐标）
// ---------------------------------------------------------------------------

/** 单元门平台（最终背景：门前门厅平台顶面） */
export const PLATFORM_POLY: readonly Point[] = [
  { x: 975, y: 464 },
  { x: 1140, y: 494 },
  { x: 1160, y: 540 },
  { x: 955, y: 512 },
];

/** 台阶 + 坡道连接段：F1 解决后开放，连接平台与门前地砖/人行道 */
export const STEPS_POLY: readonly Point[] = [
  { x: 975, y: 468 },
  { x: 1135, y: 488 },
  { x: 1170, y: 520 },
  { x: 1320, y: 640 },
  { x: 1210, y: 695 },
  { x: 1090, y: 678 },
  { x: 875, y: 585 },
  { x: 920, y: 525 },
];

/**
 * 小区路：最终背景中的大地台路面（左下棕色区域），
 * 向上通过盲道坡口（菱形）与人行道连通，向下到达地台内边缘。
 */
export const ROAD_POLY: readonly Point[] = [
  { x: 745, y: 572 },
  { x: 990, y: 705 },
  { x: 1240, y: 818 },
  { x: 1385, y: 882 },
  { x: 1367, y: 907 },
  { x: 1493, y: 846 },
  { x: 1654, y: 925 },
  { x: 1525, y: 1004 },
  // 路缘右段留出路缘石厚度：仅在盲道坡口（菱形）处与人行道连通，防止从右侧路缘绕过 F3
  { x: 1555, y: 1032 },
  { x: 1700, y: 1050 },
  { x: 1250, y: 1285 },
  { x: 282, y: 800 },
];

/**
 * 人行道：门前/单车区/电梯亭门前地砖（路缘以上），
 * 下边界沿路缘石内缘并在盲道坡口处与小区路重叠连通；中间留出台阶/坡道缺口。
 */
export const SIDEWALK_POLY: readonly Point[] = [
  { x: 800, y: 520 },
  { x: 920, y: 545 },
  { x: 880, y: 575 },
  { x: 1090, y: 662 },
  { x: 1205, y: 686 },
  { x: 1316, y: 626 },
  { x: 1220, y: 530 },
  { x: 1260, y: 545 },
  { x: 1560, y: 625 },
  { x: 1590, y: 650 },
  { x: 1600, y: 800 },
  { x: 1850, y: 900 },
  { x: 1960, y: 860 },
  { x: 1955, y: 925 },
  { x: 1905, y: 975 },
  { x: 1830, y: 1022 },
  { x: 1680, y: 982 },
  { x: 1578, y: 954 },
  { x: 1525, y: 1004 },
  { x: 1367, y: 907 },
  { x: 1395, y: 860 },
  { x: 1250, y: 795 },
  { x: 1050, y: 688 },
  { x: 900, y: 605 },
  { x: 790, y: 560 },
];

/** 阻挡区：共享单车、电梯亭、门侧杂物箱、电梯旁立牌 */
export const BLOCKERS: readonly (readonly Point[])[] = [
  // 三辆共享单车
  [
    { x: 1300, y: 585 },
    { x: 1410, y: 535 },
    { x: 1550, y: 580 },
    { x: 1555, y: 665 },
    { x: 1445, y: 725 },
    { x: 1315, y: 695 },
  ],
  // 电梯亭
  [
    { x: 1595, y: 500 },
    { x: 1740, y: 415 },
    { x: 2000, y: 535 },
    { x: 1995, y: 805 },
    { x: 1840, y: 895 },
    { x: 1600, y: 800 },
  ],
  // 单元门左侧杂物箱（防止从平台左侧绕过台阶）
  [
    { x: 905, y: 430 },
    { x: 962, y: 445 },
    { x: 952, y: 515 },
    { x: 915, y: 520 },
  ],
  // 电梯旁红色叉号立牌
  [
    { x: 1880, y: 835 },
    { x: 1950, y: 835 },
    { x: 1950, y: 905 },
    { x: 1880, y: 905 },
  ],
];

/** 引擎绘制的橙黄引导线（F1 解决后显示）：台阶下 → 门前地砖 → 盲道坡口 → 电梯口 */
export const GUIDE_PATH: readonly Point[] = [
  { x: 1130, y: 700 },
  { x: 1200, y: 760 },
  { x: 1360, y: 850 },
  { x: 1430, y: 895 },
  { x: 1525, y: 930 },
  { x: 1630, y: 916 },
  { x: 1712, y: 900 },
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

/** 单点是否位于可行走区域（stepsOpen：F1 已解决台阶可通行；rampOpen：F3 已清障坡口可通行） */
export function isWalkablePoint(px: number, py: number, stepsOpen: boolean, rampOpen = true): boolean {
  if (px < 0 || py < 0 || px > WORLD_W || py > WORLD_H) return false;
  for (const blocker of BLOCKERS) {
    if (pointInPoly(px, py, blocker)) return false;
  }
  if (!rampOpen && pointInPoly(px, py, F3_RAMP_BLOCKER)) return false;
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
export function canStand(x: number, y: number, stepsOpen: boolean, rampOpen = true): boolean {
  for (const [ox, oy] of FOOT_SAMPLES) {
    if (!isWalkablePoint(x + ox, y + oy, stepsOpen, rampOpen)) return false;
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
  const inFront = dist < 1 || dot >= F1_FRONT_COS;
  return {
    pointId,
    dist,
    near80: dist <= F1_HINT_RADIUS,
    front56: dist <= F1_AUTO_RADIUS && inFront,
  };
}

export function getF1Proximity(x: number, y: number): Proximity {
  return getPointProximity('F1', F1_ANCHOR, F1_FRONT, x, y);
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
