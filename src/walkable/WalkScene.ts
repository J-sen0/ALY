// 「可操控等距切片」Phaser 场景：
// 背景整图 + 多边形可行走区域 + 角色（4 方向 2 帧精灵图：全部 A/B 行走帧交替）
// + 加减速与滑动碰撞 + 轻微跟随镜头 + 关卡配置驱动的锚点/路径提示/道具视觉状态。
import Phaser from 'phaser';
import type { Facing, MarkerState, WalkHost, WalkSceneApi, ScreenPoint } from './types';
import type {
  ChoiceKey,
  FrictionId,
  LevelConfig,
  Point,
  ResolveEffect,
  ScenePropConfig,
  SceneShape,
} from './levels/types';
import {
  CAM_DEAD_W,
  CAM_DEAD_H,
  CAM_FOLLOW_RATE,
  EMPTY_PROXIMITY,
  MOVE_SPEED,
  VIEW_H,
  VIEW_W,
  canStand,
  clampCameraCenter,
  getPointProximity,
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
const BASE_CHAR_SCALE = 0.154; // 默认缩放：约 960px 角色高 → 场景内约 152px（四方向统一，第一关）
const CHAR_ART_HEIGHT = 984; // 精灵 A 帧 alpha 有效高（y 16→1000），随关卡缩放用于头顶箭头高度
const CHAR_WALK_FPS = 9; // 行走 A/B 帧交替（约 8–10fps）
// 场景配套元素（标记环 / 标签 / NPC / 轮辐 / 阴影）与角色共用 visualScale（第一关=1，第二关≈0.519）；
// 文字与胶囊标签受可读下限约束，避免 1024×768 下缩到无法辨认
const MIN_LABEL_SCALE = 0.88;
const MIN_LABEL_FONT_PX = 12.5;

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

/** 通用矢量图形渲染：消费关卡配置里的 SceneShape 列表（道具回退、叠加层、停运带等） */
function renderShapes(g: Phaser.GameObjects.Graphics, shapes: readonly SceneShape[]): void {
  for (const shape of shapes) {
    switch (shape.kind) {
      case 'polygon': {
        const pts = shape.points.map((p) => new Phaser.Geom.Point(p.x, p.y));
        if (shape.fill) {
          g.fillStyle(shape.fill.color, shape.fill.alpha);
          g.fillPoints(pts, true);
        }
        if (shape.stroke) {
          g.lineStyle(shape.stroke.width, shape.stroke.color, shape.stroke.alpha ?? 1);
          g.strokePoints(pts, true);
        }
        break;
      }
      case 'ellipse':
        if (shape.fill) {
          g.fillStyle(shape.fill.color, shape.fill.alpha);
          g.fillEllipse(shape.x, shape.y, shape.width, shape.height);
        }
        if (shape.stroke) {
          g.lineStyle(shape.stroke.width, shape.stroke.color, shape.stroke.alpha ?? 1);
          g.strokeEllipse(shape.x, shape.y, shape.width, shape.height);
        }
        break;
      case 'circle':
        if (shape.fill) {
          g.fillStyle(shape.fill.color, shape.fill.alpha);
          g.fillCircle(shape.cx, shape.cy, shape.r);
        }
        if (shape.stroke) {
          g.lineStyle(shape.stroke.width, shape.stroke.color, shape.stroke.alpha ?? 1);
          g.strokeCircle(shape.cx, shape.cy, shape.r);
        }
        break;
      case 'rect':
        if (shape.fill) {
          g.fillStyle(shape.fill.color, shape.fill.alpha);
          g.fillRect(shape.x, shape.y, shape.width, shape.height);
        }
        if (shape.stroke) {
          g.lineStyle(shape.stroke.width, shape.stroke.color, shape.stroke.alpha ?? 1);
          g.strokeRect(shape.x, shape.y, shape.width, shape.height);
        }
        break;
      case 'roundedRect':
        if (shape.fill) {
          g.fillStyle(shape.fill.color, shape.fill.alpha);
          g.fillRoundedRect(shape.x, shape.y, shape.width, shape.height, shape.radius);
        }
        if (shape.stroke) {
          g.lineStyle(shape.stroke.width, shape.stroke.color, shape.stroke.alpha ?? 1);
          g.strokeRoundedRect(shape.x, shape.y, shape.width, shape.height, shape.radius);
        }
        break;
      case 'line':
        g.lineStyle(shape.width, shape.color, shape.alpha ?? 1);
        g.lineBetween(shape.x1, shape.y1, shape.x2, shape.y2);
        break;
      case 'arc':
        g.lineStyle(shape.width, shape.color, shape.alpha ?? 1);
        g.beginPath();
        g.arc(shape.cx, shape.cy, shape.r, shape.start, shape.end);
        g.strokePath();
        break;
    }
  }
}

interface PropView {
  config: ScenePropConfig;
  container: Phaser.GameObjects.Container;
  fallbackLayers: Phaser.GameObjects.Graphics[];
  overlay?: Phaser.GameObjects.Graphics;
  label?: Phaser.GameObjects.Text;
  resolved: boolean;
  /** 懒加载底图失败：隐藏后不再被 setPropVisible 重新显示（回退原背景） */
  failed?: boolean;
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
    { x: (255 - CHAR_ANCHOR_X) * BASE_CHAR_SCALE, y: (770 - CHAR_ANCHOR_Y) * BASE_CHAR_SCALE, rx: 35, ry: 35 },
    { x: (622 - CHAR_ANCHOR_X) * BASE_CHAR_SCALE, y: (770 - CHAR_ANCHOR_Y) * BASE_CHAR_SCALE, rx: 35, ry: 35 },
  ],
  back: [
    { x: (227 - CHAR_ANCHOR_X) * BASE_CHAR_SCALE, y: (787 - CHAR_ANCHOR_Y) * BASE_CHAR_SCALE, rx: 8, ry: 33 },
    { x: (633 - CHAR_ANCHOR_X) * BASE_CHAR_SCALE, y: (787 - CHAR_ANCHOR_Y) * BASE_CHAR_SCALE, rx: 8, ry: 33 },
  ],
  left: [
    { x: (620 - CHAR_ANCHOR_X) * BASE_CHAR_SCALE, y: (787 - CHAR_ANCHOR_Y) * BASE_CHAR_SCALE, rx: 35, ry: 35 },
    { x: (309 - CHAR_ANCHOR_X) * BASE_CHAR_SCALE, y: (923 - CHAR_ANCHOR_Y) * BASE_CHAR_SCALE, rx: 9, ry: 9 },
  ],
  right: [
    { x: (220 - CHAR_ANCHOR_X) * BASE_CHAR_SCALE, y: (787 - CHAR_ANCHOR_Y) * BASE_CHAR_SCALE, rx: 35, ry: 35 },
    { x: (531 - CHAR_ANCHOR_X) * BASE_CHAR_SCALE, y: (923 - CHAR_ANCHOR_Y) * BASE_CHAR_SCALE, rx: 9, ry: 9 },
  ],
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
  /** 当前标签胶囊尺寸（随关卡缩放，供 reshape 与视口夹取共用） */
  chipW: number;
  chipH: number;
  shown: boolean;
}

export class WalkScene extends Phaser.Scene implements WalkSceneApi {
  private readonly host: WalkHost;
  private readonly level: LevelConfig;
  /** 角色精灵视觉缩放（关卡可覆盖；碰撞盒仍固定 24×16） */
  private readonly charScale: number;
  /** 场景配套元素的统一缩放基准 = 角色缩放 / 第一关基准（第一关 1，第二关 0.08/0.154≈0.519） */
  private readonly visualScale: number;
  /** 标签/文字版式缩放（不低于可读下限 MIN_LABEL_SCALE） */
  private readonly labelScale: number;
  /** 角色在场景内的视觉有效高度（px） */
  private readonly charHeight: number;

  private player: Point;
  private facing: Facing = 'front';
  private vx = 0;
  private vy = 0;
  private stepsOpen = false;
  private rampOpen = false;
  private openGates = new Set<string>();
  private activeTarget: { pointId: FrictionId; anchor: Point; front: Point } | null = null;
  private reportedProx = false;

  private camCenter: Point;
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
  private propViews = new Map<string, PropView>();
  private npcCue?: Phaser.GameObjects.Container;
  private npcLabel?: Phaser.GameObjects.Text;
  private requestedPropKeys = new Set<string>();
  private sceneReady = false;
  private labelBases = new WeakMap<Phaser.GameObjects.Text, Point>();

  constructor(host: WalkHost, level: LevelConfig) {
    super('WalkScene');
    this.host = host;
    this.level = level;
    this.charScale = level.scene.characterScale ?? BASE_CHAR_SCALE;
    this.visualScale = this.charScale / BASE_CHAR_SCALE;
    this.labelScale = Math.max(this.visualScale, MIN_LABEL_SCALE);
    this.charHeight = CHAR_ART_HEIGHT * this.charScale;
    this.player = { x: level.world.spawn.x, y: level.world.spawn.y };
    this.camCenter = { x: level.world.spawn.x, y: level.world.spawn.y };
  }

  preload(): void {
    this.load.on('progress', (value: number) => {
      this.host.onLoadProgress(value);
    });
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      const isProp = [...this.propViews.values()].some((v) => v.config.lazyImage?.key === file.key);
      if (isProp) {
        this.markPropLoadFailed(file.key);
        return;
      }
      this.loadFailed.push(file.key);
      if (this.sceneReady) this.host.onLoadDegraded([...new Set(this.loadFailed)]);
    });
    this.load.on('filecomplete', (key: string) => {
      for (const prop of this.level.scene.props) {
        if (prop.lazyImage?.key === key) this.attachLazyProp(prop.id);
      }
    });

    // 背景占位关卡直接使用 fallbackBackground 画简化矢量占位，不请求尚未出库的成图
    if (!this.level.scene.backgroundPlaceholder) {
      this.load.image('walk-bg', `${ART_BASE}${this.level.scene.backgroundAsset}`);
    }
    // 懒加载道具底图不占首屏预加载（见 updateLazyProps）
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

    const world = this.level.world;
    const pad = world.cameraPadding;
    const padLeft = pad?.left ?? 0;
    const padRight = pad?.right ?? 0;
    const padTop = pad?.top ?? 0;
    const padBottom = pad?.bottom ?? 0;
    this.cameras.main.setBounds(
      -padLeft,
      -padTop,
      world.width + padLeft + padRight,
      world.height + padTop + padBottom,
    );
    this.cameras.main.setBackgroundColor(this.level.scene.backgroundColor ?? '#FAF5E3');

    // 背景整图（按配置尺寸 1:1 世界像素铺开）
    this.add
      .image(0, 0, 'walk-bg')
      .setOrigin(0, 0)
      .setDisplaySize(world.width, world.height)
      .setDepth(0);

    this.createOccluders();
    this.decalGfx = this.add.graphics().setDepth(1);
    this.createGuide();
    this.createPointProps();
    this.createMarkers();
    this.createCharacter();

    this.placePlayer(world.spawn.x, world.spawn.y, 'front', true);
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
      if (!this.level.scene.backgroundPlaceholder) failed.add('walk-bg');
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
    const world = this.level.world;
    const bg = this.level.scene.fallbackBackground;
    const canvas = document.createElement('canvas');
    canvas.width = world.width;
    canvas.height = world.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = bg.background;
    ctx.fillRect(0, 0, world.width, world.height);

    for (const poly of bg.polygons) {
      ctx.beginPath();
      poly.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = poly.fill;
      ctx.fill();
      if (poly.stroke) {
        ctx.strokeStyle = poly.stroke;
        ctx.lineWidth = poly.width ?? 4;
        ctx.stroke();
      }
    }
    for (const text of bg.texts) {
      ctx.fillStyle = text.color;
      ctx.font = `${text.weight} ${text.size}px ${FONT_FAMILY}`;
      ctx.fillText(text.text, text.x, text.y);
    }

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
    const world = this.level.world;
    for (const occ of this.level.scene.occluders) {
      const xs = occ.poly.map((p) => p.x);
      const ys = occ.poly.map((p) => p.y);
      const minX = Math.max(0, Math.floor(Math.min(...xs)));
      const minY = Math.max(0, Math.floor(Math.min(...ys)));
      const maxX = Math.min(world.width, Math.ceil(Math.max(...xs)));
      const maxY = Math.min(world.height, Math.ceil(Math.max(...ys)));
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
    const k = this.visualScale;
    const ls = this.labelScale;
    const ringStroke = Math.max(1.5, 3 * k);
    const labelFont = `${Math.max(MIN_LABEL_FONT_PX, 14 * ls)}px`;
    for (const id of this.level.pointOrder) {
      const point = this.level.points[id];
      const anchor = point.anchor;
      const ringRoot = this.add.container(anchor.x, anchor.y).setDepth(3);
      const ring = this.add.ellipse(0, 6 * k, 80 * k, 44 * k, GUIDE_ORANGE, 0.2);
      ring.setStrokeStyle(ringStroke, GUIDE_ORANGE, 0.95);
      ringRoot.add(ring);

      const off = point.markerLabelOffset;
      const baseX = anchor.x + off.x * ls;
      const baseY = anchor.y + off.y * ls;
      const chipRoot = this.add.container(baseX, baseY).setDepth(1400);
      const chip = this.add.graphics();
      const label = this.add
        .text(0, 0, '', {
          fontFamily: FONT_FAMILY,
          fontSize: labelFont,
          fontStyle: 'bold',
          color: '#182c47',
        })
        .setOrigin(0.5, 0.5);
      chipRoot.add([chip, label]);

      ringRoot.setVisible(false);
      chipRoot.setVisible(false);
      this.markers.set(id, {
        ringRoot,
        ring,
        chipRoot,
        chip,
        label,
        state: 'hidden',
        baseX,
        baseY,
        chipW: 0,
        chipH: Math.max(22, 30 * ls),
        shown: false,
      });
    }
  }

  private reshapeMarkerChip(view: MarkerView, active: boolean): void {
    const ls = this.labelScale;
    const padX = Math.max(16, 24 * ls);
    const h = Math.max(22, 30 * ls);
    const w = Math.max(Math.max(56, 84 * ls), Math.ceil(view.label.width) + padX);
    const radius = Math.max(5, 9 * ls);
    const stroke = Math.max(1.8, 2.5 * ls);
    view.chipW = w;
    view.chipH = h;
    view.chip.clear();
    view.chip.fillStyle(active ? AMBER : PAPER, active ? 1 : 0.97);
    view.chip.fillRoundedRect(-w / 2, -h / 2, w, h, radius);
    view.chip.lineStyle(stroke, active ? INK : DEST_TEAL, 1);
    view.chip.strokeRoundedRect(-w / 2, -h / 2, w, h, radius);
    view.label.setColor(active ? '#182c47' : '#1d4455');
  }

  private createPointProps(): void {
    for (const config of this.level.scene.props) {
      const container = this.add
        .container(config.x, config.y)
        .setDepth(config.depth)
        .setVisible(config.visible !== false);
      const fallbackLayers: Phaser.GameObjects.Graphics[] = [];
      const layers = config.layers ?? (config.shapes ? [{ shapes: config.shapes }] : []);
      for (const layer of layers) {
        const g = this.add.graphics();
        renderShapes(g, layer.shapes);
        if (layer.alpha !== undefined) g.setAlpha(layer.alpha);
        container.add(g);
        fallbackLayers.push(g);
      }

      let label: Phaser.GameObjects.Text | undefined;
      if (config.label) {
        const baseFontPx = parseFloat(config.label.fontSize);
        const scaledFont = Number.isFinite(baseFontPx)
          ? `${
              this.labelScale < 1
                ? Math.max(MIN_LABEL_FONT_PX, baseFontPx * this.labelScale)
                : baseFontPx * this.labelScale
            }px`
          : config.label.fontSize;
        label = this.add
          .text(config.label.x, config.label.y, config.label.text, {
            fontFamily: FONT_FAMILY,
            fontSize: scaledFont,
            fontStyle: config.label.fontStyle,
            color: config.label.color,
            backgroundColor: config.label.backgroundColor,
            padding: {
              x: (config.label.paddingX ?? 0) * this.labelScale,
              y: (config.label.paddingY ?? 0) * this.labelScale,
            },
          })
          .setOrigin(0.5, 0.5);
        container.add(label);
        this.labelBases.set(label, { x: config.label.x, y: config.label.y });
      }

      const view: PropView = {
        config,
        container,
        fallbackLayers,
        label,
        resolved: false,
      };
      this.propViews.set(config.id, view);

      if (config.pulse && !this.host.isReducedMotion()) {
        const p = config.pulse;
        this.tweens.add({
          targets: container,
          alpha: { from: p.alphaFrom, to: p.alphaTo },
          scaleX: { from: p.scaleFrom, to: p.scaleTo },
          scaleY: { from: p.scaleFrom, to: p.scaleTo },
          duration: p.duration,
          yoyo: p.yoyo,
          repeat: p.repeat,
          ease: p.ease,
        });
      }
      if (config.lazyImage && config.lazyImage.placeholder !== true && this.textures.exists(config.lazyImage.key)) {
        this.attachLazyProp(config.id);
      }
    }
  }

  /** 接近懒加载半径内才请求对应底图，避免首屏预加载大图；成图未入库的占位道具不请求图片 */
  private updateLazyProps(): void {
    for (const view of this.propViews.values()) {
      const lazy = view.config.lazyImage;
      if (!lazy || lazy.placeholder === true) continue;
      const dx = this.player.x - view.config.x;
      const dy = this.player.y - view.config.y;
      if (dx * dx + dy * dy <= lazy.radius * lazy.radius) {
        this.requestPropLoad(lazy.key, lazy.file);
      }
    }
  }

  private requestPropLoad(key: string, filename: string): void {
    if (this.requestedPropKeys.has(key) || this.textures.exists(key)) return;
    this.requestedPropKeys.add(key);
    this.load.image(key, `${ART_BASE}${filename}`);
    // 图片解码/处理失败不会触发 loaderror：整批加载 complete 后若纹理仍不存在，按失败回退原背景
    this.load.once('complete', () => {
      if (!this.textures.exists(key)) this.markPropLoadFailed(key);
    });
    if (!this.load.isLoading()) this.load.start();
  }

  /** 懒加载道具底图失败：隐藏整个道具回退原背景（如 F3 净版补丁失败回退堵车底图）并提示降级 */
  private markPropLoadFailed(key: string): void {
    for (const view of this.propViews.values()) {
      if (view.config.lazyImage?.key === key) {
        view.failed = true;
        view.container.setVisible(false);
      }
    }
    if (!this.loadFailed.includes(key)) {
      this.loadFailed.push(key);
      if (this.sceneReady) this.host.onLoadDegraded([...new Set(this.loadFailed)]);
    }
  }

  /** 底图加载完成后替换矢量回退，并叠加未处理态矢量层（若已处理则保持隐藏） */
  private attachLazyProp(propId: string): void {
    const view = this.propViews.get(propId);
    const lazy = view?.config.lazyImage;
    if (!view || !lazy || lazy.placeholder === true || view.overlay || !this.textures.exists(lazy.key)) return;
    for (const g of view.fallbackLayers) g.destroy();
    view.fallbackLayers = [];
    const base = this.add
      .image(0, 0, lazy.key)
      .setOrigin(lazy.anchorX / lazy.srcW, lazy.anchorY / lazy.srcH)
      .setScale(lazy.scale);
    const overlay = this.add.graphics();
    renderShapes(overlay, lazy.overlayShapes);
    if (view.resolved) overlay.setVisible(false);
    view.container.addAt(base, 0);
    view.container.addAt(overlay, 1);
    view.overlay = overlay;
  }

  private createCharacter(): void {
    this.charRoot = this.add.container(this.player.x, this.player.y);
    const k = this.visualScale;
    // 脚底接触阴影：硬边椭圆 + 更深一档的接触核心，落在轮椅中心正下方略偏右下（左上主光）；随角色缩放
    const shadowOuter = this.add.ellipse(3 * k, 1 * k, 84 * k, 21 * k, INK, 0.2);
    const shadowCore = this.add.ellipse(2 * k, 2 * k, 50 * k, 13 * k, INK, 0.28);
    this.charSprite = this.add.image(0, 0, 'hero-front', 0);
    // 锚点：A 帧 (420,1000)、B 帧 (1260,1000) → 帧内局部锚点均为 (420,1000)
    this.charSprite.setOrigin(CHAR_ANCHOR_X / CHAR_FRAME_W, CHAR_ANCHOR_Y / CHAR_FRAME_H);
    this.charSprite.setScale(this.charScale);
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
    const k = this.visualScale;
    const ls = this.labelScale;
    const stroke = Math.max(1.5, 2.5 * k);
    const root = this.add.container(x, y).setDepth(y + 60);
    const shadow = this.add.ellipse(0, 2 * k, 40 * k, 12 * k, INK, 0.2);
    const body = this.add.ellipse(0, -22 * k, 26 * k, 40 * k, color, 1);
    body.setStrokeStyle(stroke, INK, 1);
    const head = this.add.ellipse(0, -52 * k, 22 * k, 22 * k, 0xfdd7c2, 1);
    head.setStrokeStyle(stroke, INK, 1);
    const text = this.add
      .text(0, 0, label, {
        fontFamily: FONT_FAMILY,
        fontSize: `${Math.max(MIN_LABEL_FONT_PX, 13 * ls)}px`,
        fontStyle: 'bold',
        color: '#182c47',
        backgroundColor: '#FFF8EA',
        padding: { x: Math.max(4, 6 * ls), y: Math.max(2, 3 * ls) },
      })
      .setOrigin(0.5, 0.5);
    // 标签贴在头顶上方，随缩小的 NPC 同步下移，避免与头顶脱节
    const headTop = (-52 - 11) * k;
    const textY = headTop - 3 - text.height / 2;
    text.setPosition(0, textY);
    root.add([shadow, body, head, text]);
    root.setAlpha(0);
    this.npcCue = root;
    this.npcLabel = text;
    this.labelBases.set(text, { x: 0, y: textY });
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
    view.ring.setStrokeStyle(
      Math.max(1.5, 3 * this.visualScale),
      active ? GUIDE_ORANGE : DEST_TEAL,
      active ? 0.95 : 0.85,
    );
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

  resolvePointVisual(pointId: FrictionId, choice: ChoiceKey, _resolvedBy: string): void {
    const effects = this.level.points[pointId].resolveEffects[choice];
    for (const effect of effects) this.applyResolveEffect(effect);
  }

  private applyResolveEffect(effect: ResolveEffect): void {
    switch (effect.kind) {
      case 'dashedPolyline':
        this.drawDashedPolyline(
          this.decalGfx,
          effect.points,
          effect.width,
          effect.color,
          effect.alpha,
          effect.dash,
          effect.gap,
        );
        break;
      case 'rotatedRects':
        for (const rect of effect.rects) {
          this.drawRotRect(this.decalGfx, rect.cx, rect.cy, rect.w, rect.h, rect.angle, rect.color, rect.alpha);
        }
        break;
      case 'npc':
        this.showNpcCue(effect.label, effect.x, effect.y, effect.color);
        break;
      case 'setRampOpen':
        this.rampOpen = true;
        break;
      case 'openGate':
        this.openGates.add(effect.gate);
        break;
      case 'setPropVisible': {
        const view = this.propViews.get(effect.propId);
        if (view && !(effect.visible && view.failed)) view.container.setVisible(effect.visible);
        break;
      }
      case 'resolveProp': {
        const view = this.propViews.get(effect.propId);
        if (view) {
          view.resolved = true;
          view.overlay?.setVisible(false);
        }
        break;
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
    // 落点必须落在当前门控/台阶状态下可站的位置（如 F2 绕行落点需 f2DetourOpen 先打开）；
    // 不可站时保持原位，避免把角色放进阻挡区落地卡死。
    if (!canStand(this.level.world, x, y, this.stepsOpen, this.rampOpen, this.openGates)) {
      if (import.meta.env.DEV) {
        console.warn(`[walk] 落点 (${x}, ${y}) 当前不可站，保持原位`);
      }
      return;
    }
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
    this.camCenter = clampCameraCenter(this.level.world, this.player.x, this.player.y);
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
      if (canStand(this.level.world, x + sx, y + sy, this.stepsOpen, this.rampOpen, this.openGates)) {
        this.player.x = x + sx;
        this.player.y = y + sy;
        continue;
      }
      for (const [cx, cy] of candidates) {
        if (canStand(this.level.world, x + cx, y + cy, this.stepsOpen, this.rampOpen, this.openGates)) {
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
    // 浮在角色头顶上方（随角色缩放），避免与角色、道具和地面标签互相遮挡
    arrow.setPosition(this.player.x, this.player.y - (this.charHeight + 36) + bob);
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

    const clampedTarget = clampCameraCenter(this.level.world, tx, ty);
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
    this.camCenter = clampCameraCenter(this.level.world, this.camCenter.x, this.camCenter.y);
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
      const anchor = this.level.points[id].anchor;
      const sx = anchor.x - cam.scrollX;
      const sy = anchor.y - cam.scrollY;
      const nearView = sx >= -20 && sx <= VIEW_W + 20 && sy >= -20 && sy <= VIEW_H + 20;
      view.chipRoot.setVisible(nearView);
      if (!nearView) continue;
      const w = view.chipW || Math.max(56, Math.ceil(view.label.width) + 16);
      const h = view.chipH || 22;
      const p = this.clampCenterToView(view.baseX, view.baseY, w, h);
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
    for (const view of this.propViews.values()) {
      clampChild(view.container, view.label);
    }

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
    this.spokes.lineStyle(Math.max(0.8, 1 * this.visualScale), 0x212f3b, alpha);
    const spokeScale = this.visualScale;
    for (const hub of SPOKE_HUBS[this.facing]) {
      const hx = hub.x * spokeScale;
      const hy = hub.y * spokeScale;
      const rx = hub.rx * spokeScale;
      const ry = hub.ry * spokeScale;
      for (let k = 0; k < 4; k++) {
        const ang = this.wheelAngle + (k * Math.PI) / 4;
        const ex = Math.cos(ang) * rx;
        const ey = Math.sin(ang) * ry;
        this.spokes.lineBetween(hx - ex, hy - ey, hx + ex, hy + ey);
      }
    }
  }
}

function approach(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}
