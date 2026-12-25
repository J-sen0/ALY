// 《一平方米》第一关可走切片入口
import './walkable.css';
import { WalkApp } from './WalkApp';

export function startWalkable(): void {
  const app = new WalkApp();
  app.start();
}
