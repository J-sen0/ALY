// 第一关「从家到地铁站」完整配置：世界几何、锚点、F1–F6、路线、文案、资源与场景道具。
// 这里只放数据；消费方（WalkApp / WalkScene / frictions / state）不内置任何关卡内容。
import type {
  FrictionPointConfig,
  LevelConfig,
  Point,
  SceneShape,
  ScenePropConfig,
} from './types';

// 场景主题色（与引擎视觉常量一致）
const AMBER = 0xffc42f;
const INK = 0x182c47;
const DEST_TEAL = 0x57aeb3;

function normalize(v: Point): Point {
  const len = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / len, y: v.y / len };
}

function polygon(points: readonly Point[], fill?: { color: number; alpha: number }, stroke?: { color: number; width: number; alpha?: number }): SceneShape {
  return { kind: 'polygon', points, fill, stroke };
}

// ---------------------------------------------------------------------------
// 场景矢量绘制数据（F3 单车 / F4 停运带 / F5、F6 道具回退与未处理态叠加）
// ---------------------------------------------------------------------------

function bikeShapes(x: number, y: number, color: number, scale: number): SceneShape[] {
  const s = scale;
  const r = 14 * s;
  const shapes: SceneShape[] = [];
  shapes.push({
    kind: 'ellipse',
    x,
    y: y + 18 * s,
    width: 62 * s,
    height: 12 * s,
    fill: { color: INK, alpha: 0.14 },
  });
  shapes.push({ kind: 'circle', cx: x - 18 * s, cy: y, r, stroke: { color: INK, width: 3.2, alpha: 0.95 } });
  shapes.push({ kind: 'circle', cx: x + 18 * s, cy: y, r, stroke: { color: INK, width: 3.2, alpha: 0.95 } });
  const line = (x1: number, y1: number, x2: number, y2: number): void => {
    shapes.push({ kind: 'line', x1, y1, x2, y2, color, width: 3, alpha: 0.98 });
  };
  line(x - 18 * s, y, x - 2 * s, y - 16 * s);
  line(x - 2 * s, y - 16 * s, x + 14 * s, y - 2 * s);
  line(x - 18 * s, y, x + 2 * s, y);
  line(x + 2 * s, y, x + 18 * s, y);
  line(x + 14 * s, y - 2 * s, x + 18 * s, y);
  line(x - 2 * s, y - 16 * s, x + 4 * s, y - 22 * s);
  line(x + 4 * s, y - 22 * s, x + 11 * s, y - 22 * s);
  shapes.push({
    kind: 'roundedRect',
    x: x + 12 * s,
    y: y - 24 * s,
    width: 15 * s,
    height: 11 * s,
    radius: 3,
    fill: { color, alpha: 0.95 },
    stroke: { color: INK, width: 2, alpha: 0.95 },
  });
  return shapes;
}

function f4OutageShapes(): SceneShape[] {
  const shapes: SceneShape[] = [
    polygon(
      [
        { x: 1668, y: 812 },
        { x: 1768, y: 852 },
        { x: 1760, y: 876 },
        { x: 1660, y: 836 },
      ],
      { color: INK, alpha: 0.92 },
    ),
  ];
  for (let i = 0; i < 6; i++) {
    const t = i / 6;
    const x1 = 1672 + t * 88;
    const y1 = 818 + t * 35;
    shapes.push(
      polygon(
        [
          { x: x1, y: y1 },
          { x: x1 + 7, y: y1 + 2.8 },
          { x: x1 - 5, y: y1 + 27 },
          { x: x1 - 12, y: y1 + 24 },
        ],
        { color: AMBER, alpha: 0.95 },
      ),
    );
  }
  return shapes;
}

function f5Local(sx: number, sy: number): Point {
  return { x: (sx - 1282) * 0.24, y: (sy - 1144) * 0.24 };
}

/** 在任意平行四边形内生成斜纹（p0→p1 为下边，p3→p2 为上边） */
function hazardQuadShapes(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  base: number,
  stripe: number,
  stripes: number,
): SceneShape[] {
  const map = (u: number, v: number): Point => {
    const bx = p0.x + (p1.x - p0.x) * u;
    const by = p0.y + (p1.y - p0.y) * u;
    const tx = p3.x + (p2.x - p3.x) * u;
    const ty = p3.y + (p2.y - p3.y) * u;
    return { x: bx + (tx - bx) * v, y: by + (ty - by) * v };
  };
  const shapes: SceneShape[] = [
    polygon([map(0, 0), map(1, 0), map(1, 1), map(0, 1)], { color: base, alpha: 0.96 }),
  ];

  const shear = 0.38;
  const pitch = 1 / stripes;
  const width = pitch * 0.52;
  const clipHalf = (
    poly: Array<[number, number]>,
    evalFn: (p: [number, number]) => number,
  ): Array<[number, number]> => {
    const out: Array<[number, number]> = [];
    for (let i = 0; i < poly.length; i++) {
      const cur = poly[i];
      const next = poly[(i + 1) % poly.length];
      const fCur = evalFn(cur);
      const fNext = evalFn(next);
      if (fCur >= 0) out.push(cur);
      if ((fCur >= 0) !== (fNext >= 0)) {
        const t = fCur / (fCur - fNext);
        out.push([cur[0] + (next[0] - cur[0]) * t, cur[1] + (next[1] - cur[1]) * t]);
      }
    }
    return out;
  };

  for (let i = -1; i <= stripes; i++) {
    const lo = i * pitch;
    const hi = lo + width;
    let poly: Array<[number, number]> = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    poly = clipHalf(poly, ([u, v]) => u - shear * v - lo);
    poly = clipHalf(poly, ([u, v]) => hi + shear * v - u);
    if (poly.length < 3) continue;
    shapes.push(polygon(poly.map(([u, v]) => map(u, v)), { color: stripe, alpha: 0.95 }));
  }
  return shapes;
}

function f5LampShapes(lamp: Point, lampR: number): SceneShape[] {
  return [
    { kind: 'circle', cx: lamp.x, cy: lamp.y, r: lampR * 2.6, fill: { color: AMBER, alpha: 0.32 } },
    { kind: 'circle', cx: lamp.x, cy: lamp.y, r: lampR, fill: { color: 0xffc532, alpha: 1 } },
    { kind: 'circle', cx: lamp.x, cy: lamp.y, r: lampR, stroke: { color: INK, width: 1.8, alpha: 1 } },
    {
      kind: 'circle',
      cx: lamp.x - lampR * 0.28,
      cy: lamp.y - lampR * 0.28,
      r: lampR * 0.32,
      fill: { color: 0xfff2b8, alpha: 0.75 },
    },
  ];
}

function f5LiftFallbackShapes(): SceneShape[] {
  const shapes: SceneShape[] = [
    { kind: 'ellipse', x: 0, y: 22, width: 56, height: 16, fill: { color: INK, alpha: 0.16 } },
    {
      kind: 'roundedRect',
      x: -25,
      y: -32,
      width: 50,
      height: 56,
      radius: 8,
      fill: { color: 0x7fb7bd, alpha: 1 },
      stroke: { color: INK, width: 2.5, alpha: 1 },
    },
    { kind: 'rect', x: -17, y: -21, width: 15, height: 36, fill: { color: 0x3c7077, alpha: 1 } },
    { kind: 'rect', x: 2, y: -21, width: 15, height: 36, fill: { color: 0x3c7077, alpha: 1 } },
    { kind: 'circle', cx: 0, cy: -26, r: 4.5, fill: { color: AMBER, alpha: 1 } },
  ];
  for (let k = 0; k < 12; k++) {
    const a1 = (k / 12) * Math.PI * 2;
    const a2 = ((k + 0.55) / 12) * Math.PI * 2;
    shapes.push({ kind: 'arc', cx: 0, cy: -2, r: 37, start: a1, end: a2, color: INK, width: 1.5, alpha: 0.45 });
  }
  return shapes;
}

function f5LiftOverlayShapes(): SceneShape[] {
  const shapes: SceneShape[] = [];
  const a = f5Local(808, 885);
  const b = f5Local(1296, 1112);
  const inward = { x: 0.4226 * 14, y: -0.9085 * 14 };
  const bandA = { x: a.x + inward.x, y: a.y + inward.y };
  const bandB = { x: b.x + inward.x, y: b.y + inward.y };
  shapes.push(...hazardQuadShapes(a, b, bandB, bandA, AMBER, INK, 8));
  shapes.push(polygon([a, b, bandB, bandA], undefined, { color: INK, width: 1.5, alpha: 0.9 }));

  const fenceH = 160 * 0.24;
  const topA = { x: a.x, y: a.y - fenceH };
  const topB = { x: b.x, y: b.y - fenceH };
  shapes.push(...hazardQuadShapes(a, b, topB, topA, AMBER, INK, 9));
  shapes.push(polygon([a, b, topB, topA], undefined, { color: INK, width: 2.5, alpha: 1 }));
  shapes.push({ kind: 'line', x1: a.x, y1: a.y + 1, x2: a.x, y2: topA.y - 6, color: INK, width: 4, alpha: 1 });
  shapes.push({ kind: 'line', x1: b.x, y1: b.y + 1, x2: b.x, y2: topB.y - 6, color: INK, width: 4, alpha: 1 });
  shapes.push({ kind: 'circle', cx: a.x, cy: topA.y - 6, r: 2.4, fill: { color: AMBER, alpha: 1 } });
  shapes.push({ kind: 'circle', cx: b.x, cy: topB.y - 6, r: 2.4, fill: { color: AMBER, alpha: 1 } });

  const lamp = f5Local(1657, 290);
  shapes.push(...f5LampShapes(lamp, 23 * 0.24));
  return shapes;
}

function f6Local(sx: number, sy: number): Point {
  return { x: (sx - 1034) * 0.28, y: (sy - 1168) * 0.28 };
}

function f6BridgeFallbackShapes(): SceneShape[] {
  const shapes: SceneShape[] = [
    { kind: 'ellipse', x: 0, y: 22, width: 78, height: 20, fill: { color: INK, alpha: 0.16 } },
  ];
  for (let i = 0; i < 3; i++) {
    shapes.push({
      kind: 'roundedRect',
      x: -30 + i * 11,
      y: 2 - i * 11,
      width: 42,
      height: 16,
      radius: 3,
      fill: { color: 0xe9d6ba, alpha: 1 },
      stroke: { color: INK, width: 2, alpha: 0.95 },
    });
  }
  const lines: Array<[number, number, number, number]> = [
    [26, -24, 26, 8],
    [26, -24, 0, -34],
    [0, -34, -26, -24],
    [-26, -24, -26, -8],
  ];
  for (const [x1, y1, x2, y2] of lines) {
    shapes.push({ kind: 'line', x1, y1, x2, y2, color: INK, width: 3, alpha: 0.9 });
  }
  for (let k = 0; k < 14; k++) {
    const a1 = (k / 14) * Math.PI * 2;
    const a2 = ((k + 0.55) / 14) * Math.PI * 2;
    shapes.push({ kind: 'arc', cx: 0, cy: -8, r: 42, start: a1, end: a2, color: INK, width: 1.5, alpha: 0.45 });
  }
  return shapes;
}

function f6BridgeOverlayShapes(): SceneShape[] {
  const shapes: SceneShape[] = [];
  const left = f6Local(847, 1091);
  const right = f6Local(1222, 1244);
  const vx = right.x - left.x;
  const vy = right.y - left.y;
  const at = (t: number): Point => ({ x: left.x + vx * t, y: left.y + vy * t });

  const bandA = at(0.24);
  const bandB = at(0.76);
  const bandInset = { x: 0.378 * 12, y: -0.926 * 12 };
  const bandA2 = { x: bandA.x + bandInset.x, y: bandA.y + bandInset.y };
  const bandB2 = { x: bandB.x + bandInset.x, y: bandB.y + bandInset.y };
  shapes.push(...hazardQuadShapes(bandA, bandB, bandB2, bandA2, AMBER, INK, 7));
  shapes.push(polygon([bandA, bandB, bandB2, bandA2], undefined, { color: INK, width: 1.5, alpha: 0.9 }));

  const barrierH = 165 * 0.28;
  const barrier = (t0: number, t1: number): void => {
    const a = at(t0);
    const b = at(t1);
    const ta = { x: a.x, y: a.y - barrierH };
    const tb = { x: b.x, y: b.y - barrierH };
    shapes.push(...hazardQuadShapes(a, b, tb, ta, AMBER, INK, 4));
    shapes.push(polygon([a, b, tb, ta], undefined, { color: INK, width: 2.5, alpha: 1 }));
    shapes.push({ kind: 'line', x1: a.x, y1: a.y + 1, x2: a.x, y2: ta.y - 6, color: INK, width: 4, alpha: 1 });
    shapes.push({ kind: 'line', x1: b.x, y1: b.y + 1, x2: b.x, y2: tb.y - 6, color: INK, width: 4, alpha: 1 });
    shapes.push({ kind: 'circle', cx: a.x, cy: ta.y - 6, r: 2.4, fill: { color: AMBER, alpha: 1 } });
    shapes.push({ kind: 'circle', cx: b.x, cy: tb.y - 6, r: 2.4, fill: { color: AMBER, alpha: 1 } });
  };
  barrier(0, 0.34);
  barrier(0.66, 1);

  const lamp = f6Local(1038, 476);
  shapes.push(...f5LampShapes(lamp, 26 * 0.28));
  return shapes;
}

const SPAWN: Point = { x: 1035, y: 487 };
const F1_ANCHOR: Point = { x: 1042, y: 560 };
const F1_FRONT = normalize({ x: SPAWN.x - F1_ANCHOR.x, y: SPAWN.y - F1_ANCHOR.y });

const props: ScenePropConfig[] = [
  {
    id: 'f3-bikes',
    x: 0,
    y: 0,
    depth: 966,
    visible: true,
    shapes: [
      ...bikeShapes(1455, 930, 0xffb832, 1.05),
      ...bikeShapes(1512, 902, 0x4fb2ee, 0.98),
      ...bikeShapes(1568, 938, 0xff8a1f, 1.02),
    ],
  },
  {
    id: 'f3-parked',
    x: 0,
    y: 0,
    depth: 920,
    visible: false,
    layers: [
      { alpha: 0.8, shapes: bikeShapes(1228, 906, 0xffb832, 0.82) },
      { alpha: 0.8, shapes: bikeShapes(1272, 922, 0x4fb2ee, 0.8) },
    ],
  },
  {
    id: 'f4-outage',
    x: 0,
    y: 0,
    depth: 805,
    shapes: f4OutageShapes(),
  },
  {
    id: 'f4-glow',
    x: 1772,
    y: 772,
    depth: 804,
    shapes: [
      { kind: 'ellipse', x: 0, y: 0, width: 34, height: 34, fill: { color: AMBER, alpha: 0.32 } },
    ],
    pulse: {
      alphaFrom: 0.18,
      alphaTo: 0.55,
      scaleFrom: 0.9,
      scaleTo: 1.16,
      duration: 950,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    },
  },
  {
    id: 'f4-lamp',
    x: 1772,
    y: 772,
    depth: 805,
    shapes: [
      {
        kind: 'circle',
        cx: 0,
        cy: 0,
        r: 7.5,
        fill: { color: 0xffe08a, alpha: 1 },
        stroke: { color: INK, width: 2.5, alpha: 1 },
      },
    ],
  },
  {
    id: 'f4-side-door',
    x: 0,
    y: 0,
    depth: 806,
    visible: false,
    shapes: [
      { kind: 'line', x1: 1648, y1: 878, x2: 1612, y2: 908, color: DEST_TEAL, width: 4, alpha: 0.85 },
      { kind: 'line', x1: 1612, y1: 908, x2: 1584, y2: 942, color: DEST_TEAL, width: 4, alpha: 0.85 },
    ],
  },
  {
    id: 'prop-f5-lift',
    x: 1862,
    y: 936,
    depth: 945,
    shapes: f5LiftFallbackShapes(),
    label: {
      text: '升降平台',
      x: 0,
      y: 36,
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#182c47',
      backgroundColor: '#FFF8EA',
      paddingX: 5,
      paddingY: 2,
    },
    lazyImage: {
      key: 'prop-f5-lift',
      file: 'prop-f5-lift-platform.png',
      srcW: 2560,
      srcH: 1440,
      anchorX: 1282,
      anchorY: 1144,
      scale: 0.24,
      radius: 300,
      overlayShapes: f5LiftOverlayShapes(),
    },
  },
  {
    id: 'prop-f6-overpass',
    x: 806,
    y: 886,
    depth: 828,
    shapes: f6BridgeFallbackShapes(),
    label: {
      text: '天桥台阶',
      x: 0,
      y: 46,
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#182c47',
      backgroundColor: '#FFF8EA',
      paddingX: 5,
      paddingY: 2,
    },
    lazyImage: {
      key: 'prop-f6-overpass',
      file: 'prop-f6-overpass-stairs.png',
      srcW: 2560,
      srcH: 1440,
      anchorX: 1034,
      anchorY: 1168,
      scale: 0.28,
      radius: 300,
      overlayShapes: f6BridgeOverlayShapes(),
    },
  },
];

const points: Record<FrictionPointConfig['id'], FrictionPointConfig> = {
  F1: {
    id: 'F1',
    name: '单元门台阶',
    sub: '3 级台阶，无坡道',
    lead: '台阶就在门口。你可以：',
    promptVerb: '查看台阶',
    goalLabel: '单元门台阶',
    viewGoal: '查看台阶',
    travelGoal: '前往单元门台阶',
    activeMarkerLabel: 'F1 · 台阶',
    routeStepLabel: 'F1 台阶',
    promptOffsetY: 64,
    anchor: F1_ANCHOR,
    front: F1_FRONT,
    markerLabelOffset: { x: 0, y: 40 },
    panelOptsAriaLabel: '处理台阶的两个选择',
    sourceIds: ['S1'],
    options: {
      A: {
        key: 'A',
        title: '等物业送临时坡道',
        hint: '物业送来临时坡道后，从台阶下去',
        extraMin: 0,
        waitMin: 12,
        detourM: 0,
        help: 1,
        extraClicks: 0,
        resolvedBy: 'wait_property',
        costLabels: [
          { text: '等待 12 分钟', warn: true },
          { text: '求助 +1', warn: true },
        ],
        deltas: ['等待 +12′', '求助 +1'],
        waitCard: {
          kicker: '时间跳切 · 不用真的等',
          title: '等待 12 分钟',
          sub: '时间 +12 分钟 / 求助 +1',
          button: '跳过（空格 / 点击）',
          foot: '约 1.5 秒后自动继续 · 期间计数器暂停',
          showBar: true,
          announce: '等待 12 分钟，时间加 12 分钟，求助加 1 次。可以按空格跳过。',
          missionDetail:
            '正在等物业送临时坡道：等待 12 分钟、求助 +1。等待卡结束后会播放单元门 CG，再从台阶下方继续前往小区正门。可点击或按空格 / Esc 跳过；期间计数器暂停。',
        },
      },
      B: {
        key: 'B',
        title: '绕楼后无障碍入口',
        hint: '走楼侧通道，接回小区路，不求助',
        extraMin: 10,
        waitMin: 0,
        detourM: 600,
        help: 0,
        extraClicks: 0,
        resolvedBy: 'detour_building',
        costLabels: [
          { text: '+600m', warn: false },
          { text: '+10 分钟', warn: false },
        ],
        deltas: ['绕路 +600m', '行程 +10′'],
      },
    },
    cg: {
      asset: 'cg-f2-unit-door.jpg',
      placeholder: false,
      ariaLabel: '单元门口的三级台阶与窄坡道',
      lines: [
        '“门就在眼前。三级台阶，十二分钟，等一块临时坡道。”',
        '“不是轮椅过不去，是这里还没有坡道。”',
      ],
      dialog: true,
      timing: 'afterWait',
      triggerChoice: 'A',
      skipAnnounce: '在台阶前等待物业。可随时按空格、Esc 或点击跳过。',
      missionDetail:
        '正在播放单元门 CG：看完或跳过后，会从台阶下方继续，前往小区正门路缘 F2。可点击或按空格 / Esc 跳过；期间计数器暂停。',
    },
    mission: {
      travel:
        '你坐轮椅从单元门口出发，要去地铁站台。先跟着橙黄虚线和箭头走到单元门台阶前；靠近后会自动弹出处理选项，也可按 E / 空格打开。',
      near: '你坐轮椅从单元门口出发，要去地铁站台。现在已到单元门台阶前：按 E / 空格 / Enter 打开选择面板。',
      panelOutcome:
        '选 A 会先播放等待跳切卡和单元门 CG，再从台阶下方继续；选 B 会淡出转到楼侧通道，之后走侧门路线 F6 → F3 → F5。',
      panelAnnounce:
        'F1 单元门台阶，三级台阶无坡道。A 等物业送临时坡道：等待 12 分钟，求助 1 次。B 绕楼后无障碍入口：加 600 米，加 10 分钟。',
      closeAnnounce: '已关闭面板，台阶仍未解决',
    },
    settlementStory: {
      A: '单元门有 3 级台阶且没有坡道：等物业送临时坡道 12 分钟，求助 1 次。',
      B: '单元门有 3 级台阶且没有坡道：只能绕楼走无障碍入口，多走 600 米、多花 10 分钟。',
    },
    resolvedText: {
      A: { markerLabel: '', toast: '已从台阶下方继续 · 目标：小区正门路缘' },
      B: { markerLabel: '', toast: '从楼侧通道出来 · 目标：侧门天桥' },
    },
    resolveEffects: {
      A: [],
      B: [],
    },
    transitions: {
      A: {
        kind: 'afterCg',
        target: 'F2',
        guideId: 'GUIDE_TO_F2',
        route: 'A',
        landing: { x: 1130, y: 700 },
        facing: 'front',
        openSteps: true,
        hideOwnMarker: true,
        toast: '已从台阶下方继续 · 目标：小区正门路缘',
        endAnnounce:
          '等待结束，已从台阶下方继续。行程 {time} 分钟，绕路 {detour} 米，等待 {wait} 分钟，求助 {help} 次。',
      },
      B: {
        kind: 'fade',
        target: 'F6',
        guideId: 'GUIDE_TO_F6',
        route: 'B',
        landing: { x: 960, y: 835 },
        facing: 'right',
        openSteps: true,
        hideOwnMarker: true,
        markOwnResolved: false,
        preAnnounce: '绕楼后无障碍入口：绕路 600 米，行程加 10 分钟。',
        toast: '从楼侧通道出来 · 目标：侧门天桥',
        missionDetail:
          '正在绕楼前往侧门通道：行程已 +10 分钟、绕路 +600 米。接回小区路后，从侧门天桥 F6 继续，之后去 B 口坡道 F3 与站厅升降平台 F5。',
        endAnnounce:
          '已从楼侧通道出来，接回小区路。行程 {time} 分钟，绕路 {detour} 米，等待 {wait} 分钟，求助 {help} 次。',
      },
    },
  },
  F2: {
    id: 'F2',
    name: '小区正门缘石坡道',
    sub: '路缘高差 · 没有坡口',
    lead: '路缘没有坡口。你可以：',
    promptVerb: '查看路缘',
    goalLabel: '小区正门',
    viewGoal: '查看路缘',
    travelGoal: '前往小区正门',
    activeMarkerLabel: 'F2 · 正门路缘',
    routeStepLabel: 'F2 正门路缘',
    promptOffsetY: 98,
    anchor: { x: 1035, y: 659 },
    front: normalize({ x: 95, y: 41 }),
    markerLabelOffset: { x: 6, y: 46 },
    sourceIds: ['[法1] 第12条', '[标1] 3.1.2、3.1.3', '[法2] 缘石坡道坡口与车行道之间有高差'],
    options: {
      A: {
        key: 'A',
        title: '绕到下一个路口',
        hint: '沿人行道多走一段，从下一个坡口下路缘',
        extraMin: 6,
        waitMin: 0,
        detourM: 350,
        help: 0,
        extraClicks: 0,
        resolvedBy: 'detour',
      },
      B: {
        key: 'B',
        title: '请路人抬轮下路缘',
        hint: '路人搭把手把轮椅抬下路缘，路缘本身不改',
        extraMin: 0,
        waitMin: 3,
        detourM: 0,
        help: 1,
        extraClicks: 0,
        resolvedBy: 'helper',
      },
    },
    cg: {
      asset: 'cg-f4-curb-closeup.jpg',
      placeholder: false,
      ariaLabel: '小区正门路缘近景',
      lines: [
        '“小区正门就在前面，路缘这一级没有坡口。”',
        '“要么绕到下一个路口，要么请路过的人搭把手。”',
      ],
      dialog: false,
      timing: 'prePanel',
    },
    mission: {
      travel:
        '沿橙黄虚线和箭头穿过门前地砖，走到小区正门的缘石坡道。靠近路缘会自动弹出处理选项；处理完后继续沿指引前往地铁 A 口直梯。',
      near: '已到小区正门缘石前：按 E / 空格打开选择面板。',
      panelOutcome: '选 A 继续走正门路线去 A 口直梯；选 B 请路人协助，路缘仍保持没有坡口。',
    },
    settlementStory: {
      A: '小区正门路缘没有坡口：绕到下一个路口，多走 350 米、多花 6 分钟。',
      B: '小区正门路缘没有坡口：请路人抬轮下路缘，等 3 分钟、求助 1 次；路缘还是原样。',
    },
    resolvedText: {
      A: { markerLabel: 'F2 · 已绕下一个路口 · 路缘原样', toast: '已绕到下一个路口 · 路缘保持原样' },
      B: { markerLabel: 'F2 · 路人协助 · 路缘原样', toast: '路人帮忙抬轮下路缘 · 路缘仍未改造' },
    },
    resolveEffects: {
      A: [
        {
          kind: 'dashedPolyline',
          points: [
            { x: 1035, y: 659 },
            { x: 1100, y: 686 },
            { x: 1180, y: 706 },
          ],
          color: DEST_TEAL,
          alpha: 0.5,
          width: 3,
          dash: 8,
          gap: 9,
        },
      ],
      B: [{ kind: 'npc', label: '路人', x: 1082, y: 632, color: 0x759ebb }],
    },
    transitions: {
      A: { kind: 'advance', target: 'F4', guideId: 'GUIDE_TO_F4' },
      B: { kind: 'advance', target: 'F4', guideId: 'GUIDE_TO_F4' },
    },
  },
  F3: {
    id: 'F3',
    name: 'B 口共享单车堵坡道',
    sub: '单车挡住坡道与盲道',
    lead: '坡口被单车堵住了。你可以：',
    promptVerb: '查看坡道',
    goalLabel: 'B 口坡道',
    viewGoal: '查看坡道',
    travelGoal: '前往 B 口坡道',
    activeMarkerLabel: 'F3 · 单车堵坡道',
    routeStepLabel: 'F3 B口坡道',
    promptOffsetY: 98,
    anchor: { x: 1490, y: 1045 },
    front: normalize({ x: -100, y: -30 }),
    markerLabelOffset: { x: 0, y: 46 },
    sourceIds: [
      '[法1] 第26、28条',
      '[报2] 鼓楼大街 B 口、雍和宫站',
      '[报4] 金科路站仅约 50cm',
      '[报7] 共享单车挤占坡道',
    ],
    options: {
      A: {
        key: 'A',
        title: '自己挪开占道单车',
        hint: '把堵在坡口的单车一辆辆挪到路侧',
        extraMin: 4,
        waitMin: 0,
        detourM: 0,
        help: 0,
        extraClicks: 1,
        resolvedBy: 'self',
        actionCard: {
          kicker: '清障操作 · 额外点击不计权重',
          title: '自己挪开占道单车',
          sub: '额外点击 1 次 · 行程 +4 分钟',
          button: '挪开单车（空格 / 点击 · 额外点击 +1）',
          foot: '需要额外点击 1 次 · 期间计数器暂停',
          showBar: false,
          announce: '自己挪开占道单车，需要额外点击一次，行程加 4 分钟。按空格或点击执行。',
          missionDetail:
            '正在挪开占道单车：按空格或点击完成额外点击，随后坡道清出，继续前往站厅升降平台。期间计数器暂停。',
        },
        stateUpdates: { bikesState: 'cleared', bikesMovedBy: 'self' },
      },
      B: {
        key: 'B',
        title: '请保安 / 店员挪车',
        hint: '请附近保安或店员帮忙清出坡道',
        extraMin: 0,
        waitMin: 3,
        detourM: 0,
        help: 1,
        extraClicks: 0,
        resolvedBy: 'staff',
        stateUpdates: { bikesState: 'cleared', bikesMovedBy: 'staff' },
      },
    },
    cg: {
      asset: 'cg-f5-bikes-closeup.jpg',
      placeholder: false,
      ariaLabel: 'B 口共享单车堵坡道近景',
      lines: [
        '“B 口的坡道和盲道，被几辆共享单车堵住了。”',
        '“自己挪开，或者请保安、店员来搭把手。”',
      ],
      dialog: false,
      timing: 'prePanel',
    },
    mission: {
      travel:
        '沿橙黄虚线和箭头顺着小区路前往地铁 B 口，处理被共享单车堵住的坡道口。清开单车后继续前往站厅升降平台 F5。',
      near: '已到 B 口坡道口，坡道和盲道被共享单车堵住：按 E / 空格打开选择面板。',
      panelOutcome: '两种选择都会清开坡道与盲道，之后前往站厅升降平台 F5。',
    },
    settlementStory: {
      A: 'B 口坡道和盲道被共享单车堵死：自己挪车花 4 分钟，额外点击 1 次。',
      B: 'B 口坡道和盲道被共享单车堵死：请保安/店员挪车，等 3 分钟、求助 1 次。',
    },
    resolvedText: {
      A: { markerLabel: 'F3 · 自己挪开 · 坡道清出', toast: '自己挪开了占道单车 · 坡道与盲道露出' },
      B: { markerLabel: 'F3 · 保安店员挪开 · 坡道清出', toast: '保安 / 店员挪走了单车 · 坡道与盲道露出' },
    },
    resolveEffects: {
      A: [
        { kind: 'setRampOpen' },
        { kind: 'setPropVisible', propId: 'f3-bikes', visible: false },
        { kind: 'setPropVisible', propId: 'f3-parked', visible: true },
        {
          kind: 'dashedPolyline',
          points: [
            { x: 1490, y: 1045 },
            { x: 1512, y: 985 },
            { x: 1545, y: 930 },
            { x: 1600, y: 902 },
          ],
          color: DEST_TEAL,
          alpha: 0.55,
          width: 3,
          dash: 8,
          gap: 9,
        },
      ],
      B: [
        { kind: 'setRampOpen' },
        { kind: 'setPropVisible', propId: 'f3-bikes', visible: false },
        { kind: 'setPropVisible', propId: 'f3-parked', visible: true },
        { kind: 'npc', label: '保安 / 店员', x: 1432, y: 992, color: 0x5b8fb9 },
      ],
    },
    transitions: {
      A: { kind: 'advance', target: 'F5', guideId: 'GUIDE_TO_F5_FROM_F3' },
      B: { kind: 'advance', target: 'F5', guideId: 'GUIDE_TO_F5_FROM_F3' },
    },
  },
  F4: {
    id: 'F4',
    name: 'A 口直梯停运',
    sub: '直梯停运 · 台阶通道在旁',
    lead: 'A 口直梯贴着停运带。你可以：',
    promptVerb: '查看直梯',
    goalLabel: 'A 口直梯',
    viewGoal: '查看直梯',
    travelGoal: '前往 A 口直梯',
    activeMarkerLabel: 'F4 · A 口直梯停运',
    routeStepLabel: 'F4 A口直梯',
    promptOffsetY: 98,
    anchor: { x: 1712, y: 900 },
    front: normalize({ x: -75, y: 25 }),
    markerLabelOffset: { x: 0, y: 46 },
    sourceIds: [
      '[法1] 第25、42条',
      '[报2] 西直门 D 口无电梯、C 口隔西二环',
      '[报5] 水城路唯一电梯停运 1 个月',
      '[报6] 龙翔桥垂梯停运接驳',
    ],
    options: {
      A: {
        key: 'A',
        title: '按呼叫按钮等工作人员',
        hint: '工作人员来打开侧门通道，直梯仍停运',
        extraMin: 0,
        waitMin: 15,
        detourM: 0,
        help: 1,
        extraClicks: 0,
        resolvedBy: 'wait_staff',
      },
      B: {
        key: 'B',
        title: '换去 B 口（站前换路）',
        hint: '直接换到 B 口进站，不经过 F3，也不补算',
        extraMin: 7,
        waitMin: 0,
        detourM: 350,
        help: 0,
        extraClicks: 0,
        resolvedBy: 'switch_b',
      },
    },
    cg: {
      asset: 'cg-f6-subway-stairs.jpg',
      placeholder: false,
      ariaLabel: 'A 口直梯停运近景',
      lines: [
        '“A 口直梯贴着停运带，琥珀灯还亮着。”',
        '“等工作人员，还是换去 B 口？”',
      ],
      dialog: false,
      timing: 'prePanel',
    },
    mission: {
      travel:
        '继续沿橙黄虚线和箭头走到地铁 A 口的直梯亭。直梯正在停运：可以按呼叫按钮等工作人员，或直接换去 B 口进站。',
      near: '已到 A 口直梯亭前，直梯贴着停运带：按 E / 空格打开选择面板。',
      panelOutcome:
        '选 A 留在 A 口等工作人员；选 B 换去 B 口直接进站厅，不经过也不补算 F3，之后前往 F5 升降平台。',
    },
    settlementStory: {
      A: 'A 口直梯停运：等工作人员开侧门，等 15 分钟、求助 1 次；直梯仍停运。',
      B: 'A 口直梯停运：站前换去 B 口，多走 350 米、多花 7 分钟（不经过 F3）。',
    },
    resolvedText: {
      A: { markerLabel: 'F4 · 侧门已开 · 直梯仍停运', toast: '工作人员打开侧门通道 · 直梯仍停运' },
      B: { markerLabel: 'F4 · 已换 B 口 · 直梯仍停运', toast: '已换到 B 口，直接进站厅 · 不补算 F3' },
    },
    resolveEffects: {
      A: [
        { kind: 'setPropVisible', propId: 'f4-side-door', visible: true },
        { kind: 'npc', label: '工作人员', x: 1658, y: 886, color: 0x57aeb3 },
      ],
      B: [],
    },
    transitions: {
      A: { kind: 'advance', target: 'F5', guideId: 'GUIDE_TO_F5_FROM_F4' },
      B: {
        kind: 'fade',
        target: 'F5',
        guideId: 'GUIDE_TO_F5_FROM_F4B',
        landing: { x: 1680, y: 940 },
        facing: 'right',
        skipPoints: ['F3'],
        setsRouteSwitch: true,
        routeStepOverride: 'F4 换 B 口',
        toast: '已换到 B 口，直接进站厅 · 不补算 F3',
        missionDetail:
          '正在站前换到 B 口：绕路 +350 米、行程 +7 分钟，直接进入站厅，不经过也不补算 F3。接下来前往站厅升降平台 F5。',
      },
    },
  },
  F5: {
    id: 'F5',
    name: '站厅→站台升降平台停运',
    sub: '升降平台停用 · 站台另一端可绕行',
    lead: '升降平台停着。你可以：',
    promptVerb: '查看升降平台',
    goalLabel: '站厅升降平台',
    viewGoal: '查看升降平台',
    travelGoal: '前往站厅升降平台',
    activeMarkerLabel: 'F5 · 升降平台停运',
    routeStepLabel: 'F5 升降平台',
    promptOffsetY: 98,
    anchor: { x: 1810, y: 965 },
    front: normalize({ x: -1, y: -0.08 }),
    markerLabelOffset: { x: 0, y: 46 },
    sourceIds: [
      '[法1] 第25、42条',
      '[报3] 建国门站升降平台故障、北京西站故障一个多月',
      '[报4] 非自助电梯等 5–30 分钟、中山公园绕行 200m、世纪大道升降平台故障',
    ],
    options: {
      A: {
        key: 'A',
        title: '等工作人员启动备用升降平台',
        hint: '工作人员来开启备用平台，送你下到站台',
        extraMin: 0,
        waitMin: 20,
        detourM: 0,
        help: 1,
        extraClicks: 0,
        resolvedBy: 'wait_staff',
      },
      B: {
        key: 'B',
        title: '走到站台另一端',
        hint: '沿站台端部绕到另一头，从可用直梯下站台',
        extraMin: 10,
        waitMin: 0,
        detourM: 400,
        help: 0,
        extraClicks: 0,
        resolvedBy: 'other_end',
      },
    },
    cg: {
      asset: 'cg-f7-lift-stopped.jpg',
      placeholder: false,
      ariaLabel: '站厅升降平台停运',
      lines: [
        '“站厅到站台的升降平台停着。”',
        '“等工作人员启动备用平台，或走到站台另一端。”',
      ],
      dialog: false,
      timing: 'prePanel',
    },
    mission: {
      travel:
        '沿橙黄虚线和箭头走到站厅里的升降平台前。升降平台停运：可以等工作人员启动备用平台，或走到站台另一端；处理完就到达站台。',
      near: '已到站厅升降平台前，平台停运：按 E / 空格打开选择面板。',
      panelOutcome: '两种选择都会下到站台，随后显示本段结算。',
      afterSwitchTravel:
        '已换到 B 口直接进入站厅，不经过也不补算 F3。沿橙黄虚线和箭头走到站厅另一侧的升降平台前：A 等工作人员启动备用平台，B 走到站台另一端；处理后下到站台。',
    },
    settlementStory: {
      A: '站厅升降平台停运：等工作人员启动备用平台，等 20 分钟、求助 1 次。',
      B: '站厅升降平台停运：走到站台另一端，多走 400 米、多花 10 分钟。',
    },
    resolvedText: {
      A: { markerLabel: 'F5 · 备用平台已启动', toast: '工作人员启动备用升降平台 · 已下到站台' },
      B: { markerLabel: 'F5 · 已从另一端下站台', toast: '沿站台端部绕行 · 从另一端下到站台' },
    },
    resolveEffects: {
      A: [
        { kind: 'resolveProp', propId: 'prop-f5-lift' },
        { kind: 'npc', label: '工作人员', x: 1752, y: 932, color: 0x57aeb3 },
      ],
      B: [
        { kind: 'resolveProp', propId: 'prop-f5-lift' },
        {
          kind: 'dashedPolyline',
          points: [
            { x: 1810, y: 965 },
            { x: 1868, y: 986 },
            { x: 1902, y: 976 },
          ],
          color: DEST_TEAL,
          alpha: 0.55,
          width: 3,
          dash: 8,
          gap: 9,
        },
      ],
    },
    transitions: {
      A: {
        kind: 'finish',
        toast: '工作人员启动备用升降平台 · 已下到站台',
        announce: '工作人员启动备用升降平台，已下到站台。',
      },
      B: {
        kind: 'finish',
        toast: '沿站台端部绕行 · 从另一端下到站台',
        announce: '沿站台端部绕行，从另一端下到站台。',
      },
    },
  },
  F6: {
    id: 'F6',
    name: '侧门天桥 / 地下通道无坡道',
    sub: '只有台阶 · 没有坡道',
    lead: '天桥只有台阶。你可以：',
    promptVerb: '查看天桥',
    goalLabel: '侧门天桥',
    viewGoal: '查看天桥',
    travelGoal: '前往侧门天桥',
    activeMarkerLabel: 'F6 · 侧门天桥',
    routeStepLabel: 'F6 侧门天桥',
    promptOffsetY: 98,
    anchor: { x: 880, y: 925 },
    front: normalize({ x: 80, y: -90 }),
    markerLabelOffset: { x: -6, y: 46 },
    sourceIds: [
      '[法1] 第23条',
      '[报2] 蓟门桥 A 口出站后 27 级台阶、桥洞下 7/20 级台阶',
      '[报3] 天安门东 D 口无升降平台、需绕行',
    ],
    options: {
      A: {
        key: 'A',
        title: '绕地面斑马线',
        hint: '沿地面斑马线绕到 B 口，天桥保持原样',
        extraMin: 8,
        waitMin: 0,
        detourM: 500,
        help: 0,
        extraClicks: 0,
        resolvedBy: 'zebra',
      },
      B: {
        key: 'B',
        title: '请路人抬过天桥',
        hint: '请路人帮忙把轮椅抬过天桥台阶',
        extraMin: 0,
        waitMin: 5,
        detourM: 0,
        help: 1,
        extraClicks: 0,
        resolvedBy: 'help',
      },
    },
    cg: {
      asset: 'cg-f8-overpass-stairs.jpg',
      placeholder: false,
      ariaLabel: '侧门天桥台阶无坡道',
      lines: [
        '“侧门外的天桥只有台阶，没有坡道。”',
        '“绕地面斑马线，或者请路人抬一把。”',
      ],
      dialog: false,
      timing: 'prePanel',
    },
    mission: {
      travel:
        '你选了绕楼，从侧门通道接回小区路。沿橙黄虚线和箭头前往侧门天桥：前面只有台阶没有坡道，处理完还要经过 B 口坡道 F3，再去站厅升降平台 F5。',
      near: '已到侧门天桥前，只有台阶没有坡道：按 E / 空格打开选择面板。',
      panelOutcome: '选 A 绕斑马线时天桥保持原样；选 B 由路人协助抬过天桥。之后前往 B 口坡道 F3。',
    },
    settlementStory: {
      A: '侧门天桥只有台阶、没有坡道：绕地面斑马线，多走 500 米、多花 8 分钟。',
      B: '侧门天桥只有台阶、没有坡道：请路人抬过天桥，等 5 分钟、求助 1 次；天桥还是原样。',
    },
    resolvedText: {
      A: { markerLabel: 'F6 · 已绕斑马线 · 天桥原样', toast: '绕地面斑马线前往 B 口 · 天桥保持原样' },
      B: { markerLabel: 'F6 · 路人抬过桥 · 天桥原样', toast: '路人帮忙抬过天桥 · 天桥保持原样' },
    },
    resolveEffects: {
      A: [
        { kind: 'resolveProp', propId: 'prop-f6-overpass' },
        {
          kind: 'rotatedRects',
          rects: Array.from({ length: 5 }, (_, i) => ({
            cx: 1012 + i * 20,
            cy: 1008 + i * 9,
            w: 12,
            h: 58,
            angle: -0.42,
            color: 0xffffff,
            alpha: 0.82,
          })),
        },
        {
          kind: 'dashedPolyline',
          points: [
            { x: 880, y: 925 },
            { x: 1010, y: 1040 },
            { x: 1140, y: 1010 },
            { x: 1300, y: 990 },
          ],
          color: DEST_TEAL,
          alpha: 0.55,
          width: 3,
          dash: 8,
          gap: 9,
        },
      ],
      B: [
        { kind: 'resolveProp', propId: 'prop-f6-overpass' },
        { kind: 'npc', label: '路人', x: 958, y: 898, color: 0x759ebb },
      ],
    },
    transitions: {
      A: { kind: 'advance', target: 'F3', guideId: 'GUIDE_TO_F3' },
      B: { kind: 'advance', target: 'F3', guideId: 'GUIDE_TO_F3' },
    },
  },
};

export const level1: LevelConfig = {
  id: 'level1',
  documentTitle: '一平方米 · 第一关：家 → 地铁站',
  metaDescription: '《一平方米》第一关可走切片：从家到地铁站，看见城市里的无障碍摩擦点。',
  baseMinutes: 9,
  world: {
    width: 2560,
    height: 1440,
    spawn: SPAWN,
    platformPoly: [
      { x: 975, y: 464 },
      { x: 1140, y: 494 },
      { x: 1160, y: 540 },
      { x: 955, y: 512 },
    ],
    stepsPoly: [
      { x: 975, y: 468 },
      { x: 1135, y: 488 },
      { x: 1170, y: 520 },
      { x: 1320, y: 640 },
      { x: 1210, y: 695 },
      { x: 1090, y: 678 },
      { x: 875, y: 585 },
      { x: 920, y: 525 },
    ],
    roadPoly: [
      { x: 745, y: 572 },
      { x: 990, y: 705 },
      { x: 1240, y: 818 },
      { x: 1385, y: 882 },
      { x: 1367, y: 907 },
      { x: 1493, y: 846 },
      { x: 1654, y: 925 },
      { x: 1525, y: 1004 },
      { x: 1555, y: 1032 },
      { x: 1700, y: 1050 },
      { x: 1250, y: 1285 },
      { x: 282, y: 800 },
    ],
    sidewalkPoly: [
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
    ],
    blockers: [
      [
        { x: 1300, y: 585 },
        { x: 1410, y: 535 },
        { x: 1550, y: 580 },
        { x: 1555, y: 665 },
        { x: 1445, y: 725 },
        { x: 1315, y: 695 },
      ],
      [
        { x: 1595, y: 500 },
        { x: 1740, y: 415 },
        { x: 2000, y: 535 },
        { x: 1995, y: 805 },
        { x: 1840, y: 895 },
        { x: 1600, y: 800 },
      ],
      [
        { x: 905, y: 430 },
        { x: 962, y: 445 },
        { x: 952, y: 515 },
        { x: 915, y: 520 },
      ],
      [
        { x: 1880, y: 835 },
        { x: 1950, y: 835 },
        { x: 1950, y: 905 },
        { x: 1880, y: 905 },
      ],
    ],
    rampBlocker: [
      { x: 1350, y: 905 },
      { x: 1485, y: 830 },
      { x: 1670, y: 915 },
      { x: 1640, y: 970 },
      { x: 1570, y: 985 },
      { x: 1540, y: 1020 },
      { x: 1420, y: 975 },
    ],
    triggerRect: { x: 1664, y: 868, w: 96, h: 64 },
    guidePaths: {
      GUIDE_TO_F2: [
        { x: 1130, y: 700 },
        { x: 1080, y: 684 },
        { x: 1035, y: 659 },
      ],
      GUIDE_TO_F4: [
        { x: 1035, y: 659 },
        { x: 1150, y: 690 },
        { x: 1324, y: 708 },
        { x: 1428, y: 736 },
        { x: 1588, y: 812 },
        { x: 1626, y: 830 },
        { x: 1712, y: 900 },
      ],
      GUIDE_TO_F5_FROM_F4: [
        { x: 1712, y: 900 },
        { x: 1744, y: 905 },
        { x: 1790, y: 935 },
        { x: 1810, y: 965 },
      ],
      GUIDE_TO_F5_FROM_F4B: [
        { x: 1680, y: 940 },
        { x: 1750, y: 946 },
        { x: 1810, y: 965 },
      ],
      GUIDE_TO_F5_FROM_F3: [
        { x: 1490, y: 1045 },
        { x: 1512, y: 985 },
        { x: 1545, y: 930 },
        { x: 1600, y: 902 },
        { x: 1680, y: 920 },
        { x: 1755, y: 945 },
        { x: 1810, y: 965 },
      ],
      GUIDE_TO_F6: [
        { x: 960, y: 835 },
        { x: 956, y: 858 },
        { x: 918, y: 895 },
        { x: 880, y: 925 },
      ],
      GUIDE_TO_F3: [
        { x: 880, y: 925 },
        { x: 1100, y: 940 },
        { x: 1300, y: 955 },
        { x: 1400, y: 1010 },
        { x: 1490, y: 1045 },
      ],
      GUIDE_PATH: [
        { x: 1130, y: 700 },
        { x: 1200, y: 760 },
        { x: 1360, y: 850 },
        { x: 1430, y: 895 },
        { x: 1525, y: 930 },
        { x: 1630, y: 916 },
        { x: 1712, y: 900 },
      ],
    },
  },
  initialPoint: 'F1',
  pointOrder: ['F1', 'F2', 'F3', 'F4', 'F5', 'F6'],
  routes: {
    primary: { key: 'A', pointIds: ['F1', 'F2', 'F4', 'F5'] },
    alternate: { key: 'B', pointIds: ['F1', 'F6', 'F3', 'F5'] },
    destinationLabel: '站台',
    pendingHintHtml:
      '处理 F1 后确定路线：A 正门（F2 正门路缘 → F4 A口直梯 → F5 升降平台）或 B 绕楼（F6 侧门天桥 → F3 B口坡道 → F5 升降平台），终点站台',
    pendingAriaLabel: '本段路线：先处理 F1 单元门台阶，之后按选择走 A 正门或 B 绕楼路线到站台',
  },
  points,
  briefing: {
    kicker: '《一平方米》第一关 · 数字原型',
    title: '从家到地铁站',
    leadHtml: '你坐轮椅，独自出门去地铁站。这段路从<b>单元门口</b>开始，到<b>地铁站站台</b>结束。',
    tasksTitle: '你的任务',
    tasks: [
      '跟着橙黄虚线、头顶方向箭头和左上角「任务指引」，走到沿途的摩擦点。',
      '每个摩擦点有 A / B 两个办法：靠近会自动弹出面板，也可以按 E / 空格打开。',
      '一路处理完 4 个摩擦点，最后到达地铁站台，本段就完成了。',
    ],
    routeTitle: '这一路会怎么走',
    routeBullets: [
      '<b>F1 单元门台阶</b>：先决定怎么下台阶。<br/>A 正门路线：F2 正门路缘 → F4 A口直梯 → F5 升降平台；<br/>B 绕楼路线：F6 侧门天桥 → F3 B口坡道 → F5 升降平台。',
      '处理完 <b>F5 站厅升降平台</b>后，你就到达地铁站台，会看到「到达目的地」并查看本趟结算。',
    ],
    noteHtml:
      '<b>没有失败、没有倒计时。</b>每个选择只会改变四件事：行程时间、绕路里程、等待时间、求助次数。',
    missionDetail:
      '先看清楚这趟任务：你坐轮椅从单元门口出发，要去地铁站台。点击「开始出发」或按 Enter / 空格，开始这一段路。',
    startButton: '开始出发 · 去地铁站',
    continueButton: '继续这一段',
    announce: '任务说明：你坐轮椅从单元门口出发，要去地铁站台。看完后按 Enter 或空格开始出发。',
    startAnnounce: '出发。跟着橙黄虚线、箭头和左上角任务指引，先走到单元门台阶前。',
    continueAnnounce: '继续这一段。跟着橙黄虚线、箭头和左上角任务指引前进。',
  },
  arrival: {
    kicker: '抵达目的地',
    title: '地铁站台',
    text: '升降平台把你送到了站台。从家门口的单元门到地铁站台，这一趟走完了。',
    hint: '接下来看看这一趟多花了多少时间、卡在了哪里。',
    nextButton: '查看本趟结算',
    routeLinePrefix: '本次路线：',
    statsTemplate: '行程 {time} 分钟 · 绕路 {detour} 米 · 等待 {wait} 分钟 · 求助 {help} 次',
    announceTemplate: '已到达目的地：{title}。本次路线：{labels}。按 Enter 或空格查看本趟结算。',
  },
  settlement: {
    kicker: '任务完成 · 这一趟走完了',
    titleTemplate: '这一趟，你用了 {time} 分钟',
    leadTemplate:
      '如果一路无障碍，这段路只要 {base} 分钟；这一趟，你多花了 <strong>{extra} 分钟</strong>。',
    stats: [
      { label: '行程时间', valueTemplate: '{time} 分钟' },
      { label: '绕路里程', valueTemplate: '{detour} 米' },
      { label: '等待时间', valueTemplate: '{wait} 分钟' },
      { label: '求助次数', valueTemplate: '{help} 次' },
    ],
    storySubhead: '这一路，卡在哪',
    quoteTemplate:
      '不是轮椅走得慢，是这一路上的台阶、坡口、坡道和停运设备，把同一段路拉长了 {extra} 分钟。<br/>对轮椅使用者来说，这不是偶然，而是每天出门都要面对的一段路。',
    note: '站台之后的路，这里还没做到。',
    footer: '这一段走完了 · 谢谢你走这一段',
    endButton: '完成 · 返回标题',
    announceTemplate:
      '任务完成，已到达 {title}。这一趟用了 {time} 分钟，比无障碍直达多花 {extra} 分钟，绕路 {detour} 米，等待 {wait} 分钟，求助 {help} 次，共经过 {count} 个摩擦点。',
  },
  copy: {
    finalDestination: '最终目的地：地铁站台',
    loadingDetail: '正在加载场景…',
    briefingDetail:
      '先看清楚这趟任务：你坐轮椅从单元门口出发，要去地铁站台。点击「开始出发」或按 Enter / 空格，开始这一段路。',
    arrivalDetail:
      '已到达最终目的地：地铁站台。这一段走完了；点击「查看本趟结算」或按 Enter / 空格，看看这一趟多花了多少时间、卡在了哪里。',
    settlementDetail:
      '任务完成：你已到达地铁站台。这一页记录了这一趟多花的时间，以及一路上让你停下来、绕路或求助的地方。',
    finishingDetail: '升降平台已处理好，正在下到站台……马上到达最终目的地「地铁站台」。',
    goalBriefing: '准备出发 · 去地铁站台',
    goalArrival: '已到达地铁站台',
    goalSettlement: '任务完成 · 已到达地铁站台',
    goalFinishing: '进入站台',
    transitionDefaultDetail: '正在转场…',
    advanceAnnounceTemplate:
      '{toast}。当前行程 {time} 分钟，绕路 {detour} 米，等待 {wait} 分钟，求助 {help} 次。',
  },
  scene: {
    backgroundAsset: 'level1-bg-2x1.jpg',
    fallbackBackground: {
      background: '#FAF5E3',
      polygons: [
        {
          points: [
            { x: 282, y: 800 },
            { x: 1302, y: 315 },
            { x: 2270, y: 800 },
            { x: 1250, y: 1335 },
          ],
          fill: '#465770',
        },
        {
          points: [
            { x: 302, y: 800 },
            { x: 1302, y: 337 },
            { x: 2250, y: 800 },
            { x: 1250, y: 1313 },
          ],
          fill: '#C5B097',
          stroke: '#182C47',
          width: 4,
        },
        {
          points: [
            { x: 800, y: 520 },
            { x: 1260, y: 545 },
            { x: 1600, y: 800 },
            { x: 1830, y: 1022 },
            { x: 1680, y: 982 },
            { x: 1525, y: 1004 },
            { x: 1367, y: 907 },
            { x: 1250, y: 795 },
            { x: 900, y: 605 },
          ],
          fill: '#FBE9D1',
          stroke: '#182C47',
          width: 3,
        },
        {
          points: [
            { x: 975, y: 464 },
            { x: 1140, y: 494 },
            { x: 1320, y: 640 },
            { x: 1210, y: 695 },
            { x: 1090, y: 678 },
            { x: 875, y: 585 },
          ],
          fill: '#EED8CA',
          stroke: '#182C47',
          width: 3,
        },
        {
          points: [
            { x: 1595, y: 500 },
            { x: 1740, y: 415 },
            { x: 2000, y: 535 },
            { x: 1995, y: 805 },
            { x: 1840, y: 895 },
            { x: 1600, y: 800 },
          ],
          fill: '#57AEB3',
          stroke: '#182C47',
          width: 4,
        },
      ],
      texts: [
        { text: '背景加载失败 · 简化画面', x: 1160, y: 200, size: 46, weight: 'bold', color: '#182C47' },
        { text: '仍可沿路径行走并完成本段', x: 1160, y: 248, size: 28, weight: '500', color: '#182C47' },
      ],
    },
    occluders: [
      {
        key: 'occ-bikes',
        baseY: 715,
        poly: [
          { x: 1295, y: 590 },
          { x: 1410, y: 530 },
          { x: 1558, y: 575 },
          { x: 1562, y: 665 },
          { x: 1450, y: 730 },
          { x: 1318, y: 700 },
        ],
      },
      {
        key: 'occ-elevator',
        baseY: 800,
        poly: [
          { x: 1575, y: 462 },
          { x: 1743, y: 390 },
          { x: 2013, y: 517 },
          { x: 1998, y: 805 },
          { x: 1840, y: 895 },
          { x: 1600, y: 800 },
          { x: 1590, y: 650 },
        ],
      },
      {
        key: 'occ-sign',
        baseY: 895,
        poly: [
          { x: 1872, y: 782 },
          { x: 1958, y: 778 },
          { x: 1962, y: 905 },
          { x: 1876, y: 905 },
        ],
      },
      {
        key: 'occ-boxes',
        baseY: 520,
        poly: [
          { x: 902, y: 428 },
          { x: 974, y: 442 },
          { x: 968, y: 522 },
          { x: 908, y: 520 },
        ],
      },
    ],
    props,
  },
  initialVisualState: {
    curbState: 'missing',
    bikesState: 'blocked',
    bikesMovedBy: null,
    aElevatorState: 'out_of_service',
    platformLiftState: 'out_of_service',
    bridgeState: 'stairs_only',
  },
  degradationLabels: {
    background: '背景',
    character: '角色',
    props: {
      'prop-f5-lift': '升降平台',
      'prop-f6-overpass': '天桥台阶',
    },
  },
  debugCompat: {
    initialChoiceKey: 'f1Choice',
    initialResolvedKey: 'f1Resolved',
    initialAutoOpenedKey: 'f1AutoOpened',
    routeSwitchedKey: 'f4SwitchedToB',
    skippedKey: 'f3Skipped',
  },
};

export default level1;
