// 「可操控等距切片」Phaser 场景：
// 背景整图 + 多边形可行走区域 + 角色（4 方向静态图 + 2px 描边 + 起伏/轮辐占位）
// + 轻微跟随镜头 + F1 标记 / 地铁口触发区 / 引导线。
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
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", "Noto Sans CJK SC", system-ui, sans-serif';

const DIRECTIONS: readonly Facing[] = ['front', 'back', 'left', 'right'];

// 角色方向图：cell 720×1040，锚点 (360,1000)，缩到约 170px 高（0.18）
const CHAR_SCALE = 0.18;
const PAD = 2;
const TEX_W = Math.ceil(720 * CHAR_SCALE) + PAD * 2; // 134
const TEX_H = Math.ceil(1040 * CHAR_SCALE) + PAD * 2; // 192
const ANCHOR_X = PAD + 360 * CHAR_SCALE;
const ANCHOR_Y = PAD + 1000 * CHAR_SCALE;

const OUTLINE_COLOR = { r: 0x21, g: 0x2f, b: 0x3b } as const; // #212F3B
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

/** 各方向车轮毂位置（相对锚点，缩放后像素）：用于占位轮辐旋转 */
const SPOKE_HUBS: Record<Facing, readonly Hub[]> = {
  front: [
    { x: (162 - 360) * CHAR_SCALE, y: (770 - 1000) * CHAR_SCALE, rx: 9, ry: 36 },
    { x: (558 - 360) * CHAR_SCALE, y: (775 - 1000) * CHAR_SCALE, rx: 9, ry: 36 },
  ],
  back: [
    { x: (152 - 360) * CHAR_SCALE, y: (785 - 1000) * CHAR_SCALE, rx: 9, ry: 36 },
    { x: (578 - 360) * CHAR_SCALE, y: (785 - 1000) * CHAR_SCALE, rx: 9, ry: 36 },
  ],
  left: [
    { x: (452 - 360) * CHAR_SCALE, y: (800 - 1000) * CHAR_SCALE, rx: 33, ry: 33 },
    { x: (268 - 360) * CHAR_SCALE, y: (942 - 1000) * CHAR_SCALE, rx: 8, ry: 8 },
  ],
  right: [
    { x: (270 - 360) * CHAR_SCALE, y: (800 - 1000) * CHAR_SCALE, rx: 33, ry: 33 },
    { x: (472 - 360) * CHAR_SCALE, y: (946 - 1000) * CHAR_SCALE, rx: 8, ry: 8 },
  ],
};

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
    this.load.image('walk-bg', `${ART_BASE}level1-bg-clean.jpg`);
    for (const dir of DIRECTIONS) {
      this.load.image(`char-src-${dir}`, `${ART_BASE}character-dir-${dir}.png`);
    }
  }

  create(): void {
    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
    this.cameras.main.setBackgroundColor('#FAF5E3');

    // 背景整图（2560×1440，1:1 世界像素）
    this.add
      .image(0, 0, 'walk-bg')
      .setOrigin(0, 0)
      .setDisplaySize(WORLD_W, WORLD_H)
      .setDepth(0);

    this.createGuide();
    this.createTrigger();
    this.createF1Marker();
    this.createCharacter();

    this.placePlayer(SPAWN.x, SPAWN.y, 'front', true);
    this.host.onSceneReady(this);
  }

  // ---------------------------------------------------------------------------
  // 场景对象
  // ---------------------------------------------------------------------------
  private createGuide(): void {
    this.guideGfx = this.add.graphics().setDepth(2);
    this.guideGfx.setAlpha(0);
    this.drawDashedPolyline(this.guideGfx, GUIDE_PATH, 5, GUIDE_ORANGE, 0.55, 16, 14);
  }

  private createTrigger(): void {
    const root = this.add.container(TRIGGER_CENTER.x, TRIGGER_CENTER.y).setDepth(4);
    this.triggerRing = this.add.ellipse(0, 0, 96, 64, DEST_TEAL, 0.22);
    this.triggerRing.setStrokeStyle(3, DEST_BLUE, 0.95);
    const inner = this.add.ellipse(0, 0, 62, 40, 0, 0);
    inner.setStrokeStyle(2, DEST_TEAL, 0.85);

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

    root.add([this.triggerRing, inner, chipBg, chipText]);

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
    const root = this.add.container(F1_ANCHOR.x, F1_ANCHOR.y).setDepth(8);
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
    for (const dir of DIRECTIONS) {
      this.buildCharTexture(`char-${dir}`, `char-src-${dir}`);
    }

    this.charRoot = this.add.container(this.player.x, this.player.y).setDepth(20);
    // 硬边椭圆投影（不烘进精灵）
    const shadow = this.add.ellipse(0, 2, 78, 20, INK, 0.2);
    this.charSprite = this.add.image(0, 0, 'char-front');
    this.charSprite.setOrigin(ANCHOR_X / TEX_W, ANCHOR_Y / TEX_H);
    this.spokes = this.add.graphics();
    this.charRoot.add([shadow, this.charSprite, this.spokes]);
  }

  /** 运行时处理：去米白底、清毛边、加 2px 深色描边 */
  private buildCharTexture(targetKey: string, sourceKey: string): void {
    if (this.textures.exists(targetKey)) this.textures.remove(targetKey);
    const srcImg = this.textures.get(sourceKey).getSourceImage() as HTMLImageElement;
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = TEX_W;
    srcCanvas.height = TEX_H;
    const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
    if (!sctx) return;
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(srcImg, PAD, PAD, 720 * CHAR_SCALE, 1040 * CHAR_SCALE);

    const imgData = sctx.getImageData(0, 0, TEX_W, TEX_H);
    const d = imgData.data;

    // 背景色取样（绘制区域四角平均；避开 2px 透明描边留白）
    const pad = PAD + 2;
    const corners: Array<[number, number]> = [
      [pad, pad],
      [TEX_W - 1 - pad, pad],
      [pad, TEX_H - 1 - pad],
      [TEX_W - 1 - pad, TEX_H - 1 - pad],
    ];
    let br = 0;
    let bg = 0;
    let bb = 0;
    for (const [cx, cy] of corners) {
      const i = (cy * TEX_W + cx) * 4;
      br += d[i];
      bg += d[i + 1];
      bb += d[i + 2];
    }
    br /= corners.length;
    bg /= corners.length;
    bb /= corners.length;
    const isCream = (i: number): boolean =>
      Math.max(Math.abs(d[i] - br), Math.abs(d[i + 1] - bg), Math.abs(d[i + 2] - bb)) < 36;

    // 从边界向内泛洪去底（保留角色内部白色/肤色）
    const visited = new Uint8Array(TEX_W * TEX_H);
    const stack: number[] = [];
    const tryPush = (x: number, y: number): void => {
      if (x < 0 || y < 0 || x >= TEX_W || y >= TEX_H) return;
      const p = y * TEX_W + x;
      if (visited[p]) return;
      const i = p * 4;
      if (d[i + 3] === 0 || isCream(i)) {
        visited[p] = 1;
        stack.push(p);
      }
    };
    for (let x = 0; x < TEX_W; x++) {
      tryPush(x, 0);
      tryPush(x, TEX_H - 1);
    }
    for (let y = 0; y < TEX_H; y++) {
      tryPush(0, y);
      tryPush(TEX_W - 1, y);
    }
    while (stack.length > 0) {
      const p = stack.pop() as number;
      d[p * 4 + 3] = 0;
      const x = p % TEX_W;
      const y = (p / TEX_W) | 0;
      tryPush(x + 1, y);
      tryPush(x - 1, y);
      tryPush(x, y + 1);
      tryPush(x, y - 1);
    }

    // 清掉紧贴透明区的亮色毛边（两轮）
    for (let pass = 0; pass < 2; pass++) {
      const remove: number[] = [];
      for (let y = 1; y < TEX_H - 1; y++) {
        for (let x = 1; x < TEX_W - 1; x++) {
          const i = (y * TEX_W + x) * 4;
          if (d[i + 3] === 0) continue;
          const avg = (d[i] + d[i + 1] + d[i + 2]) / 3;
          if (avg < 120) continue;
          const neighbors = [
            (y * TEX_W + x + 1) * 4,
            (y * TEX_W + x - 1) * 4,
            ((y + 1) * TEX_W + x) * 4,
            ((y - 1) * TEX_W + x) * 4,
          ];
          if (neighbors.some((q) => d[q + 3] === 0)) remove.push(i);
        }
      }
      for (const i of remove) d[i + 3] = 0;
    }

    // 2px 描边层：非实心像素半径 2px 内存在角色像素则填 #212F3B
    const outData = new Uint8ClampedArray(TEX_W * TEX_H * 4);
    const R = 2;
    for (let y = 0; y < TEX_H; y++) {
      for (let x = 0; x < TEX_W; x++) {
        const i = (y * TEX_W + x) * 4;
        if (d[i + 3] >= 128) continue;
        let hit = false;
        for (let oy = -R; oy <= R && !hit; oy++) {
          for (let ox = -R; ox <= R; ox++) {
            if (ox * ox + oy * oy > 4.3) continue;
            const nx = x + ox;
            const ny = y + oy;
            if (nx < 0 || ny < 0 || nx >= TEX_W || ny >= TEX_H) continue;
            if (d[(ny * TEX_W + nx) * 4 + 3] >= 128) {
              hit = true;
              break;
            }
          }
        }
        if (hit) {
          outData[i] = OUTLINE_COLOR.r;
          outData[i + 1] = OUTLINE_COLOR.g;
          outData[i + 2] = OUTLINE_COLOR.b;
          outData[i + 3] = 255;
        }
      }
    }

    const charCanvas = document.createElement('canvas');
    charCanvas.width = TEX_W;
    charCanvas.height = TEX_H;
    const cctx = charCanvas.getContext('2d');
    if (!cctx) return;
    cctx.putImageData(imgData, 0, 0);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = TEX_W;
    outCanvas.height = TEX_H;
    const octx = outCanvas.getContext('2d');
    if (!octx) return;
    octx.putImageData(new ImageData(outData, TEX_W, TEX_H), 0, 0);
    octx.drawImage(charCanvas, 0, 0);

    this.textures.addCanvas(targetKey, outCanvas);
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
      this.guideGfx.setVisible(true);
      if (this.host.isReducedMotion()) {
        this.guideGfx.setAlpha(0.55);
      } else {
        this.tweens.add({ targets: this.guideGfx, alpha: 0.55, duration: 450, ease: 'Sine.easeOut' });
      }
    }
    this.reportedProx = false;
    this.host.onProximity({ dist: Infinity, near80: false, front56: false });
  }

  placePlayer(x: number, y: number, facing: Facing, snapCamera = true): void {
    this.player.x = x;
    this.player.y = y;
    this.facing = facing;
    this.vx = 0;
    this.vy = 0;
    this.charRoot.setPosition(x, y);
    this.charSprite.setTexture(`char-${facing}`);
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
  // 帧更新：移动、碰撞、朝向、占位动画、镜头、区域判定
  // ---------------------------------------------------------------------------
  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.05);
    this.t += dt;

    const allowed = this.host.isMovementAllowed();
    const move = allowed ? this.host.getMoveVector() : { x: 0, y: 0 };
    const targetVx = move.x * MOVE_SPEED;
    const targetVy = move.y * MOVE_SPEED;

    if (!allowed) {
      this.vx = 0;
      this.vy = 0;
    } else {
      // 起步/停步约 0.08s 平滑，不设惯性漂移
      const maxDelta = (MOVE_SPEED / 0.08) * dt;
      this.vx = approach(this.vx, targetVx, maxDelta);
      this.vy = approach(this.vy, targetVy, maxDelta);

      if (Math.abs(move.x) > 0.01 || Math.abs(move.y) > 0.01) {
        this.updateFacing(move.x, move.y);
      }

      const dx = this.vx * dt;
      const dy = this.vy * dt;
      const stepsOpen = this.f1Resolved;
      if (canStand(this.player.x + dx, this.player.y + dy, stepsOpen)) {
        this.player.x += dx;
        this.player.y += dy;
      } else {
        // 分轴滑动，贴边不卡死
        if (canStand(this.player.x + dx, this.player.y, stepsOpen)) this.player.x += dx;
        if (canStand(this.player.x, this.player.y + dy, stepsOpen)) this.player.y += dy;
      }
      this.charRoot.setPosition(this.player.x, this.player.y);
    }

    this.updatePlaceholderAnim(dt, allowed);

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

  private updateFacing(vx: number, vy: number): void {
    let next: Facing;
    if (Math.abs(vx) > Math.abs(vy) + 0.01) {
      next = vx > 0 ? 'right' : 'left';
    } else {
      next = vy > 0 ? 'front' : 'back';
    }
    if (next !== this.facing) {
      this.facing = next;
      this.charSprite.setTexture(`char-${next}`);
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
    const k = 1 - Math.exp(-CAM_FOLLOW_RATE * dt);
    this.camCenter.x += (clampedTarget.x - this.camCenter.x) * k;
    this.camCenter.y += (clampedTarget.y - this.camCenter.y) * k;
    this.camCenter = clampCameraCenter(this.camCenter.x, this.camCenter.y);
    this.applyCamera();
  }

  private applyCamera(): void {
    this.cameras.main.setScroll(
      Math.round(this.camCenter.x - this.cameras.main.width / 2),
      Math.round(this.camCenter.y - this.cameras.main.height / 2),
    );
  }

  private updatePlaceholderAnim(dt: number, allowed: boolean): void {
    const reduced = this.host.isReducedMotion();
    const speed = Math.hypot(this.vx, this.vy);
    const ratio = Math.min(1, speed / MOVE_SPEED);

    let bob = 0;
    if (!reduced) {
      if (ratio > 0.06) {
        // 行走：约 2.4 次/秒起伏，幅度 2px
        bob = -Math.abs(Math.sin(this.t * Math.PI * 2 * 2.4)) * 2 * ratio;
        this.wheelAngle += dt * Math.max(0.6, speed) * 0.065;
      } else {
        // 待机：轻微呼吸
        bob = Math.sin(this.t * Math.PI * 2 * 1.1) * 0.8;
      }
    }
    this.charSprite.y = bob;
    this.spokes.y = bob * 0.6;
    this.spokes.clear();
    if (reduced || ratio <= 0.06 || !allowed) return;

    const alpha = 0.24 + 0.36 * ratio;
    this.spokes.lineStyle(1.15, 0x212f3b, alpha);
    for (const hub of SPOKE_HUBS[this.facing]) {
      for (let k = 0; k < 6; k++) {
        const ang = this.wheelAngle + (k * Math.PI) / 6;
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
