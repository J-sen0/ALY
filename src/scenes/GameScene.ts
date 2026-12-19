import Phaser from 'phaser';
import { COLORS, FONT_FAMILY, GAME_HEIGHT, GAME_WIDTH } from '../config';

/**
 * 游戏主场景（当前为占位）：
 * 仅展示「《一平方米》开发中」标题与一个 1m × 1m 的占位方块，不包含任何玩法逻辑。
 * 玩法将在需求定稿并确认后于本场景或独立玩法场景中实现。
 */
export class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  create(): void {
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;

    // 标题
    this.add
      .text(cx, cy - 170, '《一平方米》开发中', {
        fontFamily: FONT_FAMILY,
        fontSize: '44px',
        fontStyle: 'bold',
        color: COLORS.text,
      })
      .setOrigin(0.5);

    // 占位元素：一个代表「一平方米」的方块，内含 2×2 网格
    const size = 200;
    const left = cx - size / 2;
    const top = cy - size / 2 + 10;
    const graphics = this.add.graphics();
    graphics.fillStyle(COLORS.panel, 1);
    graphics.fillRect(left, top, size, size);
    graphics.lineStyle(3, COLORS.panelStroke, 1);
    graphics.strokeRect(left, top, size, size);
    // 内部十字分割线，暗示面积与网格
    graphics.lineStyle(1, COLORS.panelStroke, 0.7);
    graphics.lineBetween(cx, top, cx, top + size);
    graphics.lineBetween(left, cy + 10, left + size, cy + 10);

    // 方块中央的尺寸标注
    this.add
      .text(cx, cy + 10, '1m × 1m', {
        fontFamily: FONT_FAMILY,
        fontSize: '20px',
        color: COLORS.accent,
      })
      .setOrigin(0.5);

    // 底部说明
    this.add
      .text(cx, GAME_HEIGHT - 56, '占位场景 · 玩法待需求定稿后实现', {
        fontFamily: FONT_FAMILY,
        fontSize: '18px',
        color: COLORS.subText,
      })
      .setOrigin(0.5);
  }
}
