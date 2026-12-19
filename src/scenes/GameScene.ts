import Phaser from 'phaser';
import { FONT_FAMILY, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { BUS_SCENE_READY, bus } from '../game/bus';
import {
  MAP_LAYOUT,
  POINTS,
  POINT_ORDER,
  pointPos,
  routeAPoints,
  routeBPoints,
  sharedRoutePoints,
  type FrictionId,
  type Vec2,
} from '../game/level1';
import type { MapView, MoveRequest } from '../game/view';

const MAP_COLORS = {
  ground: 0x0b141d,
  grid: 0x152434,
  park: 0x122722,
  parkEdge: 0x1f433a,
  tree: 0x235040,
  building: 0x1a2b3c,
  buildingEdge: 0x2d465d,
  buildingWindow: 0x36526d,
  compound: 0x0f1c28,
  compoundEdge: 0x22384d,
  road: 0x182838,
  roadEdge: 0x27405a,
  bridge: 0x152634,
  bridgeEdge: 0x243c50,
  station: 0x123039,
  stationEdge: 0x3b8a8f,
  stationInner: 0x0d222a,
  stationLine: 0x2f6b73,
  routeShared: 0x5b7894,
  routeA: 0xf5b84d,
  routeB: 0x9bb7ff,
  markerPendingFill: 0x1a2a3a,
  markerPendingEdge: 0x6a86a0,
  markerPendingText: 0xd2deea,
  markerCurrentFill: 0xf2f6fa,
  markerCurrentText: 0x0b141d,
  markerDoneFill: 0x1e3a46,
  markerDoneEdge: 0x6fd6c4,
  markerDoneText: 0x6fd6c4,
  markerSkippedFill: 0x101a24,
  markerSkippedEdge: 0x3b4c5d,
  markerSkippedText: 0x7b8ea1,
  accent: 0x6fd6c4,
  accentDark: 0x082028,
} as const;

type MarkerStatus = 'pending' | 'current' | 'resolved' | 'skipped';

interface MarkerRefs {
  container: Phaser.GameObjects.Container;
  disc: Phaser.GameObjects.Arc;
  idText: Phaser.GameObjects.Text;
  label: Phaser.GameObjects.Text;
  pulse: Phaser.GameObjects.Arc;
}

interface MoveState {
  points: Vec2[];
  segDurs: number[];
  segIdx: number;
  segTime: number;
  hold: {
    waypointIndex: number;
    duration: number;
    remaining: number;
    armed: boolean;
    note: string;
    bubble: string;
  } | null;
  onDone: () => void;
}

/**
 * 第一关 2D 俯视地图场景：
 * 只负责地图绘制、摩擦点状态标记与 1m² 角色标记的移动动画；
 * 玩法状态与计数器全部由 DOM 控制层（App）驱动。
 */
export class GameScene extends Phaser.Scene {
  private routesGfx!: Phaser.GameObjects.Graphics;
  private routeALabel!: Phaser.GameObjects.Text;
  private routeBLabel!: Phaser.GameObjects.Text;
  private markers = new Map<FrictionId, MarkerRefs>();
  private token!: Phaser.GameObjects.Container;
  private tokenHalo!: Phaser.GameObjects.Arc;

  private view: MapView = {
    route: 'A',
    resolved: [],
    current: 'F1',
    skipped: [],
    finished: false,
  };

  private currentMove: MoveState | null = null;

  /** 途经已处理点时回调（用于弹出“不重复计费”提示） */
  public onPassHandled: ((note: string) => void) | null = null;

  constructor() {
    super('Game');
  }

  create(): void {
    this.drawStaticMap();
    this.routesGfx = this.add.graphics().setDepth(3);
    this.createRouteLabels();
    this.createMarkers();
    this.createToken();
    this.applyView(this.view);
    this.resetToken(MAP_LAYOUT.home.x, MAP_LAYOUT.home.y);
    bus.emit(BUS_SCENE_READY, this);
  }

  // ---------------------------------------------------------------------------
  // 静态地图绘制（占位美术：扁平色块 + 简单图标 + 清晰文字）
  // ---------------------------------------------------------------------------
  private drawStaticMap(): void {
    const g = this.add.graphics().setDepth(0);

    // 地面与淡网格
    g.fillStyle(MAP_COLORS.ground, 1);
    g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    g.lineStyle(1, MAP_COLORS.grid, 0.55);
    for (let x = 0; x <= GAME_WIDTH; x += 40) g.lineBetween(x, 0, x, GAME_HEIGHT);
    for (let y = 0; y <= GAME_HEIGHT; y += 40) g.lineBetween(0, y, GAME_WIDTH, y);

    // 街心公园（底部，选择面板收起时可见）
    g.fillStyle(MAP_COLORS.park, 1);
    g.fillRoundedRect(26, 384, 372, 142, 16);
    g.lineStyle(2, MAP_COLORS.parkEdge, 1);
    g.strokeRoundedRect(26, 384, 372, 142, 16);
    const trees: Array<[number, number, number]> = [
      [62, 428, 11],
      [104, 470, 13],
      [150, 420, 10],
      [196, 476, 12],
      [242, 432, 11],
      [292, 478, 12],
      [336, 430, 10],
      [364, 468, 9],
    ];
    for (const [tx, ty, r] of trees) {
      g.fillStyle(0x1b3d32, 1);
      g.fillCircle(tx, ty, r);
      g.fillStyle(MAP_COLORS.tree, 1);
      g.fillCircle(tx - 2, ty - 2, r * 0.62);
    }
    this.add
      .text(48, 398, '街心公园', {
        fontFamily: FONT_FAMILY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#4d7c70',
      })
      .setDepth(1);

    // 小区范围
    g.fillStyle(MAP_COLORS.compound, 1);
    g.fillRoundedRect(26, 82, 190, 196, 14);
    g.lineStyle(2, MAP_COLORS.compoundEdge, 1);
    g.strokeRoundedRect(26, 82, 190, 196, 14);
    this.drawBuilding(g, 42, 98, 58, 56);
    this.drawBuilding(g, 112, 92, 78, 60);
    this.drawBuilding(g, 44, 170, 68, 52);
    this.drawBuilding(g, 128, 164, 56, 54);
    this.add
      .text(198, 104, '小区', {
        fontFamily: FONT_FAMILY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#7e97ae',
      })
      .setOrigin(1, 0)
      .setDepth(1);

    // 其它街区建筑
    this.drawBuilding(g, 232, 198, 86, 72);
    this.drawBuilding(g, 392, 196, 136, 76);
    this.drawBuilding(g, 528, 178, 66, 60);
    this.drawBuilding(g, 232, 82, 82, 36, false);
    this.drawBuilding(g, 392, 82, 150, 36, false);
    this.drawBuilding(g, 604, 82, 150, 36, false);
    // 商铺小标牌
    this.add
      .text(275, 206, '商铺', {
        fontFamily: FONT_FAMILY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#6f879e',
      })
      .setOrigin(0.5, 0)
      .setDepth(1);
    this.add
      .text(460, 204, '街区', {
        fontFamily: FONT_FAMILY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#6f879e',
      })
      .setOrigin(0.5, 0)
      .setDepth(1);

    // 道路（人行道 + B 路线街道 + 北侧街道）
    g.fillStyle(MAP_COLORS.road, 1);
    g.fillRoundedRect(74, 288, 730, 40, 6);
    g.lineStyle(1.5, MAP_COLORS.roadEdge, 1);
    g.lineBetween(78, 288, 802, 288);
    g.lineBetween(78, 328, 802, 328);
    g.fillStyle(MAP_COLORS.road, 1);
    g.fillRect(334, 132, 36, 198);
    g.fillRect(334, 132, 472, 36);
    g.lineStyle(1.5, MAP_COLORS.roadEdge, 1);
    g.lineBetween(334, 168, 806, 168);
    g.lineBetween(334, 132, 806, 132);
    g.lineBetween(334, 132, 334, 330);
    g.lineBetween(370, 132, 370, 330);

    // 人行道上的行道树（小圆点）
    for (const tx of [140, 226, 360, 486, 640, 770]) {
      g.fillStyle(0x214536, 1);
      g.fillCircle(tx, 282, 5);
    }

    // A 路线：进站天桥桥面
    const bridgePts = [
      pointPos('F4'),
      pointPos('F5'),
      pointPos('F6'),
      MAP_LAYOUT.stationAEntrance,
    ];
    this.strokePolyline(g, bridgePts, 26, MAP_COLORS.bridgeEdge, 1, 8);
    this.strokePolyline(g, bridgePts, 20, MAP_COLORS.bridge, 1, 8);
    // 桥面栏杆刻度
    g.lineStyle(1.5, MAP_COLORS.bridgeEdge, 0.9);
    const segments = bridgePts.length - 1;
    for (let i = 0; i < segments; i++) {
      const a = bridgePts[i];
      const b = bridgePts[i + 1];
      const steps = Math.max(2, Math.round(Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y) / 22));
      const nx = -(b.y - a.y);
      const ny = b.x - a.x;
      const len = Math.hypot(nx, ny) || 1;
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const px = a.x + (b.x - a.x) * t;
        const py = a.y + (b.y - a.y) * t;
        g.lineBetween(px + (nx / len) * 10, py + (ny / len) *10, px - (nx / len) * 10, py - (ny / len) * 10);
      }
    }

    // 地铁站
    g.fillStyle(MAP_COLORS.station, 1);
    g.fillRoundedRect(806, 96, 140, 244, 16);
    g.lineStyle(2, MAP_COLORS.stationEdge, 1);
    g.strokeRoundedRect(806, 96, 140, 244, 16);
    g.fillStyle(MAP_COLORS.stationInner, 1);
    g.fillRoundedRect(824, 146, 104, 164, 10);
    // 站台轨道示意线
    g.lineStyle(2, MAP_COLORS.stationLine, 0.8);
    g.lineBetween(838, 286, 914, 286);
    g.lineBetween(838, 298, 914, 298);
    // 出入口缺口
    g.fillStyle(MAP_COLORS.accent, 1);
    g.fillRoundedRect(800, 236, 14, 16, 3);
    g.fillRoundedRect(800, 156, 14, 16, 3);
    // M 图标
    g.fillStyle(MAP_COLORS.accent, 1);
    g.fillCircle(828, 116, 11);
    // 标题与站点标注
    this.add
      .text(844, 116, '地铁站', {
        fontFamily: FONT_FAMILY,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#eef6f7',
      })
      .setOrigin(0, 0.5)
      .setDepth(1);
    this.add
      .text(828, 116, 'M', {
        fontFamily: FONT_FAMILY,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#082028',
      })
      .setOrigin(0.5)
      .setDepth(2);
    this.add
      .text(838, 244, 'A 口', {
        fontFamily: FONT_FAMILY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#cfe6e8',
      })
      .setOrigin(0, 0.5)
      .setDepth(1);
    this.add
      .text(838, 164, 'B 口', {
        fontFamily: FONT_FAMILY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#cfe6e8',
      })
      .setOrigin(0, 0.5)
      .setDepth(1);
    this.add
      .text(876, 322, '站厅 / 站台', {
        fontFamily: FONT_FAMILY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#9fd7db',
      })
      .setOrigin(0.5)
      .setDepth(1);
    this.add
      .text(876, 184, '进站方向', {
        fontFamily: FONT_FAMILY,
        fontSize: '11px',
        color: '#5f8e94',
      })
      .setOrigin(0.5)
      .setDepth(1);
    // 站厅内向上箭头
    g.lineStyle(2, 0x3b7f85, 0.9);
    g.lineBetween(876, 216, 876, 198);
    g.lineBetween(876, 198, 870, 204);
    g.lineBetween(876, 198, 882, 204);

    // 家（单元楼）
    g.fillStyle(0x1c3d48, 1);
    g.fillRoundedRect(42, 238, 86, 48, 8);
    g.lineStyle(2, 0x4c9a99, 1);
    g.strokeRoundedRect(42, 238, 86, 48, 8);
    // 屋顶
    g.fillStyle(0x4c9a99, 1);
    g.fillTriangle(52, 239, 118, 239, 85, 220);
    // 门
    g.fillStyle(MAP_COLORS.accent, 1);
    g.fillRoundedRect(76, 272, 18, 14, 3);
    this.add
      .text(85, 252, '家', {
        fontFamily: FONT_FAMILY,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#f2f6fa',
      })
      .setOrigin(0.5)
      .setDepth(1);

    // 起点 / 终点小标注
    this.add
      .text(85, 360, '起点 · 家', {
        fontFamily: FONT_FAMILY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#7e9bb4',
      })
      .setOrigin(0.5)
      .setDepth(1);
    this.add
      .text(876, 360, '终点 · 站厅 / 站台', {
        fontFamily: FONT_FAMILY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#7e9bb4',
      })
      .setOrigin(0.5)
      .setDepth(1);
  }

  private drawBuilding(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    windows = true,
  ): void {
    g.fillStyle(MAP_COLORS.building, 1);
    g.fillRoundedRect(x, y, w, h, 8);
    g.lineStyle(1.5, MAP_COLORS.buildingEdge, 1);
    g.strokeRoundedRect(x, y, w, h, 8);
    if (!windows) return;
    g.fillStyle(MAP_COLORS.buildingWindow, 0.9);
    const cols = Math.max(2, Math.floor((w - 16) / 16));
    const rows = Math.max(1, Math.floor((h - 18) / 16));
    const stepX = (w - 16) / cols;
    const stepY = (h - 18) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        g.fillRoundedRect(x + 8 + c * stepX + 1, y + 10 + r * stepY + 1, 7, 5, 1.5);
      }
    }
  }

  private strokePolyline(
    g: Phaser.GameObjects.Graphics,
    pts: readonly Vec2[],
    width: number,
    color: number,
    alpha: number,
    radius = 0,
  ): void {
    if (pts.length < 2) return;
    g.lineStyle(width, color, alpha);
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    g.strokePath();
    if (radius > 0) {
      g.fillStyle(color, alpha);
      for (const pt of pts) g.fillCircle(pt.x, pt.y, radius);
    }
  }

  private strokeDashedPolyline(
    g: Phaser.GameObjects.Graphics,
    pts: readonly Vec2[],
    width: number,
    color: number,
    alpha: number,
    dash: number,
    gap: number,
  ): void {
    if (pts.length < 2) return;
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

  private createRouteLabels(): void {
    this.routeALabel = this.add
      .text(612, 274, 'A 路线', {
        fontFamily: FONT_FAMILY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#0b141d',
        backgroundColor: '#f5b84d',
        padding: { x: 6, y: 3 },
      })
      .setOrigin(0.5)
      .setDepth(6);

    this.routeBLabel = this.add
      .text(540, 142, 'B 路线 · 换 B 口', {
        fontFamily: FONT_FAMILY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#0b141d',
        backgroundColor: '#9bb7ff',
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(6);
  }

  private createMarkers(): void {
    for (const id of POINT_ORDER) {
      const point = POINTS[id];
      const container = this.add.container(point.map.x, point.map.y).setDepth(10);

      const pulse = this.add.circle(0, 0, 25, 0xffffff, 0);
      pulse.setStrokeStyle(2, MAP_COLORS.accent, 0.9);
      pulse.setVisible(false);
      this.tweens.add({
        targets: pulse,
        scale: { from: 0.85, to: 1.35 },
        alpha: { from: 0.9, to: 0.15 },
        duration: 900,
        repeat: -1,
        ease: 'Sine.easeOut',
      });

      const disc = this.add.circle(0, 0, 17, MAP_COLORS.markerPendingFill, 1);
      disc.setStrokeStyle(2.5, MAP_COLORS.markerPendingEdge, 1);

      const idText = this.add
        .text(0, 0, id, {
          fontFamily: FONT_FAMILY,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#d2deea',
        })
        .setOrigin(0.5);

      const label = this.add
        .text(point.map.labelDx, point.map.labelDy, '', {
          fontFamily: FONT_FAMILY,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#d2deea',
          backgroundColor: '#0b141d',
          padding: { x: 6, y: 3 },
        })
        .setOrigin(0.5);

      container.add([pulse, disc, idText, label]);
      this.markers.set(id, { container, disc, idText, label, pulse });
    }
  }

  private createToken(): void {
    this.token = this.add.container(MAP_LAYOUT.home.x, MAP_LAYOUT.home.y).setDepth(20);

    this.tokenHalo = this.add.circle(0, 0, 23, MAP_COLORS.accent, 0.16);
    const shadow = this.add.ellipse(0, 14, 30, 9, 0x000000, 0.38);
    const body = this.add.rectangle(0, 0, 24, 24, MAP_COLORS.accent, 1);
    body.setStrokeStyle(2, MAP_COLORS.accentDark, 1);

    // 简化的轮椅使用者图标（1m² 方块占位）
    const icon = this.add.graphics();
    icon.lineStyle(2, MAP_COLORS.accentDark, 1);
    icon.strokeCircle(-3, 4, 5);
    icon.fillStyle(MAP_COLORS.accentDark, 1);
    icon.fillCircle(1, -6, 2.2);
    icon.lineBetween(0, -3, -1, 2);
    icon.lineBetween(-1, 1, 4, 2);
    icon.lineBetween(4, 2, 5, 6);

    this.token.add([this.tokenHalo, shadow, body, icon]);
    this.tweens.add({
      targets: this.tokenHalo,
      scale: { from: 0.9, to: 1.18 },
      alpha: { from: 0.28, to: 0.08 },
      duration: 1100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  // ---------------------------------------------------------------------------
  // 对外 API（由 App 调用）
  // ---------------------------------------------------------------------------
  applyView(view: MapView): void {
    this.view = view;
    for (const id of POINT_ORDER) {
      const refs = this.markers.get(id);
      if (!refs) continue;
      this.styleMarker(refs, id, this.statusOf(id, view));
    }
    this.redrawRoutes();
  }

  private statusOf(id: FrictionId, view: MapView): MarkerStatus {
    if (view.resolved.includes(id)) return 'resolved';
    if (view.skipped.includes(id)) return 'skipped';
    if (view.current === id) return 'current';
    return 'pending';
  }

  private styleMarker(refs: MarkerRefs, id: FrictionId, status: MarkerStatus): void {
    const point = POINTS[id];
    refs.pulse.setVisible(status === 'current');
    switch (status) {
      case 'current':
        refs.disc.setFillStyle(MAP_COLORS.markerCurrentFill, 1);
        refs.disc.setStrokeStyle(2.5, MAP_COLORS.accent, 1);
        refs.idText.setText(id).setColor('#0b141d');
        refs.label.setText(`${id} ${point.shortName} · 当前`).setColor('#f2f6fa');
        break;
      case 'resolved':
        refs.disc.setFillStyle(MAP_COLORS.markerDoneFill, 1);
        refs.disc.setStrokeStyle(2.5, MAP_COLORS.markerDoneEdge, 1);
        refs.idText.setText('✓').setColor('#6fd6c4');
        refs.label.setText(`${id} ${point.shortName} · 已处理`).setColor('#7fe0cf');
        break;
      case 'skipped':
        refs.disc.setFillStyle(MAP_COLORS.markerSkippedFill, 1);
        refs.disc.setStrokeStyle(2, MAP_COLORS.markerSkippedEdge, 1);
        refs.idText.setText('–').setColor('#7b8ea1');
        refs.label.setText(`${id} ${point.shortName} · 未经过`).setColor('#8ba0b3');
        break;
      default:
        refs.disc.setFillStyle(MAP_COLORS.markerPendingFill, 1);
        refs.disc.setStrokeStyle(2.5, MAP_COLORS.markerPendingEdge, 1);
        refs.idText.setText(id).setColor('#d2deea');
        refs.label.setText(`${id} ${point.shortName}`).setColor('#c3d2e0');
        break;
    }
  }

  private redrawRoutes(): void {
    const g = this.routesGfx;
    if (!g) return;
    g.clear();

    // 共享路线：家 → F4
    this.strokePolyline(g, sharedRoutePoints(), 4, MAP_COLORS.routeShared, 0.9, 3.5);

    // A 路线
    const aAlpha = this.view.route === 'B' ? 0.16 : 1;
    this.strokePolyline(g, routeAPoints(), 4, MAP_COLORS.routeA, aAlpha, 3);

    // B 路线（虚线，回头经过 F3）
    const bAlpha = this.view.route === 'B' ? 1 : 0.62;
    this.strokeDashedPolyline(g, routeBPoints(), this.view.route === 'B' ? 4.5 : 3.5, MAP_COLORS.routeB, bAlpha, 11, 7);

    this.routeALabel.setAlpha(this.view.route === 'B' ? 0.28 : 1);
    this.routeBLabel.setAlpha(this.view.route === 'B' ? 1 : 0.72);
  }

  resetToken(x: number, y: number): void {
    this.cancelMove();
    this.token.setPosition(x, y);
    this.token.setVisible(true);
  }

  moveToken(request: MoveRequest, onDone: () => void): void {
    this.cancelMove();
    const pts = request.waypoints;
    if (pts.length === 0) {
      onDone();
      return;
    }
    this.token.setPosition(pts[0].x, pts[0].y);
    if (pts.length === 1) {
      onDone();
      return;
    }

    const segDurs: number[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const dist = Phaser.Math.Distance.Between(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
      // 约 720 px/s，最短 240ms，保证每个点移动可被看见又不拖沓
      segDurs.push(Math.max(240, dist / 0.72));
    }

    this.currentMove = {
      points: pts.map((p) => ({ x: p.x, y: p.y })),
      segDurs,
      segIdx: 0,
      segTime: 0,
      hold: request.hold
        ? {
            waypointIndex: request.hold.waypointIndex,
            duration: request.hold.durationMs ?? 420,
            remaining: 0,
            armed: false,
            note: request.hold.note,
            bubble: request.hold.bubble ?? request.hold.note,
          }
        : null,
      onDone,
    };
  }

  finishMoveNow(): void {
    this.finishMove(true);
  }

  cancelMove(): void {
    this.finishMove(false);
  }

  private finishMove(invokeCallback: boolean): void {
    const move = this.currentMove;
    if (!move) return;
    const end = move.points[move.points.length - 1];
    this.token.setPosition(end.x, end.y);
    this.currentMove = null;
    if (invokeCallback) move.onDone();
  }

  pauseGame(): void {
    if (!this.scene.isPaused()) this.scene.pause();
  }

  resumeGame(): void {
    if (this.scene.isPaused()) this.scene.resume();
  }

  private showMapNote(text: string, x: number, y: number): void {
    const note = this.add
      .text(x, y, text, {
        fontFamily: FONT_FAMILY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#0b141d',
        backgroundColor: '#f5b84d',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(30)
      .setAlpha(0);

    this.tweens.add({
      targets: note,
      alpha: 1,
      y: y - 8,
      duration: 180,
      ease: 'Quad.easeOut',
    });
    this.time.delayedCall(1500, () => {
      if (!note.active) return;
      this.tweens.add({
        targets: note,
        alpha: 0,
        duration: 260,
        onComplete: () => note.destroy(),
      });
    });
  }

  update(_time: number, delta: number): void {
    const move = this.currentMove;
    if (!move) return;

    // 限制单帧步长，避免切后台回来时瞬移
    let remaining = Math.min(delta, 64);
    let guard = 0;

    while (remaining > 0 && this.currentMove && guard++ < 24) {
      const m = this.currentMove;

      // 航点停留（例如 F4-B 经过已处理的 F3）
      if (m.hold && m.hold.armed && m.hold.remaining > 0) {
        const use = Math.min(remaining, m.hold.remaining);
        m.hold.remaining -= use;
        remaining -= use;
        continue;
      }

      const from = m.points[m.segIdx];
      const to = m.points[m.segIdx + 1];
      if (!to) {
        this.finishMove(true);
        return;
      }
      const dur = m.segDurs[m.segIdx];
      const left = dur - m.segTime;
      const use = Math.min(remaining, left);
      m.segTime += use;
      remaining -= use;

      const t = Math.min(1, m.segTime / dur);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      this.token.setPosition(from.x + (to.x - from.x) * eased, from.y + (to.y - from.y) * eased);

      if (t >= 1) {
        this.token.setPosition(to.x, to.y);
        m.segIdx += 1;
        m.segTime = 0;
        if (m.hold && m.segIdx === m.hold.waypointIndex && !m.hold.armed) {
          m.hold.armed = true;
          m.hold.remaining = m.hold.duration;
          this.showMapNote(m.hold.bubble, to.x + 46, to.y - 46);
          this.onPassHandled?.(m.hold.note);
        }
        if (m.segIdx >= m.points.length - 1) {
          if (m.hold && m.hold.armed && m.hold.remaining > 0) {
            // 若停留点恰为终点，等停留结束后在下一轮循环完成
            continue;
          }
          this.finishMove(true);
          return;
        }
      }
    }
  }
}
