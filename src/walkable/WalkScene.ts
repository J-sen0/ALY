// 「可操控等距切片」Phaser 场景：
// 背景整图 + 多边形可行走区域 + 角色（4 方向 2 帧精灵图：全部 A/B 行走帧交替）
// + 加减速与滑动碰撞 + 轻微跟随镜头 + F1 标记 / 地铁口脉冲环 / 低调路径提示。
import Phaser from 'phaser';
import type { Facing, WalkHost, WalkSceneApi, ScreenPoint } from './types';
import {
  CAM_DEAD_W,
  CAM_DEAD_H,
  CAM_FOLLOW_RATE,
  F1_ANCHOR,
  GUIDE_PATH,
  MOVE_SPEED,
  SPAWN,
  TRIGGER_CENTER,
  WORLD_H,
  WORLD_W,
  canStand,
  clampCameraCenter,
  getF1Proximity,
  inTriggerRect,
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
const GUIDE_FADE_MOVE = 120; // 玩家移动超过该距离后，路径提示淡出
const SLIDE_ANGLES_DEG = [15, 30, 45, 60, 75, 85] as const; // 斜向撞墙时由近到远探测可滑动的切向角

const AMBER = 0xffc42f;
const GUIDE_ORANGE = 0xfaa41a;
const DEST_TEAL = 0x57aeb3;
const DEST_BLUE = 0x1685c8;
const INK = 0x182c47;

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

export class WalkScene extends Phaser.Scene implements WalkSceneApi {
  private readonly host: WalkHost;

  private player: Point = { x: SPAWN.x, y: SPAWN.y };
  private facing: Facing = 'front';
  private vx = 0;
  private vy = 0;
  private f1Resolved = false;
  private destinationNotified = false;
  private reportedProx = false;

  private camCenter: Point = { x: SPAWN.x, y: SPAWN.y };
  private t = 0;
  private wheelAngle = 0;
  private walkFrameTime = 0;
  private charDir: Facing = 'front';
  private charFrame = 0;

  private loadFailed: string[] = [];
  private guideFadeDist = 0;
  private guideFading = false;

  private charRoot!: Phaser.GameObjects.Container;
  private charSprite!: Phaser.GameObjects.Image;
  private spokes!: Phaser.GameObjects.Graphics;
  private f1Marker!: Phaser.GameObjects.Container;
  private f1Pulse?: Phaser.Tweens.Tween;
  private triggerRing!: Phaser.GameObjects.Ellipse;
  private guideGfx!: Phaser.GameObjects.Graphics;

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
    });

    this.load.image('walk-bg', `${ART_BASE}level1-bg-2x1.jpg`);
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
    this.createGuide();
    this.createTrigger();
    this.createF1Marker();
    this.createCharacter();

    this.placePlayer(SPAWN.x, SPAWN.y, 'front', true);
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
      // 大轮
      ctx.strokeStyle = '#212F3B';
      ctx.lineWidth = 38;
      ctx.beginPath();
      ctx.arc(420, 770, 165, 0, Math.PI * 2);
      ctx.stroke();
      // 小轮
      ctx.fillStyle = '#223440';
      ctx.beginPath();
      ctx.arc(268, 938, 48, 0, Math.PI * 2);
      ctx.fill();
      // 身体
      ctx.fillStyle = '#759EBB';
      ctx.beginPath();
      ctx.roundRect(335, 500, 170, 250, 46);
      ctx.fill();
      // 头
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
  // 场景对象
  // ---------------------------------------------------------------------------
  private createGuide(): void {
    this.guideGfx = this.add.graphics().setDepth(1);
    this.guideGfx.setAlpha(0);
    // 低调路径提示：短虚线、偏细、半透明；解决 F1 后出现，玩家移动一段距离后淡出
    this.drawDashedPolyline(this.guideGfx, GUIDE_PATH, 4, GUIDE_ORANGE, 0.75, 10, 12);
  }

  private createTrigger(): void {
    // 地面脉冲环在角色/道具之下，文字标签在遮挡层之上，避免被电梯亭遮挡层盖住
    const ringRoot = this.add.container(TRIGGER_CENTER.x, TRIGGER_CENTER.y).setDepth(3);
    this.triggerRing = this.add.ellipse(0, 0, 96, 64, DEST_TEAL, 0.22);
    this.triggerRing.setStrokeStyle(3, DEST_BLUE, 0.95);
    const inner = this.add.ellipse(0, 0, 62, 40, 0, 0);
    inner.setStrokeStyle(2, DEST_TEAL, 0.85);
    ringRoot.add([this.triggerRing, inner]);

    const chipRoot = this.add.container(TRIGGER_CENTER.x, TRIGGER_CENTER.y).setDepth(1400);
    const chipBg = this.add.graphics();
    chipBg.fillStyle(DEST_BLUE, 0.96);
    chipBg.fillRoundedRect(-42, -78, 84, 28, 8);
    chipBg.lineStyle(2, 0xffffff, 0.92);
    chipBg.strokeRoundedRect(-42, -78, 84, 28, 8);
    const chipText = this.add
      .text(0, -64, '地铁口', {
        fontFamily: FONT_FAMILY,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0.5);
    chipRoot.add([chipBg, chipText]);

    if (!this.host.isReducedMotion()) {
      this.tweens.add({
        targets: this.triggerRing,
        scaleX: { from: 0.9, to: 1.14 },
        scaleY: { from: 0.9, to: 1.14 },
        alpha: { from: 0.9, to: 0.35 },
        duration: 1100,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  private createF1Marker(): void {
    const root = this.add.container(F1_ANCHOR.x, F1_ANCHOR.y).setDepth(5);
    const pulse = this.add.ellipse(0, 6, 80, 44, GUIDE_ORANGE, 0.2);
    pulse.setStrokeStyle(3, GUIDE_ORANGE, 0.95);

    // 标签放在台阶面下方，避开从平台靠近的角色
    const chip = this.add.graphics();
    chip.fillStyle(AMBER, 1);
    chip.fillRoundedRect(-47, 24, 94, 32, 9);
    chip.lineStyle(2.5, INK, 1);
    chip.strokeRoundedRect(-47, 24, 94, 32, 9);
    const label = this.add
      .text(0, 40, 'F1 · 台阶', {
        fontFamily: FONT_FAMILY,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#182c47',
      })
      .setOrigin(0.5, 0.5);

    root.add([pulse, chip, label]);
    this.f1Marker = root;

    if (!this.host.isReducedMotion()) {
      this.f1Pulse = this.tweens.add({
        targets: pulse,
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
          g.lineBetween(
            a.x + ux * dist,
            a.y + uy * dist,
            a.x + ux * (dist + step),
            a.y + uy * (dist + step),
          );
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

  // ---------------------------------------------------------------------------
  // 对外 API（WalkApp 调用）
  // ---------------------------------------------------------------------------
  setF1Resolved(resolved: boolean): void {
    if (this.f1Resolved === resolved) return;
    this.f1Resolved = resolved;
    this.f1Marker.setVisible(!resolved);
    if (resolved) {
      this.f1Pulse?.stop();
      this.guideFadeDist = 0;
      this.guideFading = false;
      this.guideGfx.setVisible(true);
      this.tweens.killTweensOf(this.guideGfx);
      if (this.host.isReducedMotion()) {
        this.guideGfx.setAlpha(0.65);
      } else {
        this.guideGfx.setAlpha(0);
        this.tweens.add({ targets: this.guideGfx, alpha: 0.68, duration: 420, ease: 'Sine.easeOut' });
      }
    }
    this.reportedProx = false;
    this.host.onProximity({ dist: Infinity, near80: false, front56: false });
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
  // 帧更新：移动、碰撞、朝向、角色帧/轮辐动画、镜头、区域判定
  // ---------------------------------------------------------------------------
  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, MAX_FRAME_DT);
    this.t += dt;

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
      const moved = this.moveWithSlide(dx, dy, this.f1Resolved);
      if (moved > 0) {
        this.charRoot.setPosition(this.player.x, this.player.y);
        this.charRoot.setDepth(this.player.y + 0.01);
        this.updateGuideFade(moved);
      }
    }

    this.updateCharacterAnim(dt, allowed);

    if (allowed) {
      this.updateCamera(dt);

      if (!this.f1Resolved) {
        const prox = getF1Proximity(this.player.x, this.player.y);
        this.host.onProximity(prox);
        this.reportedProx = true;
      } else if (this.reportedProx) {
        this.reportedProx = false;
        this.host.onProximity({ dist: Infinity, near80: false, front56: false });
      }

      if (!this.destinationNotified && inTriggerRect(this.player.x, this.player.y)) {
        this.destinationNotified = true;
        this.host.onReachDestination();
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
  private moveWithSlide(dx: number, dy: number, stepsOpen: boolean): number {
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
      if (canStand(x + sx, y + sy, stepsOpen)) {
        this.player.x = x + sx;
        this.player.y = y + sy;
        continue;
      }
      for (const [cx, cy] of candidates) {
        if (canStand(x + cx, y + cy, stepsOpen)) {
          this.player.x = x + cx;
          this.player.y = y + cy;
          break;
        }
      }
    }
    return Math.hypot(this.player.x - startX, this.player.y - startY);
  }

  private updateGuideFade(moved: number): void {
    if (!this.f1Resolved || !this.guideGfx.visible || this.guideFading) return;
    this.guideFadeDist += moved;
    if (this.guideFadeDist < GUIDE_FADE_MOVE) return;
    this.guideFading = true;
    if (this.host.isReducedMotion()) {
      this.guideGfx.setAlpha(0);
      this.guideGfx.setVisible(false);
    } else {
      this.tweens.add({
        targets: this.guideGfx,
        alpha: 0,
        duration: 900,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          this.guideGfx.setVisible(false);
        },
      });
    }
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

  private updateCamera(dt: number): void {
    const px = this.player.x;
    const py = this.player.y;
    const halfW = CAM_DEAD_W / 2;
    const halfH = CAM_DEAD_H / 2;
    let tx = this.camCenter.x;
    let ty = this.camCenter.y;
    if (px > this.camCenter.x + halfW) tx = px - halfW;
    else if (px < this.camCenter.x - halfW) tx = px + halfW;
    if (py > this.camCenter.y + halfH) ty = py - halfH;
    else if (py < this.camCenter.y - halfH) ty = py + halfH;

    const clampedTarget = clampCameraCenter(tx, ty);
    if (this.host.isReducedMotion()) {
      // 减少动态效果：关闭镜头平滑，直接对准目标（仍在场景内夹取）
      this.camCenter.x = clampedTarget.x;
      this.camCenter.y = clampedTarget.y;
    } else {
      const k = 1 - Math.exp(-CAM_FOLLOW_RATE * dt);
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
