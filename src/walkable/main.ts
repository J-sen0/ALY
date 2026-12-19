// 可操控等距切片入口：由 ?mode=walkable 动态加载，独立于旧 DOM 原型
import './walkable.css';
import { WalkApp } from './WalkApp';

export function startWalkable(): void {
  const app = new WalkApp();
  app.start();
}
