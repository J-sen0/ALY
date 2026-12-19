// 「可操控等距切片」Phaser 场景：
// 背景整图 + 多边形可行走区域 + 角色（4 方向 2 帧精灵图：左右 A/B 行走，正面/背面 A 帧 + 起伏）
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

// 角色精灵图：1680×1040，横向 2 帧（各 840×1040）。
// 锚点：A 帧 (420,1000)、B 帧 (1260,1000) → 两帧的帧内局部锚点均为 (420,1000)。
// 成品 PNG 已是透明底并烘焙约 10px 轮廓（缩放 0.18 后约 2px），无需运行时去底/描边。
const CHAR_FRAME_W = 840;
const CHAR_FRAME_H = 1040;
const CHAR_ANCHOR_X = 420;
const CHAR_ANCHOR_Y = 1000;
const CHAR_SCALE = 0.18; // 约 960px 角色高 → 场景内约 170px
const CHAR_WALK_FPS = 9; // 左右行走 A/B 帧交替（约 8–10fps）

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

/** 各方向车轮毂位置（840 宽 A 帧内源坐标 → 相对锚点、缩放后像素）：用于轮辐旋转占位 */
const SPOKE_HUBS: Record<Facing, readonly Hub[]> = {
  front: [
    { x: (263 - CHAR_ANCHOR_X) * CHAR_SCALE, y: (787 - CHAR_ANCHOR_Y) * CHAR_SCALE, rx: 35, ry: 35 },
    { x: (507 - CHAR_ANCHOR_X) * CHAR_SCALE, y: (903 - CHAR_ANCHOR_Y) * CHAR_SCALE, rx: 10, ry: 10 },
  ],
  back: [
    { x: (263 - CHAR_ANCHOR_X) * CHAR_SCALE, y: (787 - CHAR_ANCHOR_Y) * CHAR_SCALE, rx: 34, ry: 34 },
    { x: (648 - CHAR_ANCHOR_X) * CHAR_SCALE, y: (787 - CHAR_ANCHOR_Y) * CHAR_SCALE, rx: 34, ry: 34 },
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
    // 1680×1040 精灵图：按 840×1040 切 2 帧（索引 0 = A 帧，1 = B 帧）
    for (const dir of DIRECTIONS) {
      this.load.spritesheet(`hero-${dir}`, `${ART_BASE}hero-${dir}-2f.png`, {
        frameWidth: CHAR_FRAME_W,
        frameHeight: CHAR_FRAME_H,
      });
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
    this.charRoot = this.add.container(this.player.x, this.player.y).setDepth(20);
    // 硬边椭圆投影（不烘进精灵）
    const shadow = this.add.ellipse(0, 2, 78, 20, INK, 0.2);
    this.charSprite = this.add.image(0, 0, 'hero-front', 0);
    // 锚点：A 帧 (420,1000)、B 帧 (1260,1000) → 帧内局部锚点均为 (420,1000)
    this.charSprite.setOrigin(CHAR_ANCHOR_X / CHAR_FRAME_W, CHAR_ANCHOR_Y / CHAR_FRAME_H);
    this.charSprite.setScale(CHAR_SCALE);
    this.charDir = 'front';
    this.charFrame = 0;
    this.spokes = this.add.graphics();
    this.charRoot.add([shadow, this.charSprite, this.spokes]);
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
    this.walkFrameTime = 0;
    this.vx = 0;
    this.vy = 0;
    this.charRoot.setPosition(x, y);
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
    const moving = ratio > 0.06 && allowed;
    const side = this.facing === 'left' || this.facing === 'right';

    let bob = 0;
    let frame = 0;
    if (!reduced) {
      if (moving) {
        if (side) {
          // 左右：A/B 两帧交替（约 9fps）
          this.walkFrameTime += dt;
          frame = Math.floor(this.walkFrameTime * CHAR_WALK_FPS) % 2;
        } else {
          // 正面/背面：B 帧为占位（朝向错误），只用 A 帧 + 引擎起伏
          bob = -Math.abs(Math.sin(this.t * Math.PI * 2 * 2.4)) * 2 * ratio;
        }
        this.wheelAngle += dt * Math.max(0.6, speed) * 0.065;
      } else {
        // 待机：轻微呼吸
        this.walkFrameTime = 0;
        bob = Math.sin(this.t * Math.PI * 2 * 1.1) * 0.8;
      }
    } else {
      this.walkFrameTime = 0;
    }
    this.applyCharVisual(this.facing, frame);
    this.charSprite.y = bob;
    this.spokes.y = bob * 0.6;
    this.spokes.clear();
    if (reduced || !moving) return;

    const alpha = 0.16 + 0.26 * ratio;
    this.spokes.lineStyle(1.1, 0x212f3b, alpha);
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
