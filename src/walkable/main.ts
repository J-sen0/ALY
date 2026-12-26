// 《一平方米》可走切片入口：?level=… / ?mode=walkable 直达关卡（按需加载游戏引擎与关卡配置），无参数进入关卡选择
import './walkable.css';
import { mountLevelSelect } from './levelSelect';
import { resolveEntryRouteSpec } from './levels/meta';

/** 动态加载游戏代码期间的轻量占位（复用 walkable.css 的 .wloading 样式） */
function showBoot(): HTMLElement {
  const boot = document.createElement('div');
  boot.id = 'walk-root';
  boot.innerHTML = `
    <div class="wloading" role="status" aria-live="polite">
      <div class="wloading-box">
        <div class="wloading-title">正在进入关卡…</div>
      </div>
    </div>`;
  document.body.appendChild(boot);
  return boot;
}

function showBootError(boot: HTMLElement): void {
  boot.innerHTML = `
    <div class="wloading" role="alert">
      <div class="wloading-box">
        <div class="wloading-title">关卡加载失败</div>
        <p style="margin: 10px 0 14px; font-size: 14px;">请检查网络后刷新页面重试。</p>
        <button type="button" class="wbtn wbtn-primary">重新加载</button>
      </div>
    </div>`;
  boot.querySelector('button')?.addEventListener('click', () => window.location.reload());
}

export function startWalkable(): void {
  const route = resolveEntryRouteSpec(window.location.search);
  if (route.kind === 'select') {
    mountLevelSelect();
    return;
  }
  const boot = showBoot();
  // 游戏引擎（Phaser）与关卡配置只在真正进入关卡后才加载，关卡选择页首屏保持轻量
  void Promise.all([import('./WalkApp'), import('./levels')])
    .then(([{ WalkApp }, { getLevelConfig }]) => {
      boot.remove();
      const app = new WalkApp(getLevelConfig(route.levelParam));
      app.start();
    })
    .catch((error: unknown) => {
      console.error(error);
      showBootError(boot);
    });
}
