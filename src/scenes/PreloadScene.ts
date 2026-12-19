import Phaser from 'phaser';
import { COLORS, FONT_FAMILY, GAME_HEIGHT, GAME_WIDTH } from '../config';

/**
 * 预加载场景：统一加载图片、音频等资源并展示加载进度。
 * 当前骨架阶段暂无正式资源，预加载完成后直接进入游戏场景。
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  preload(): void {
    // 加载提示占位：后续在此通过 this.load.image / audio 等加载正式资源，并监听 progress 事件更新进度条
    this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2, '加载中…', {
        fontFamily: FONT_FAMILY,
        fontSize: '24px',
        color: COLORS.subText,
      })
      .setOrigin(0.5);
  }

  create(): void {
    this.scene.start('Game');
  }
}
