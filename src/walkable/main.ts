// 《一平方米》可走切片入口：?level=… / ?mode=walkable 直达关卡，无参数进入关卡选择
import './walkable.css';
import { WalkApp } from './WalkApp';
import { resolveEntryFromSearch } from './levels';
import { mountLevelSelect } from './levelSelect';

export function startWalkable(): void {
  const entry = resolveEntryFromSearch(window.location.search);
  if (entry.kind === 'select') {
    mountLevelSelect();
    return;
  }
  const app = new WalkApp(entry.level);
  app.start();
}
