import Phaser from 'phaser';

/**
 * 启动场景：负责最基础的全局初始化，完成后进入资源预加载场景。
 * 后续的存档读取、画质档位设置等可在此处接入。
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    this.scene.start('Preload');
  }
}
