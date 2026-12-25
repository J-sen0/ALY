// 「可操控等距切片」Phaser 场景：
// 背景整图 + 多边形可行走区域 + 角色（4 方向 2 帧精灵图：全部 A/B 行走帧交替）
// + 加减速与滑动碰撞 + 轻微跟随镜头 + F1–F6 锚点/路径提示/道具视觉状态。
import Phaser from 'phaser';
import type { Facing, MarkerState, WalkHost, WalkSceneApi, ScreenPoint } from './types';
import { POINT_GEO } from './frictions';
import {
  CAM_DEAD_W,
  CAM_DEAD_H,
  CAM_FOLLOW_RATE,
  EMPTY_PROXIMITY,
  MOVE_SPEED,
  SPAWN,
  VIEW_H,
  VIEW_W,
  WORLD_H,
  WORLD_W,
  canStand,
  clampCameraCenter,
  getPointProximity,
  type ChoiceKey,
  type FrictionId,
  type Point,
} from './world';

const ART_BASE = `${import.meta.env.BASE_URL}art/`;

const FONT_FAMILY =
  '"Noto Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif';

const DIRECTIONS: readonly Facing[] = ['front', 'back', 'left', 'right'];

// 角色精灵图：1680×1040，横向 2 帧（各 840×1040）。
// 锚点：A 帧 (420,1000)、B 帧 (1260,1000) → 两帧的帧内局部锚点均为 (420,1000)。
// 成品 PNG 已是透明底并烘焙约 10–12px 轮廓（缩放 0.154 后约 2px），无需运行时去底/描边。
const CHAR_FRAME_W = 840;
const CHAR_FRAME_H = 1040;
const CHAR_ANCHOR_X = 420;
const CHAR_ANCHOR_Y = 1000;
const CHAR_SCALE = 0.154; // 约 960px 角色高 → 场景内约 152px（四方向统一）
const CHAR_WALK_FPS = 9; // 行走 A/B 帧交替（约 8–10fps）

// 移动手感
const ACCEL_TIME = 0.12; // 起步加速 0.12s（要求 0.1–0.15s）
const DECEL_TIME = 0.14; // 停步减速 0.14s（要求 0.1–0.15s）
const MAX_SUBSTEP = 4; // 每子步最大位移（px），低帧率下不穿透 24×16 脚底盒
const MAX_FRAME_DT = 0.1; // 单帧最大时间步（卡顿/切后台回来不瞬移）
const GUIDE_FADE_MOVE = 120; // 玩家移动超过该距离后，路径提示降到低透明度并持续保留
const GUIDE_DIM_ALPHA = 0.3;
const GUIDE_LOOKAHEAD = 96; // 方向箭头沿路线向前看的距离
const GUIDE_ARROW_HIDE_RADIUS = 66; // 距目标锚点足够近时隐藏箭头（此时已出现交互提示）
const SLIDE_ANGLES_DEG = [15, 30, 45, 60, 75, 85] as const; // 斜向撞墙时由近到远探测可滑动的切向角

const AMBER = 0xffc42f;
const GUIDE_ORANGE = 0xfaa41a;
const DEST_TEAL = 0x57aeb3;
const INK = 0x182c47;
const PAPER = 0xfff8ea;

// F5 升降平台道具（public/art/prop-f5-lift-platform.png）：
// 2560×1440 透明底「已处理态」底图（平台降下、入口敞开、指示灯熄灭）；
// 锚点为平台板前角 (1282,1144)，缩放 0.24（平台板宽约 226px ≈ 2.0m）。
const F5_PROP_KEY = 'prop-f5-lift';
const F5_PROP_SRC_W = 2560;
const F5_PROP_SRC_H = 1440;
const F5_PROP_ANCHOR_X = 1282;
const F5_PROP_ANCHOR_Y = 1144;
const F5_PROP_SCALE = 0.24;
const F5_PROP_POS = { x: 1862, y: 936 } as const;
const F5_PROP_DEPTH = 945;
// 未处理态引擎矢量叠加（源图 2560×1440 像素坐标，按锚点 / 缩放换算到道具局部坐标）
const F5_ENTRANCE_A = { x: 808, y: 885 } as const; // 入口栏杆立柱底部（左）
const F5_ENTRANCE_B = { x: 1296, y: 1112 } as const; // 入口栏杆立柱底部（前）
const F5_LAMP = { x: 1657, y: 290, r: 23 } as const; // 指示灯圆心 / 半径
const F5_FENCE_H = 160 * F5_PROP_SCALE; // 入口围栏显示高度（源 160px）

function f5Local(sx: number, sy: number): Point {
  return {
    x: (sx - F5_PROP_ANCHOR_X) * F5_PROP_SCALE,
    y: (sy - F5_PROP_ANCHOR_Y) * F5_PROP_SCALE,
  };
}

// F6 天桥台阶道具（public/art/prop-f6-overpass-stairs.png）：
// 2560×1440 透明底「已处理态」底图（台阶口敞开），实测 9 级台阶；
// 锚点为最下一级台阶前缘中点 (1034,1168)，缩放 0.28。
// 已知偏差：扶手在左侧侧墙（原单要求右侧）、主体偏大（结构 bbox 约 1096×1209px）。
const F6_PROP_KEY = 'prop-f6-overpass';
const F6_PROP_SRC_W = 2560;
const F6_PROP_SRC_H = 1440;
const F6_PROP_ANCHOR_X = 1034;
const F6_PROP_ANCHOR_Y = 1168;
const F6_PROP_SCALE = 0.28;
const F6_PROP_POS = { x: 806, y: 886 } as const;
// B 路线落点 SIDE_EXIT(960,835) 在道具右墙图像范围内，depth 需低于 835 才能让角色在落点/进近段完整可见；
// 角色走到 y<828 的道具后方时仍会被道具遮挡。
const F6_PROP_DEPTH = 828;
// 接近道具到该距离内才懒加载两张 2560×1440 道具底图，避免首屏预加载约 3MB。
const PROP_LAZY_RADIUS = 300;
// 未处理态引擎矢量叠加（源图 2560×1440 像素坐标，按锚点 / 缩放换算到道具局部坐标）
const F6_ENTRANCE_L = { x: 847, y: 1091 } as const; // 最下一级台阶前缘左端
const F6_ENTRANCE_R = { x: 1222, y: 1244 } as const; // 最下一级台阶前缘右端
const F6_LAMP = { x: 1038, y: 476, r: 26 } as const; // 台阶口上方檐口琥珀灯
const F6_BARRIER_H = 165 * F6_PROP_SCALE; // 台阶口围挡显示高度（源 165px）

function f6Local(sx: number, sy: number): Point {
  return {
    x: (sx - F6_PROP_ANCHOR_X) * F6_PROP_SCALE,
    y: (sy - F6_PROP_ANCHOR_Y) * F6_PROP_SCALE,
  };
}

interface Hub {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

/** 各方向车轮毂位置（840 宽 A 帧内源坐标 → 相对锚点、缩放后像素）：用于引擎轮辐旋转叠加 */
const SPOKE_HUBS: Record<Facing, readonly Hub[]> = {
  front: [
    { x: (255 - CHAR_ANCHOR_X) * CHAR_SCALE, y: (770 - CHAR_ANCHOR_Y) * CHAR_SCALE, rx: 35, ry: 35 },
    { x: (622 - CHAR_ANCHOR_X) * CHAR_SCALE, y: (770 - CHAR_ANCHOR_Y) * CHAR_SCALE, rx: 35, ry: 35 },
  ],
  back: [
    { x: (227 - CHAR_ANCHOR_X) * CHAR_SCALE, y: (787 - CHAR_ANCHOR_Y) * CHAR_SCALE, rx: 8, ry: 33 },
    { x: (633 - CHAR_ANCHOR_X) * CHAR_SCALE, y: (787 - CHAR_ANCHOR_Y) * CHAR_SCALE, rx: 8, ry: 33 },
  ],
  left: [
    { x: (620 - CHAR_ANCHOR_X) * CHAR_SCALE, y: (787 - CHAR_ANCHOR_Y) * CHAR_SCALE, rx: 35, ry: 35 },
    { x: (309 - CHAR_ANCHOR_X) * CHAR_SCALE, y: (923 - CHAR_ANCHOR_Y) * CHAR_SCALE, rx: 9, ry: 9 },
  ],
  right: [
    { x: (220 - CHAR_ANCHOR_X) * CHAR_SCALE, y: (787 - CHAR_ANCHOR_Y) * CHAR_SCALE, rx: 35, ry: 35 },
    { x: (531 - CHAR_ANCHOR_X) * CHAR_SCALE, y: (923 - CHAR_ANCHOR_Y) * CHAR_SCALE, rx: 9, ry: 9 },
  ],
};

interface Occluder {
  key: string;
  poly: readonly Point[];
  baseY: number;
}

/**
 * 场景道具遮挡层：从背景整图裁出道具像素作为前景层，按道具底边 y 排序。
 * 角色 depth = 玩家锚点 y；角色走到道具后方（y 更小）会被道具遮住，走到前方则盖住道具。
 */
const OCCLUDERS: readonly Occluder[] = [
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
];

/** 各摩擦点标签相对锚点的位置（避开角色与遮挡） */
const MARKER_LABEL_OFFSET: Record<FrictionId, Point> = {
  F1: { x: 0, y: 40 },
  F2: { x: 6, y: 46 },
  F3: { x: 0, y: 46 },
  F4: { x: 0, y: 46 },
  F5: { x: 0, y: 46 },
  F6: { x: -6, y: 46 },
};

interface MarkerView {
  ringRoot: Phaser.GameObjects.Container;
  ring: Phaser.GameObjects.Ellipse;
  chipRoot: Phaser.GameObjects.Container;
  chip: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  tween?: Phaser.Tweens.Tween;
  state: MarkerState;
  /** 标签未夹取前的世界坐标（每帧从基准位置重新夹到视口内，避免漂移） */
  baseX: number;
  baseY: number;
  shown: boolean;
}

export class WalkScene extends Phaser.Scene implements WalkSceneApi {
  private readonly host: WalkHost;

  private player: Point = { x: SPAWN.x, y: SPAWN.y };
  private facing: Facing = 'front';
  private vx = 0;
  private vy = 0;
  private stepsOpen = false;
  private rampOpen = false;
  private activeTarget: { pointId: FrictionId; anchor: Point; front: Point } | null = null;
  private reportedProx = false;

  private camCenter: Point = { x: SPAWN.x, y: SPAWN.y };
  private t = 0;
  private wheelAngle = 0;
  private walkFrameTime = 0;
  private charDir: Facing = 'front';
  private charFrame = 0;

  private loadFailed: string[] = [];
  private guidePoints: readonly Point[] = [];
  private guideFadeDist = 0;
  private guideFading = false;
  private guideActive = false;

  private charRoot!: Phaser.GameObjects.Container;
  private charSprite!: Phaser.GameObjects.Image;
  private spokes!: Phaser.GameObjects.Graphics;
  private guideGfx!: Phaser.GameObjects.Graphics;
  private guideArrow!: Phaser.GameObjects.Container;
  private decalGfx!: Phaser.GameObjects.Graphics;
  private markers = new Map<FrictionId, MarkerView>();
  private f3Bikes?: Phaser.GameObjects.Container;
  private f3Parked?: Phaser.GameObjects.Container;
  private f4SideDoorGfx?: Phaser.GameObjects.Graphics;
  private npcCue?: Phaser.GameObjects.Container;
  private npcLabel?: Phaser.GameObjects.Text;
  private f5Lift?: Phaser.GameObjects.Container;
  private f5Overlay?: Phaser.GameObjects.Container;
  private f5FallbackGfx?: Phaser.GameObjects.Graphics;
  private f6Bridge?: Phaser.GameObjects.Container;
  private f6Overlay?: Phaser.GameObjects.Container;
  private f6FallbackGfx?: Phaser.GameObjects.Graphics;
  private f5Label?: Phaser.GameObjects.Text;
  private f6Label?: Phaser.GameObjects.Text;
  private f5Resolved = false;
  private f6Resolved = false;
  private requestedPropKeys = new Set<string>();
  private sceneReady = false;
  private labelBases = new WeakMap<Phaser.GameObjects.Text, Point>();

  constructor(host: WalkHost) {
    super('WalkScene');
    this.host = host;
  }

  preload(): void {
    this.load.on('progress', (value: number) => {
      this.host.onLoadProgress(value);
    });
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      this.loadFailed.push(file.key);
      if (this.sceneReady) this.host.onLoadDegraded([...new Set(this.loadFailed)]);
    });
    this.load.on('filecomplete', (key: string) => {
      if (key === F5_PROP_KEY) this.attachF5Prop();
      else if (key === F6_PROP_KEY) this.attachF6Prop();
    });

    this.load.image('walk-bg', `${ART_BASE}level1-bg-2x1.jpg`);
    // F5/F6 两张 2560×1440 道具底图改为运行时接近再加载（见 updateLazyProps），不走首屏预加载
    // 1680×1040 精灵图：按 840×1040 切 2 帧（索引 0 = A 帧，1 = B 帧）
    for (const dir of DIRECTIONS) {
      this.load.spritesheet(`hero-${dir}`, `${ART_BASE}hero-${dir}-2f.png`, {
        frameWidth: CHAR_FRAME_W,
        frameHeight: CHAR_FRAME_H,
      });
    }
  }

  create(): void {
    this.ensureFallbackTextures();

    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
    this.cameras.main.setBackgroundColor('#FAF5E3');

    // 背景整图（2560×1440，1:1 世界像素）
    this.add
      .image(0, 0, 'walk-bg')
      .setOrigin(0, 0)
      .setDisplaySize(WORLD_W, WORLD_H)
      .setDepth(0);

    this.createOccluders();
    this.decalGfx = this.add.graphics().setDepth(1);
    this.createGuide();
    this.createPointProps();
    this.createMarkers();
    this.createCharacter();

    this.placePlayer(SPAWN.x, SPAWN.y, 'front', true);
    this.sceneReady = true;
    if (this.loadFailed.length > 0) {
      this.host.onLoadDegraded([...new Set(this.loadFailed)]);
    }
    this.host.onSceneReady(this);
  }

  // ---------------------------------------------------------------------------
  // 资源失败降级（缺背景 / 缺角色时用简化画布继续可玩，并由控制层提示）
  // ---------------------------------------------------------------------------
  private ensureFallbackTextures(): void {
    const failed = new Set(this.loadFailed);
    if (!this.textures.exists('walk-bg')) {
      this.createFallbackBg();
      failed.add('walk-bg');
    }
    for (const dir of DIRECTIONS) {
      const key = `hero-${dir}`;
      if (!this.textures.exists(key)) {
        this.createFallbackHero(key);
        failed.add(key);
      }
    }
    this.loadFailed = [...failed];
  }

  private createFallbackBg(): void {
    const canvas = document.createElement('canvas');
    canvas.width = WORLD_W;
    canvas.height = WORLD_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FAF5E3';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    const fillPoly = (pts: Array<[number, number]>, fill: string, stroke?: string, width = 4): void => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;
        ctx.stroke();
      }
    };

    fillPoly(
      [
        [282, 800],
        [1302, 315],
        [2270, 800],
        [1250, 1335],
      ],
      '#465770',
    );
    fillPoly(
      [
        [302, 800],
        [1302, 337],
        [2250, 800],
        [1250, 1313],
      ],
      '#C5B097',
      '#182C47',
      4,
    );
    fillPoly(
      [
        [800, 520],
        [1260, 545],
        [1600, 800],
        [1830, 1022],
        [1680, 982],
        [1525, 1004],
        [1367, 907],
        [1250, 795],
        [900, 605],
      ],
      '#FBE9D1',
      '#182C47',
      3,
    );
    fillPoly(
      [
        [975, 464],
        [1140, 494],
        [1320, 640],
        [1210, 695],
        [1090, 678],
        [875, 585],
      ],
      '#EED8CA',
      '#182C47',
      3,
    );
    fillPoly(
      [
        [1595, 500],
        [1740, 415],
        [2000, 535],
        [1995, 805],
        [1840, 895],
        [1600, 800],
      ],
      '#57AEB3',
      '#182C47',
      4,
    );
    ctx.fillStyle = '#182C47';
    ctx.font = `bold 46px ${FONT_FAMILY}`;
    ctx.fillText('背景加载失败 · 简化画面', 1160, 200);
    ctx.font = `500 28px ${FONT_FAMILY}`;
    ctx.fillText('仍可沿路径行走并完成本段', 1160, 248);

    this.textures.addCanvas('walk-bg', canvas);
  }

  private createFallbackHero(key: string): void {
    const canvas = document.createElement('canvas');
    canvas.width = CHAR_FRAME_W * 2;
    canvas.height = CHAR_FRAME_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    for (let frame = 0; frame < 2; frame++) {
      ctx.save();
      ctx.translate(frame * CHAR_FRAME_W, 0);
      ctx.fillStyle = 'rgba(24, 44, 71, 0.22)';
      ctx.beginPath();
      ctx.ellipse(420, 1000, 230, 52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#212F3B';
      ctx.lineWidth = 38;
      ctx.beginPath();
      ctx.arc(420, 770, 165, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#223440';
      ctx.beginPath();
      ctx.arc(268, 938, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#759EBB';
      ctx.beginPath();
      ctx.roundRect(335, 500, 170, 250, 46);
      ctx.fill();
      ctx.fillStyle = '#FDD7C2';
      ctx.beginPath();
      ctx.arc(420, 410, 72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#212E3C';
      ctx.beginPath();
      ctx.arc(420, 392, 74, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    const tex = this.textures.addCanvas(key, canvas);
    if (!tex) return;
    tex.add(0, 0, 0, 0, CHAR_FRAME_W, CHAR_FRAME_H);
    tex.add(1, 0, CHAR_FRAME_W, 0, CHAR_FRAME_W, CHAR_FRAME_H);
  }

  private createOccluders(): void {
    let src: CanvasImageSource;
    try {
      src = this.textures.get('walk-bg').getSourceImage() as CanvasImageSource;
    } catch {
      return;
    }
    for (const occ of OCCLUDERS) {
      const xs = occ.poly.map((p) => p.x);
      const ys = occ.poly.map((p) => p.y);
      const minX = Math.max(0, Math.floor(Math.min(...xs)));
      const minY = Math.max(0, Math.floor(Math.min(...ys)));
      const maxX = Math.min(WORLD_W, Math.ceil(Math.max(...xs)));
      const maxY = Math.min(WORLD_H, Math.ceil(Math.max(...ys)));
      const w = maxX - minX;
      const h = maxY - minY;
      if (w <= 0 || h <= 0) continue;

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.beginPath();
      occ.poly.forEach((p, i) => {
        const px = p.x - minX;
        const py = p.y - minY;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(src, minX, minY, w, h, 0, 0, w, h);

      if (this.textures.exists(occ.key)) this.textures.remove(occ.key);
      this.textures.addCanvas(occ.key, canvas);
      this.add.image(minX, minY, occ.key).setOrigin(0, 0).setDepth(occ.baseY);
    }
  }

  // ---------------------------------------------------------------------------
  // 场景对象：引导线 / 点位标记 / 道具视觉状态
  // ---------------------------------------------------------------------------
  private createGuide(): void {
    this.guideGfx = this.add.graphics().setDepth(1);
    this.guideGfx.setVisible(false);

    // 跟随角色的方向箭头：始终指向路线前方或当前目标，虚线变淡后仍持续指引
    const arrow = this.add.container(0, 0).setDepth(1390).setVisible(false);
    const glow = this.add.ellipse(0, 0, 46, 28, GUIDE_ORANGE, 0.24);
    const arrowG = this.add.graphics();
    arrowG.fillStyle(GUIDE_ORANGE, 0.98);
    arrowG.lineStyle(2.5, INK, 0.95);
    arrowG.beginPath();
    arrowG.moveTo(18, 0);
    arrowG.lineTo(-10, 11);
    arrowG.lineTo(-2, 0);
    arrowG.lineTo(-10, -11);
    arrowG.closePath();
    arrowG.fillPath();
    arrowG.strokePath();
    arrow.add([glow, arrowG]);
    this.guideArrow = arrow;
  }

  private createMarkers(): void {
    const ids: FrictionId[] = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6'];
    for (const id of ids) {
      const geo = POINT_GEO[id];
      const ringRoot = this.add.container(geo.anchor.x, geo.anchor.y).setDepth(3);
      const ring = this.add.ellipse(0, 6, 80, 44, GUIDE_ORANGE, 0.2);
      ring.setStrokeStyle(3, GUIDE_ORANGE, 0.95);
      ringRoot.add(ring);

      const off = MARKER_LABEL_OFFSET[id];
      const baseX = geo.anchor.x + off.x;
      const baseY = geo.anchor.y + off.y;
      const chipRoot = this.add.container(baseX, baseY).setDepth(1400);
      const chip = this.add.graphics();
      const label = this.add
        .text(0, 0, '', {
          fontFamily: FONT_FAMILY,
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#182c47',
        })
        .setOrigin(0.5, 0.5);
      chipRoot.add([chip, label]);

      ringRoot.setVisible(false);
      chipRoot.setVisible(false);
      this.markers.set(id, { ringRoot, ring, chipRoot, chip, label, state: 'hidden', baseX, baseY, shown: false });
    }
  }

  private reshapeMarkerChip(view: MarkerView, active: boolean): void {
    const w = Math.max(84, Math.ceil(view.label.width) + 24);
    const h = 30;
    view.chip.clear();
    view.chip.fillStyle(active ? AMBER : PAPER, active ? 1 : 0.97);
    view.chip.fillRoundedRect(-w / 2, -h / 2, w, h, 9);
    view.chip.lineStyle(2.5, active ? INK : DEST_TEAL, 1);
    view.chip.strokeRoundedRect(-w / 2, -h / 2, w, h, 9);
    view.label.setColor(active ? '#182c47' : '#1d4455');
  }

  private createPointProps(): void {
    // F3：坡口上 3 辆占道矢量单车（与背景 3 辆合计 6 辆，堵住坡道与盲道）
    const bikes = this.add.container(0, 0).setDepth(966);
    const bikeSpecs: Array<[number, number, number, number]> = [
      [1455, 930, 0xffb832, 1.05],
      [1512, 902, 0x4fb2ee, 0.98],
      [1568, 938, 0xff8a1f, 1.02],
    ];
    for (const [x, y, color, scale] of bikeSpecs) {
      this.drawBike(bikes, x, y, color, scale);
    }
    this.f3Bikes = bikes;

    // F3 清障后：2 辆停在路侧不挡道的位置
    const parked = this.add.container(0, 0).setDepth(920).setVisible(false);
    this.drawBike(parked, 1228, 906, 0xffb832, 0.82, 0.8);
    this.drawBike(parked, 1272, 922, 0x4fb2ee, 0.8, 0.8);
    this.f3Parked = parked;

    // F4：A 口直梯停运——门底斜纹维护带 + 琥珀灯（持续存在，不因解决而撤掉）
    const outage = this.add.graphics().setDepth(805);
    // 斜纹带
    outage.fillStyle(INK, 0.92);
    outage.fillPoints(
      [
        new Phaser.Geom.Point(1668, 812),
        new Phaser.Geom.Point(1768, 852),
        new Phaser.Geom.Point(1760, 876),
        new Phaser.Geom.Point(1660, 836),
      ],
      true,
    );
    outage.fillStyle(AMBER, 0.95);
    for (let i = 0; i < 6; i++) {
      const t = i / 6;
      const x1 = 1672 + t * 88;
      const y1 = 818 + t * 35;
      outage.fillPoints(
        [
          new Phaser.Geom.Point(x1, y1),
          new Phaser.Geom.Point(x1 + 7, y1 + 2.8),
          new Phaser.Geom.Point(x1 - 5, y1 + 27),
          new Phaser.Geom.Point(x1 - 12, y1 + 24),
        ],
        true,
      );
    }
    // 琥珀灯
    const glow = this.add.ellipse(1772, 772, 34, 34, AMBER, 0.32).setDepth(804);
    const lamp = this.add.ellipse(1772, 772, 15, 15, 0xffe08a, 1).setDepth(805);
    lamp.setStrokeStyle(2.5, INK, 1);
    if (!this.host.isReducedMotion()) {
      this.tweens.add({
        targets: glow,
        alpha: { from: 0.18, to: 0.55 },
        scaleX: { from: 0.9, to: 1.16 },
        scaleY: { from: 0.9, to: 1.16 },
        duration: 950,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // F4-A：侧门通道打开后的小提示（解决后显示）
    const sideDoor = this.add.graphics().setDepth(806).setVisible(false);
    sideDoor.lineStyle(4, DEST_TEAL, 0.85);
    sideDoor.lineBetween(1648, 878, 1612, 908);
    sideDoor.lineBetween(1612, 908, 1584, 942);
    this.f4SideDoorGfx = sideDoor;

    // F5：站厅升降平台（先显示矢量回退；接近道具时懒加载底图并叠加未处理态矢量层）
    const lift = this.add.container(F5_PROP_POS.x, F5_PROP_POS.y).setDepth(F5_PROP_DEPTH);
    const liftG = this.add.graphics();
    liftG.fillStyle(INK, 0.16);
    liftG.fillEllipse(0, 22, 56, 16);
    liftG.fillStyle(0x7fb7bd, 1);
    liftG.fillRoundedRect(-25, -32, 50, 56, 8);
    liftG.lineStyle(2.5, INK, 1);
    liftG.strokeRoundedRect(-25, -32, 50, 56, 8);
    liftG.fillStyle(0x3c7077, 1);
    liftG.fillRect(-17, -21, 15, 36);
    liftG.fillRect(2, -21, 15, 36);
    liftG.fillStyle(AMBER, 1);
    liftG.fillCircle(0, -26, 4.5);
    // 虚线占位边框
    liftG.lineStyle(1.5, INK, 0.45);
    for (let k = 0; k < 12; k++) {
      const a1 = (k / 12) * Math.PI * 2;
      const a2 = ((k + 0.55) / 12) * Math.PI * 2;
      liftG.beginPath();
      liftG.arc(0, -2, 37, a1, a2);
      liftG.strokePath();
    }
    lift.add(liftG);
    this.f5FallbackGfx = liftG;
    const liftLabel = this.add
      .text(0, 36, '升降平台', {
        fontFamily: FONT_FAMILY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#182c47',
        backgroundColor: '#FFF8EA',
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5, 0.5);
    lift.add(liftLabel);
    this.f5Lift = lift;
    this.f5Label = liftLabel;
    this.labelBases.set(liftLabel, { x: 0, y: 36 });
    if (this.textures.exists(F5_PROP_KEY)) this.attachF5Prop();

    // F6：侧门天桥/地下通道台阶（先显示矢量回退；接近道具时懒加载底图并叠加未处理态矢量层）
    const bridge = this.add.container(F6_PROP_POS.x, F6_PROP_POS.y).setDepth(F6_PROP_DEPTH);
    const bg = this.add.graphics();
    bg.fillStyle(INK, 0.16);
    bg.fillEllipse(0, 22, 78, 20);
    for (let i = 0; i < 3; i++) {
      bg.fillStyle(0xe9d6ba, 1);
      bg.fillRoundedRect(-30 + i * 11, 2 - i * 11, 42, 16, 3);
      bg.lineStyle(2, INK, 0.95);
      bg.strokeRoundedRect(-30 + i * 11, 2 - i * 11, 42, 16, 3);
    }
    bg.lineStyle(3, INK, 0.9);
    bg.lineBetween(26, -24, 26, 8);
    bg.lineBetween(26, -24, 0, -34);
    bg.lineBetween(0, -34, -26, -24);
    bg.lineBetween(-26, -24, -26, -8);
    // 虚线占位边框
    bg.lineStyle(1.5, INK, 0.45);
    for (let k = 0; k < 14; k++) {
      const a1 = (k / 14) * Math.PI * 2;
      const a2 = ((k + 0.55) / 14) * Math.PI * 2;
      bg.beginPath();
      bg.arc(0, -8, 42, a1, a2);
      bg.strokePath();
    }
    bridge.add(bg);
    this.f6FallbackGfx = bg;
    const bridgeLabel = this.add
      .text(0, 46, '天桥台阶', {
        fontFamily: FONT_FAMILY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#182c47',
        backgroundColor: '#FFF8EA',
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5, 0.5);
    bridge.add(bridgeLabel);
    this.f6Bridge = bridge;
    this.f6Label = bridgeLabel;
    this.labelBases.set(bridgeLabel, { x: 0, y: 46 });
    if (this.textures.exists(F6_PROP_KEY)) this.attachF6Prop();
  }

  /** 接近道具 300px 内才请求对应底图，避免首屏预加载两张 2560×1440 PNG */
  private updateLazyProps(): void {
    const r2 = PROP_LAZY_RADIUS * PROP_LAZY_RADIUS;
    const dx5 = this.player.x - F5_PROP_POS.x;
    const dy5 = this.player.y - F5_PROP_POS.y;
    if (dx5 * dx5 + dy5 * dy5 <= r2) {
      this.requestPropLoad(F5_PROP_KEY, 'prop-f5-lift-platform.png');
    }
    const dx6 = this.player.x - F6_PROP_POS.x;
    const dy6 = this.player.y - F6_PROP_POS.y;
    if (dx6 * dx6 + dy6 * dy6 <= r2) {
      this.requestPropLoad(F6_PROP_KEY, 'prop-f6-overpass-stairs.png');
    }
  }

  private requestPropLoad(key: string, filename: string): void {
    if (this.requestedPropKeys.has(key) || this.textures.exists(key)) return;
    this.requestedPropKeys.add(key);
    this.load.image(key, `${ART_BASE}${filename}`);
    if (!this.load.isLoading()) this.load.start();
  }

  /** 底图加载完成后替换矢量回退，并恢复未处理态矢量叠加（若已处理则保持隐藏） */
  private attachF5Prop(): void {
    if (!this.f5Lift || this.f5Overlay || !this.textures.exists(F5_PROP_KEY)) return;
    this.f5FallbackGfx?.destroy();
    this.f5FallbackGfx = undefined;
    const base = this.add
      .image(0, 0, F5_PROP_KEY)
      .setOrigin(F5_PROP_ANCHOR_X / F5_PROP_SRC_W, F5_PROP_ANCHOR_Y / F5_PROP_SRC_H)
      .setScale(F5_PROP_SCALE);
    const overlay = this.createF5LiftOverlay();
    if (this.f5Resolved) overlay.setVisible(false);
    this.f5Lift.addAt(base, 0);
    this.f5Lift.addAt(overlay, 1);
    this.f5Overlay = overlay;
  }

  private attachF6Prop(): void {
    if (!this.f6Bridge || this.f6Overlay || !this.textures.exists(F6_PROP_KEY)) return;
    this.f6FallbackGfx?.destroy();
    this.f6FallbackGfx = undefined;
    const base = this.add
      .image(0, 0, F6_PROP_KEY)
      .setOrigin(F6_PROP_ANCHOR_X / F6_PROP_SRC_W, F6_PROP_ANCHOR_Y / F6_PROP_SRC_H)
      .setScale(F6_PROP_SCALE);
    const overlay = this.createF6BridgeOverlay();
    if (this.f6Resolved) overlay.setVisible(false);
    this.f6Bridge.addAt(base, 0);
    this.f6Bridge.addAt(overlay, 1);
    this.f6Overlay = overlay;
  }

  /** F6 未处理态矢量叠加：台阶口两侧黄黑斜纹围挡 + 中间维护带 + 檐口琥珀灯（处理完成后整体隐藏） */
  private createF6BridgeOverlay(): Phaser.GameObjects.Container {
    const overlay = this.add.container(0, 0);
    const g = this.add.graphics();
    const left = f6Local(F6_ENTRANCE_L.x, F6_ENTRANCE_L.y);
    const right = f6Local(F6_ENTRANCE_R.x, F6_ENTRANCE_R.y);
    const vx = right.x - left.x;
    const vy = right.y - left.y;
    const at = (t: number): Point => ({ x: left.x + vx * t, y: left.y + vy * t });

    // 维护带：入口中部沿台阶前缘铺开（向台阶内侧偏移 12px）
    const bandA = at(0.24);
    const bandB = at(0.76);
    const bandInset = { x: 0.378 * 12, y: -0.926 * 12 };
    const bandA2 = { x: bandA.x + bandInset.x, y: bandA.y + bandInset.y };
    const bandB2 = { x: bandB.x + bandInset.x, y: bandB.y + bandInset.y };
    this.fillHazardQuad(g, bandA, bandB, bandB2, bandA2, AMBER, INK, 7);
    g.lineStyle(1.5, INK, 0.9);
    g.strokePoints(
      [
        new Phaser.Geom.Point(bandA.x, bandA.y),
        new Phaser.Geom.Point(bandB.x, bandB.y),
        new Phaser.Geom.Point(bandB2.x, bandB2.y),
        new Phaser.Geom.Point(bandA2.x, bandA2.y),
      ],
      true,
    );

    // 台阶口两侧各一块黄黑斜纹围挡
    const barrier = (t0: number, t1: number): void => {
      const a = at(t0);
      const b = at(t1);
      const ta = { x: a.x, y: a.y - F6_BARRIER_H };
      const tb = { x: b.x, y: b.y - F6_BARRIER_H };
      this.fillHazardQuad(g, a, b, tb, ta, AMBER, INK, 4);
      g.lineStyle(2.5, INK, 1);
      g.strokePoints(
        [
          new Phaser.Geom.Point(a.x, a.y),
          new Phaser.Geom.Point(b.x, b.y),
          new Phaser.Geom.Point(tb.x, tb.y),
          new Phaser.Geom.Point(ta.x, ta.y),
        ],
        true,
      );
      g.lineStyle(4, INK, 1);
      g.lineBetween(a.x, a.y + 1, a.x, ta.y - 6);
      g.lineBetween(b.x, b.y + 1, b.x, tb.y - 6);
      g.fillStyle(AMBER, 1);
      g.fillCircle(a.x, ta.y - 6, 2.4);
      g.fillCircle(b.x, tb.y - 6, 2.4);
    };
    barrier(0, 0.34);
    barrier(0.66, 1);

    // 台阶口上方檐口琥珀灯
    const lamp = f6Local(F6_LAMP.x, F6_LAMP.y);
    const lampR = F6_LAMP.r * F6_PROP_SCALE;
    g.fillStyle(AMBER, 0.32);
    g.fillCircle(lamp.x, lamp.y, lampR * 2.6);
    g.fillStyle(0xffc532, 1);
    g.fillCircle(lamp.x, lamp.y, lampR);
    g.lineStyle(1.8, INK, 1);
    g.strokeCircle(lamp.x, lamp.y, lampR);
    g.fillStyle(0xfff2b8, 0.75);
    g.fillCircle(lamp.x - lampR * 0.28, lamp.y - lampR * 0.28, lampR * 0.32);

    overlay.add(g);
    return overlay;
  }

  /** F5 未处理态矢量叠加：入口黄黑斜纹围栏 + 地面维护带 + 立柱琥珀灯（处理完成后整体隐藏） */
  private createF5LiftOverlay(): Phaser.GameObjects.Container {
    const overlay = this.add.container(0, 0);
    const g = this.add.graphics();

    const a = f5Local(F5_ENTRANCE_A.x, F5_ENTRANCE_A.y);
    const b = f5Local(F5_ENTRANCE_B.x, F5_ENTRANCE_B.y);

    // 入口边维护带：沿入口边缘向平台内侧铺的一条黄黑斜纹带
    const inward = { x: 0.4226 * 14, y: -0.9085 * 14 };
    const bandA = { x: a.x + inward.x, y: a.y + inward.y };
    const bandB = { x: b.x + inward.x, y: b.y + inward.y };
    this.fillHazardQuad(g, a, b, bandB, bandA, AMBER, INK, 8);
    g.lineStyle(1.5, INK, 0.9);
    g.strokePoints(
      [
        new Phaser.Geom.Point(a.x, a.y),
        new Phaser.Geom.Point(b.x, b.y),
        new Phaser.Geom.Point(bandB.x, bandB.y),
        new Phaser.Geom.Point(bandA.x, bandA.y),
      ],
      true,
    );

    // 入口围栏：拦住朝镜头的入口边，两端立柱落在 manifest 的入口端点
    const topA = { x: a.x, y: a.y - F5_FENCE_H };
    const topB = { x: b.x, y: b.y - F5_FENCE_H };
    this.fillHazardQuad(g, a, b, topB, topA, AMBER, INK, 9);
    g.lineStyle(2.5, INK, 1);
    g.strokePoints(
      [
        new Phaser.Geom.Point(a.x, a.y),
        new Phaser.Geom.Point(b.x, b.y),
        new Phaser.Geom.Point(topB.x, topB.y),
        new Phaser.Geom.Point(topA.x, topA.y),
      ],
      true,
    );
    g.lineStyle(4, INK, 1);
    g.lineBetween(a.x, a.y + 1, a.x, topA.y - 6);
    g.lineBetween(b.x, b.y + 1, b.x, topB.y - 6);
    g.fillStyle(AMBER, 1);
    g.fillCircle(a.x, topA.y - 6, 2.4);
    g.fillCircle(b.x, topB.y - 6, 2.4);

    // 立柱指示灯亮起（琥珀色）
    const lamp = f5Local(F5_LAMP.x, F5_LAMP.y);
    const lampR = F5_LAMP.r * F5_PROP_SCALE;
    g.fillStyle(AMBER, 0.32);
    g.fillCircle(lamp.x, lamp.y, lampR * 2.6);
    g.fillStyle(0xffc532, 1);
    g.fillCircle(lamp.x, lamp.y, lampR);
    g.lineStyle(1.8, INK, 1);
    g.strokeCircle(lamp.x, lamp.y, lampR);
    g.fillStyle(0xfff2b8, 0.75);
    g.fillCircle(lamp.x - lampR * 0.28, lamp.y - lampR * 0.28, lampR * 0.32);

    overlay.add(g);
    return overlay;
  }

  /** 在任意平行四边形内填充斜纹（p0→p1 为下边，p3→p2 为上边） */
  private fillHazardQuad(
    g: Phaser.GameObjects.Graphics,
    p0: Point,
    p1: Point,
    p2: Point,
    p3: Point,
    base: number,
    stripe: number,
    stripes: number,
  ): void {
    const map = (u: number, v: number): Phaser.Geom.Point => {
      const bx = p0.x + (p1.x - p0.x) * u;
      const by = p0.y + (p1.y - p0.y) * u;
      const tx = p3.x + (p2.x - p3.x) * u;
      const ty = p3.y + (p2.y - p3.y) * u;
      return new Phaser.Geom.Point(bx + (tx - bx) * v, by + (ty - by) * v);
    };

    g.fillStyle(base, 0.96);
    g.fillPoints([map(0, 0), map(1, 0), map(1, 1), map(0, 1)], true);

    // 参数空间 (u, v) 内按 u - shear·v 切出斜纹带，再映射回四边形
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

    g.fillStyle(stripe, 0.95);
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
      g.fillPoints(
        poly.map(([u, v]) => map(u, v)),
        true,
      );
    }
  }

  private drawBike(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    color: number,
    scale: number,
    alpha = 1,
  ): void {
    const g = this.add.graphics().setAlpha(alpha);
    g.fillStyle(INK, 0.14);
    g.fillEllipse(x, y + 18 * scale, 62 * scale, 12 * scale);
    g.lineStyle(3.2, INK, 0.95);
    const r = 14 * scale;
    g.strokeCircle(x - 18 * scale, y, r);
    g.strokeCircle(x + 18 * scale, y, r);
    g.lineStyle(3, color, 0.98);
    g.lineBetween(x - 18 * scale, y, x - 2 * scale, y - 16 * scale);
    g.lineBetween(x - 2 * scale, y - 16 * scale, x + 14 * scale, y - 2 * scale);
    g.lineBetween(x - 18 * scale, y, x + 2 * scale, y);
    g.lineBetween(x + 2 * scale, y, x + 18 * scale, y);
    g.lineBetween(x + 14 * scale, y - 2 * scale, x + 18 * scale, y);
    g.lineBetween(x - 2 * scale, y - 16 * scale, x + 4 * scale, y - 22 * scale);
    g.lineBetween(x + 4 * scale, y - 22 * scale, x + 11 * scale, y - 22 * scale);
    // 车筐
    g.fillStyle(color, 0.95);
    g.fillRoundedRect(x + 12 * scale, y - 24 * scale, 15 * scale, 11 * scale, 3);
    g.lineStyle(2, INK, 0.95);
    g.strokeRoundedRect(x + 12 * scale, y - 24 * scale, 15 * scale, 11 * scale, 3);
    parent.add(g);
  }

  private createCharacter(): void {
    this.charRoot = this.add.container(this.player.x, this.player.y);
    // 脚底接触阴影：硬边椭圆 + 更深一档的接触核心，落在轮椅中心正下方略偏右下（左上主光）
    const shadowOuter = this.add.ellipse(3, 1, 84, 21, INK, 0.2);
    const shadowCore = this.add.ellipse(2, 2, 50, 13, INK, 0.28);
    this.charSprite = this.add.image(0, 0, 'hero-front', 0);
    // 锚点：A 帧 (420,1000)、B 帧 (1260,1000) → 帧内局部锚点均为 (420,1000)
    this.charSprite.setOrigin(CHAR_ANCHOR_X / CHAR_FRAME_W, CHAR_ANCHOR_Y / CHAR_FRAME_H);
    this.charSprite.setScale(CHAR_SCALE);
    this.charDir = 'front';
    this.charFrame = 0;
    this.spokes = this.add.graphics();
    this.charRoot.add([shadowOuter, shadowCore, this.charSprite, this.spokes]);
    this.charRoot.setDepth(this.player.y + 0.01);
  }

  /** 切换方向/帧纹理（仅变化时重设） */
  private applyCharVisual(facing: Facing, frame: number): void {
    if (this.charDir === facing && this.charFrame === frame) return;
    this.charSprite.setTexture(`hero-${facing}`, frame);
    this.charDir = facing;
    this.charFrame = frame;
  }

  private drawDashedPolyline(
    g: Phaser.GameObjects.Graphics,
    pts: readonly Point[],
    width: number,
    color: number,
    alpha: number,
    dash: number,
    gap: number,
  ): void {
    g.lineStyle(width, color, alpha);
    let drawing = true;
    let remain = dash;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len === 0) continue;
      const ux = (b.x - a.x) / len;
      const uy = (b.y - a.y) / len;
      let dist = 0;
      let guard = 0;
      while (dist < len && guard++ < 400) {
        const step = Math.min(remain, len - dist);
        if (drawing) {
          g.lineBetween(a.x + ux * dist, a.y + uy * dist, a.x + ux * (dist + step), a.y + uy * (dist + step));
        }
        dist += step;
        remain -= step;
        if (remain <= 0.001) {
          drawing = !drawing;
          remain = drawing ? dash : gap;
        }
      }
    }
  }

  /** 短暂出现的协助 NPC（路人 / 保安店员 / 工作人员），1.6s 后淡出离开 */
  private showNpcCue(label: string, x: number, y: number, color = 0x759ebb): void {
    this.npcCue?.destroy();
    const root = this.add.container(x, y).setDepth(y + 60);
    const shadow = this.add.ellipse(0, 2, 40, 12, INK, 0.2);
    const body = this.add.ellipse(0, -22, 26, 40, color, 1);
    body.setStrokeStyle(2.5, INK, 1);
    const head = this.add.ellipse(0, -52, 22, 22, 0xfdd7c2, 1);
    head.setStrokeStyle(2.5, INK, 1);
    const text = this.add
      .text(0, -78, label, {
        fontFamily: FONT_FAMILY,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#182c47',
        backgroundColor: '#FFF8EA',
        padding: { x: 6, y: 3 },
      })
      .setOrigin(0.5, 0.5);
    root.add([shadow, body, head, text]);
    root.setAlpha(0);
    this.npcCue = root;
    this.npcLabel = text;
    this.labelBases.set(text, { x: 0, y: -78 });
    const dur = this.host.isReducedMotion() ? 900 : 1500;
    this.tweens.add({
      targets: root,
      alpha: { from: 0, to: 1 },
      y: { from: y + 4, to: y },
      duration: this.host.isReducedMotion() ? 1 : 180,
      ease: 'Sine.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: root,
          alpha: 0,
          duration: this.host.isReducedMotion() ? 1 : 320,
          delay: Math.max(0, dur - 500),
          onComplete: () => {
            if (this.npcCue === root) {
              this.npcCue = undefined;
              this.npcLabel = undefined;
            }
            root.destroy();
          },
        });
      },
    });
  }

  // ---------------------------------------------------------------------------
  // 对外 API（WalkApp 调用）
  // ---------------------------------------------------------------------------
  setStepsOpen(open: boolean): void {
    this.stepsOpen = open;
  }

  setActiveTarget(pointId: FrictionId | null, anchor?: Point, front?: Point): void {
    if (pointId && anchor && front) {
      this.activeTarget = { pointId, anchor, front };
    } else {
      this.activeTarget = null;
    }
    this.reportedProx = false;
  }

  setGuide(points: readonly Point[]): void {
    this.tweens.killTweensOf(this.guideGfx);
    this.guideGfx.clear();
    this.guidePoints = points.map((p) => ({ x: p.x, y: p.y }));
    this.guideFadeDist = 0;
    this.guideFading = false;
    if (points.length < 2) {
      this.guideActive = false;
      this.guideGfx.setVisible(false);
      return;
    }
    this.drawDashedPolyline(this.guideGfx, points, 4, GUIDE_ORANGE, 0.75, 10, 12);
    this.guideGfx.setVisible(true);
    this.guideActive = true;
    if (this.host.isReducedMotion()) {
      this.guideGfx.setAlpha(0.65);
    } else {
      this.guideGfx.setAlpha(0);
      this.tweens.add({ targets: this.guideGfx, alpha: 0.68, duration: 420, ease: 'Sine.easeOut' });
    }
  }

  setMarker(pointId: FrictionId, state: MarkerState, label: string): void {
    const view = this.markers.get(pointId);
    if (!view) return;
    view.tween?.stop();
    view.tween = undefined;
    view.state = state;
    view.shown = state !== 'hidden';
    if (state === 'hidden') {
      view.ringRoot.setVisible(false);
      view.chipRoot.setVisible(false);
      return;
    }
    view.ringRoot.setVisible(true);
    view.chipRoot.setVisible(true);
    const active = state === 'active';
    view.label.setText(active ? label : `✓ ${label}`);
    this.reshapeMarkerChip(view, active);
    view.ring.setFillStyle(active ? GUIDE_ORANGE : DEST_TEAL, active ? 0.2 : 0.12);
    view.ring.setStrokeStyle(3, active ? GUIDE_ORANGE : DEST_TEAL, active ? 0.95 : 0.85);
    view.ring.setScale(1);
    view.ring.setAlpha(active ? 0.95 : 0.85);
    if (active && !this.host.isReducedMotion()) {
      view.tween = this.tweens.add({
        targets: view.ring,
        scaleX: { from: 0.86, to: 1.22 },
        scaleY: { from: 0.86, to: 1.22 },
        alpha: { from: 0.95, to: 0.3 },
        duration: 950,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  resolvePointVisual(pointId: FrictionId, _choice: ChoiceKey, resolvedBy: string): void {
    if (pointId === 'F2') {
      if (resolvedBy === 'detour') {
        // 沿人行道绕到下一个路口（路缘保持原样，不画"修好"效果）
        this.drawDashedPolyline(
          this.decalGfx,
          [
            { x: 1035, y: 659 },
            { x: 1100, y: 686 },
            { x: 1180, y: 706 },
          ],
          3,
          DEST_TEAL,
          0.5,
          8,
          9,
        );
      } else {
        this.showNpcCue('路人', 1082, 632, 0x759ebb);
      }
    } else if (pointId === 'F3') {
      this.rampOpen = true;
      this.f3Bikes?.setVisible(false);
      this.f3Parked?.setVisible(true);
      if (resolvedBy === 'staff') {
        this.showNpcCue('保安 / 店员', 1432, 992, 0x5b8fb9);
      } else {
        // 自己挪车：用虚线标出清出的坡道与盲道，不生成路人
        this.drawDashedPolyline(
          this.decalGfx,
          [
            { x: 1490, y: 1045 },
            { x: 1512, y: 985 },
            { x: 1545, y: 930 },
            { x: 1600, y: 902 },
          ],
          3,
          DEST_TEAL,
          0.55,
          8,
          9,
        );
      }
    } else if (pointId === 'F4') {
      if (resolvedBy === 'wait_staff') {
        this.f4SideDoorGfx?.setVisible(true);
        this.showNpcCue('工作人员', 1658, 886, 0x57aeb3);
      }
    } else if (pointId === 'F5') {
      // 处理完成：隐藏未处理态矢量叠加（围栏 / 琥珀灯 / 维护带），露出已处理态底图
      this.f5Resolved = true;
      this.f5Overlay?.setVisible(false);
      if (resolvedBy === 'wait_staff') {
        this.showNpcCue('工作人员', 1752, 932, 0x57aeb3);
      } else {
        // 走到站台另一端：地面虚线提示绕行方向
        this.drawDashedPolyline(
          this.decalGfx,
          [
            { x: 1810, y: 965 },
            { x: 1868, y: 986 },
            { x: 1902, y: 976 },
          ],
          3,
          DEST_TEAL,
          0.55,
          8,
          9,
        );
      }
    } else if (pointId === 'F6') {
      // 处理完成：隐藏未处理态矢量叠加（围挡 / 维护带 / 琥珀灯），露出已处理态底图
      this.f6Resolved = true;
      this.f6Overlay?.setVisible(false);
      if (resolvedBy === 'zebra') {
        // 地面斑马线高亮 + 绕行虚线（天桥保持原样）
        for (let i = 0; i < 5; i++) {
          this.drawRotRect(this.decalGfx, 1012 + i * 20, 1008 + i * 9, 12, 58, -0.42, 0xffffff, 0.82);
        }
        this.drawDashedPolyline(
          this.decalGfx,
          [
            { x: 880, y: 925 },
            { x: 1010, y: 1040 },
            { x: 1140, y: 1010 },
            { x: 1300, y: 990 },
          ],
          3,
          DEST_TEAL,
          0.55,
          8,
          9,
        );
      } else {
        this.showNpcCue('路人', 958, 898, 0x759ebb);
      }
    }
  }

  private drawRotRect(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    w: number,
    h: number,
    angle: number,
    color: number,
    alpha: number,
  ): void {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const pts = [
      [-w / 2, -h / 2],
      [w / 2, -h / 2],
      [w / 2, h / 2],
      [-w / 2, h / 2],
    ].map(([x, y]) => new Phaser.Geom.Point(cx + x * cos - y * sin, cy + x * sin + y * cos));
    g.fillStyle(color, alpha);
    g.fillPoints(pts, true);
    g.lineStyle(1.5, INK, 0.35);
    g.strokePoints(pts, true);
  }

  placePlayer(x: number, y: number, facing: Facing, snapCamera = true): void {
    this.player.x = x;
    this.player.y = y;
    this.facing = facing;
    this.walkFrameTime = 0;
    this.vx = 0;
    this.vy = 0;
    this.charRoot.setPosition(x, y);
    this.charRoot.setDepth(y + 0.01);
    this.applyCharVisual(facing, 0);
    this.reportedProx = false;
    if (snapCamera) this.snapCamera();
  }

  snapCamera(): void {
    this.camCenter = clampCameraCenter(this.player.x, this.player.y);
    this.applyCamera();
  }

  worldToScreen(x: number, y: number): ScreenPoint {
    const cam = this.cameras.main;
    return { x: x - Math.round(cam.scrollX), y: y - Math.round(cam.scrollY) };
  }

  getPlayerPosition(): Point {
    return { x: this.player.x, y: this.player.y };
  }

  // ---------------------------------------------------------------------------
  // 帧更新：移动、碰撞、朝向、角色帧/轮辐动画、镜头、目标邻近判定
  // ---------------------------------------------------------------------------
  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, MAX_FRAME_DT);
    this.t += dt;
    this.updateLazyProps();

    const allowed = this.host.isMovementAllowed();
    const move = allowed ? this.host.getMoveVector() : { x: 0, y: 0 };
    const targetVx = move.x * MOVE_SPEED;
    const targetVy = move.y * MOVE_SPEED;
    const hasInput = Math.abs(move.x) > 0.01 || Math.abs(move.y) > 0.01;

    if (!allowed) {
      this.vx = 0;
      this.vy = 0;
    } else {
      // 起步约 0.12s、停步约 0.14s 线性加减速；对角线由 host 归一化，最大速度约 140px/s
      const rate = hasInput ? MOVE_SPEED / ACCEL_TIME : MOVE_SPEED / DECEL_TIME;
      const maxDelta = rate * dt;
      this.vx = approach(this.vx, targetVx, maxDelta);
      this.vy = approach(this.vy, targetVy, maxDelta);
      const speedNow = Math.hypot(this.vx, this.vy);
      if (speedNow > MOVE_SPEED) {
        this.vx = (this.vx / speedNow) * MOVE_SPEED;
        this.vy = (this.vy / speedNow) * MOVE_SPEED;
      }

      if (hasInput) this.updateFacing(move.x, move.y);

      const dx = this.vx * dt;
      const dy = this.vy * dt;
      const moved = this.moveWithSlide(dx, dy);
      if (moved > 0) {
        this.charRoot.setPosition(this.player.x, this.player.y);
        this.charRoot.setDepth(this.player.y + 0.01);
        this.updateGuideFade(moved);
      }
    }

    this.updateCharacterAnim(dt, allowed);
    // 即使处于面板 / 等待卡 / CG 锁定状态也继续收敛镜头，避免解锁后角色停在画面边缘或面板后方
    this.updateCamera(dt, allowed);
    this.updateLabelClamps();
    this.updateGuideArrow(allowed);

    if (allowed) {
      if (this.activeTarget) {
        const tgt = this.activeTarget;
        const prox = getPointProximity(tgt.pointId, tgt.anchor, tgt.front, this.player.x, this.player.y);
        this.host.onProximity(prox);
        this.reportedProx = true;
      } else if (this.reportedProx) {
        this.reportedProx = false;
        this.host.onProximity(EMPTY_PROXIMITY);
      }
    }
  }

  /**
   * 带子步的沿墙滑动碰撞：
   * - 每帧位移切成 ≤4px 子步（低帧率也不会穿过 24×16 脚底盒或薄障碍）
   * - 整步被挡时，按与输入夹角从小到大的方向探测可走方向，
   *   并按投影长度（×cos 夹角）前进，斜向撞任意角度的墙都能顺墙滑动、不粘住
   * - 所有方向都被挡住（角落）时保持原位，不强行推入
   */
  private moveWithSlide(dx: number, dy: number): number {
    const total = Math.hypot(dx, dy);
    if (total < 1e-4) return 0;
    const startX = this.player.x;
    const startY = this.player.y;
    const steps = Math.max(1, Math.ceil(total / MAX_SUBSTEP));
    const sx = dx / steps;
    const sy = dy / steps;
    const stepLen = Math.hypot(sx, sy);
    const baseAngle = Math.atan2(sy, sx);
    const candidates: Array<[number, number]> = [];
    for (const deg of SLIDE_ANGLES_DEG) {
      const off = (deg * Math.PI) / 180;
      const len = stepLen * Math.cos(off);
      for (const sign of [1, -1]) {
        const ang = baseAngle + sign * off;
        candidates.push([Math.cos(ang) * len, Math.sin(ang) * len]);
      }
    }

    for (let i = 0; i < steps; i++) {
      const x = this.player.x;
      const y = this.player.y;
      if (canStand(x + sx, y + sy, this.stepsOpen, this.rampOpen)) {
        this.player.x = x + sx;
        this.player.y = y + sy;
        continue;
      }
      for (const [cx, cy] of candidates) {
        if (canStand(x + cx, y + cy, this.stepsOpen, this.rampOpen)) {
          this.player.x = x + cx;
          this.player.y = y + cy;
          break;
        }
      }
    }
    return Math.hypot(this.player.x - startX, this.player.y - startY);
  }

  private updateGuideFade(moved: number): void {
    if (!this.guideActive || !this.guideGfx.visible || this.guideFading) return;
    this.guideFadeDist += moved;
    if (this.guideFadeDist < GUIDE_FADE_MOVE) return;
    this.guideFading = true;
    if (this.host.isReducedMotion()) {
      this.guideGfx.setAlpha(GUIDE_DIM_ALPHA);
    } else {
      this.tweens.add({
        targets: this.guideGfx,
        alpha: GUIDE_DIM_ALPHA,
        duration: 900,
        ease: 'Sine.easeInOut',
      });
    }
  }

  /** 当前应指向的位置：优先沿引导路线向前看一段，路线为空时直接指向目标锚点 */
  private getGuideAim(): Point | null {
    const tgt = this.activeTarget;
    if (!tgt) return null;
    const pts = this.guidePoints;
    if (pts.length < 2) return tgt.anchor;

    const px = this.player.x;
    const py = this.player.y;
    let bestSeg = 0;
    let bestT = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const len2 = abx * abx + aby * aby || 1;
      const t = Math.max(0, Math.min(1, ((px - a.x) * abx + (py - a.y) * aby) / len2));
      const qx = a.x + abx * t;
      const qy = a.y + aby * t;
      const d2 = (px - qx) ** 2 + (py - qy) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestSeg = i;
        bestT = t;
      }
    }

    let cur: Point = {
      x: pts[bestSeg].x + (pts[bestSeg + 1].x - pts[bestSeg].x) * bestT,
      y: pts[bestSeg].y + (pts[bestSeg + 1].y - pts[bestSeg].y) * bestT,
    };
    let remain = GUIDE_LOOKAHEAD;
    for (let i = bestSeg; i < pts.length - 1; i++) {
      const b = pts[i + 1];
      const segLen = Math.hypot(b.x - cur.x, b.y - cur.y);
      if (segLen <= 1e-4) continue;
      if (segLen >= remain) {
        const k = remain / segLen;
        return { x: cur.x + (b.x - cur.x) * k, y: cur.y + (b.y - cur.y) * k };
      }
      remain -= segLen;
      cur = b;
    }
    return tgt.anchor;
  }

  /** 角色头顶的路线方向箭头（仅在可移动且尚未靠近目标时显示） */
  private updateGuideArrow(allowed: boolean): void {
    const arrow = this.guideArrow;
    if (!arrow) return;
    const tgt = this.activeTarget;
    if (!allowed || !tgt) {
      arrow.setVisible(false);
      return;
    }
    const distGoal = Math.hypot(this.player.x - tgt.anchor.x, this.player.y - tgt.anchor.y);
    if (distGoal <= GUIDE_ARROW_HIDE_RADIUS) {
      arrow.setVisible(false);
      return;
    }
    const aim = this.getGuideAim();
    if (!aim) {
      arrow.setVisible(false);
      return;
    }
    const dx = aim.x - this.player.x;
    const dy = aim.y - this.player.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-3) {
      arrow.setVisible(false);
      return;
    }
    const bob = this.host.isReducedMotion() ? 0 : Math.sin(this.t * 4.2) * 2.2;
    arrow.setVisible(true);
    // 浮在角色头顶上方，避免与角色、道具和地面标签互相遮挡
    arrow.setPosition(this.player.x, this.player.y - 188 + bob);
    arrow.setRotation(Math.atan2(dy, dx));
  }

  private updateFacing(vx: number, vy: number): void {
    let next: Facing;
    if (Math.abs(vx) > Math.abs(vy) + 0.01) {
      next = vx > 0 ? 'right' : 'left';
    } else {
      next = vy > 0 ? 'front' : 'back';
    }
    if (next !== this.facing) {
      this.facing = next;
      this.walkFrameTime = 0;
    }
  }

  private updateCamera(dt: number, allowed: boolean): void {
    const px = this.player.x;
    const py = this.player.y;
    let tx: number;
    let ty: number;
    if (!allowed) {
      // 面板 / 等待卡 / CG 期间把角色平滑收回到画面中央，避免被右侧面板或目标标签遮挡
      tx = px;
      ty = py;
    } else {
      const halfW = CAM_DEAD_W / 2;
      const halfH = CAM_DEAD_H / 2;
      tx = this.camCenter.x;
      ty = this.camCenter.y;
      if (px > this.camCenter.x + halfW) tx = px - halfW;
      else if (px < this.camCenter.x - halfW) tx = px + halfW;
      if (py > this.camCenter.y + halfH) ty = py - halfH;
      else if (py < this.camCenter.y - halfH) ty = py + halfH;
    }

    const clampedTarget = clampCameraCenter(tx, ty);
    if (this.host.isReducedMotion()) {
      // 减少动态效果：关闭镜头平滑，直接对准目标（仍在场景内夹取）
      this.camCenter.x = clampedTarget.x;
      this.camCenter.y = clampedTarget.y;
    } else {
      const rate = allowed ? CAM_FOLLOW_RATE : 14;
      const k = 1 - Math.exp(-rate * dt);
      this.camCenter.x += (clampedTarget.x - this.camCenter.x) * k;
      this.camCenter.y += (clampedTarget.y - this.camCenter.y) * k;
    }
    this.camCenter = clampCameraCenter(this.camCenter.x, this.camCenter.y);
    this.applyCamera();
  }

  private applyCamera(): void {
    this.cameras.main.setScroll(
      Math.round(this.camCenter.x - this.cameras.main.width / 2),
      Math.round(this.camCenter.y - this.cameras.main.height / 2),
    );
  }

  /** 把世界标签中心夹在视口内（留 8px 边距），避免标签在屏幕边缘被裁切 */
  private clampCenterToView(worldX: number, worldY: number, w: number, h: number): Point {
    const cam = this.cameras.main;
    const margin = 8;
    const halfW = w / 2 + margin;
    const halfH = h / 2 + margin;
    const minX = cam.scrollX + halfW;
    const maxX = cam.scrollX + VIEW_W - halfW;
    const minY = cam.scrollY + halfH;
    const maxY = cam.scrollY + VIEW_H - halfH;
    return {
      x: maxX >= minX ? Math.min(maxX, Math.max(minX, worldX)) : cam.scrollX + VIEW_W / 2,
      y: maxY >= minY ? Math.min(maxY, Math.max(minY, worldY)) : cam.scrollY + VIEW_H / 2,
    };
  }

  private updateLabelClamps(): void {
    const cam = this.cameras.main;
    for (const [id, view] of this.markers) {
      if (!view.shown) continue;
      const anchor = POINT_GEO[id].anchor;
      const sx = anchor.x - cam.scrollX;
      const sy = anchor.y - cam.scrollY;
      const nearView = sx >= -20 && sx <= VIEW_W + 20 && sy >= -20 && sy <= VIEW_H + 20;
      view.chipRoot.setVisible(nearView);
      if (!nearView) continue;
      const w = Math.max(84, Math.ceil(view.label.width) + 24);
      const p = this.clampCenterToView(view.baseX, view.baseY, w, 30);
      view.chipRoot.setPosition(p.x, p.y);
    }

    const clampChild = (
      container: Phaser.GameObjects.Container | undefined,
      text: Phaser.GameObjects.Text | undefined,
    ): void => {
      if (!container || !text) return;
      const base = this.labelBases.get(text);
      if (!base) return;
      const sx = container.x - cam.scrollX;
      const sy = container.y - cam.scrollY;
      if (sx < -80 || sx > VIEW_W + 80 || sy < -80 || sy > VIEW_H + 80) return;
      const p = this.clampCenterToView(
        container.x + base.x,
        container.y + base.y,
        text.width,
        text.height,
      );
      text.setPosition(p.x - container.x, p.y - container.y);
    };
    clampChild(this.f5Lift, this.f5Label);
    clampChild(this.f6Bridge, this.f6Label);

    if (this.npcCue && this.npcLabel) {
      const base = this.labelBases.get(this.npcLabel);
      if (base) {
        const p = this.clampCenterToView(
          this.npcCue.x + base.x,
          this.npcCue.y + base.y,
          this.npcLabel.width,
          this.npcLabel.height,
        );
        this.npcLabel.setPosition(p.x - this.npcCue.x, p.y - this.npcCue.y);
      }
    }
  }

  private updateCharacterAnim(dt: number, allowed: boolean): void {
    const reduced = this.host.isReducedMotion();
    const speed = Math.hypot(this.vx, this.vy);
    const ratio = Math.min(1, speed / MOVE_SPEED);
    const moving = ratio > 0.06 && allowed;

    let bob = 0;
    let frame = 0;
    if (!reduced) {
      if (moving) {
        // 四个方向均使用 A/B 帧交替（约 9fps）
        this.walkFrameTime += dt;
        frame = Math.floor(this.walkFrameTime * CHAR_WALK_FPS) % 2;
        this.wheelAngle += dt * Math.max(0.6, speed) * 0.065;
      } else {
        // 待机：轻微呼吸
        this.walkFrameTime = 0;
        bob = Math.sin(this.t * Math.PI * 2 * 1.1) * 0.8;
      }
    } else {
      // 减少动态效果：关闭角色起伏与帧切换
      this.walkFrameTime = 0;
    }
    this.applyCharVisual(this.facing, frame);
    this.charSprite.y = bob;
    this.spokes.y = bob * 0.6;
    this.spokes.clear();
    if (reduced || !moving) return;

    // 轮辐旋转保留，但降低透明度/线宽，避免抢角色与背景
    const alpha = 0.1 + 0.14 * ratio;
    this.spokes.lineStyle(1, 0x212f3b, alpha);
    for (const hub of SPOKE_HUBS[this.facing]) {
      for (let k = 0; k < 4; k++) {
        const ang = this.wheelAngle + (k * Math.PI) / 4;
        const ex = Math.cos(ang) * hub.rx;
        const ey = Math.sin(ang) * hub.ry;
        this.spokes.lineBetween(hub.x - ex, hub.y - ey, hub.x + ex, hub.y + ey);
      }
    }
  }
}

function approach(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}
