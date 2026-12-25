// 《一平方米》可走切片入口：按关卡注册表注入配置（默认第一关；?mode=walkable 兼容语义不变）
import './walkable.css';
import { WalkApp } from './WalkApp';
import { resolveLevelFromSearch } from './levels';

export function startWalkable(): void {
  const level = resolveLevelFromSearch(window.location.search);
  const app = new WalkApp(level);
  app.start();
}
