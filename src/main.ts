import Phaser from 'phaser';
import './style.css';
import { App } from './app/App';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from './config';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { GameScene } from './scenes/GameScene';

// ?mode=walkable：进入「可操控等距切片」，旧 DOM 原型与流程保持不动
if (new URLSearchParams(window.location.search).get('mode') === 'walkable') {
  void import('./walkable/main').then((mod) => mod.startWalkable());
} else {
  // 先初始化 DOM 控制层，再启动 Phaser；地图场景就绪后通过事件总线挂载
  const app = new App();
  app.start();

  const config: Phaser.Types.Core.GameConfig = {
    // 原型全部为扁平 2D 图形：显式使用 Canvas 渲染器，兼容性最好且低端设备/无 GPU 环境更流畅
    type: Phaser.CANVAS,
    parent: 'game',
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: COLORS.background,
    scale: {
      // 等比缩放并居中，舞台容器保持 16:9
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    render: {
      antialias: true,
    },
    scene: [BootScene, PreloadScene, GameScene],
  };

  new Phaser.Game(config);
}
