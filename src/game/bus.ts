import Phaser from 'phaser';

// 极简事件总线：仅用于 GameScene 创建完成后通知 App 挂载
export const bus = new Phaser.Events.EventEmitter();

export const BUS_SCENE_READY = 'scene:ready';
