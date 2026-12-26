// 关卡选择面板与关卡跳转：切关统一走整页跳转，保证新关卡从干净状态启动。
import { LEVEL_META, LEVEL_ORDER } from './levels/meta';
import { isLevelCleared } from './progress';

export function levelSelectUrl(): string {
  return window.location.pathname;
}

export function levelUrl(levelId: string): string {
  const meta = LEVEL_META[levelId];
  const param = meta?.urlParam ?? levelId;
  return `${window.location.pathname}?level=${encodeURIComponent(param)}`;
}

export function goToLevel(levelId: string): void {
  window.location.assign(levelUrl(levelId));
}

export function goToLevelSelect(): void {
  window.location.assign(levelSelectUrl());
}

export function mountLevelSelect(): void {
  document.title = '一平方米 · 选择关卡';
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) {
    metaDesc.setAttribute(
      'content',
      '《一平方米》可走切片：选择第一关「家 → 地铁站」或第二关「校门 → 教学楼」。',
    );
  }
  const oldApp = document.getElementById('app');
  if (oldApp) oldApp.style.display = 'none';

  const cards = LEVEL_ORDER.map((id) => {
    const meta = LEVEL_META[id];
    const cleared = isLevelCleared(id);
    const status = cleared ? '已通关' : '未通关';
    const statusClass = cleared ? 'is-cleared' : 'is-uncleared';
    const statusMark = cleared ? '✓ ' : '';
    return `
      <button
        type="button"
        class="wlevel-card${cleared ? ' is-cleared' : ''}"
        data-level="${id}"
        aria-label="${meta.label} ${meta.title}，${status}，进入关卡"
      >
        <span class="wlevel-card-top">
          <span class="wlevel-badge">${meta.label}</span>
          <span class="wlevel-status ${statusClass}">${statusMark}${status}</span>
        </span>
        <span class="wlevel-title">${meta.title}</span>
        <span class="wlevel-desc">${meta.summary}</span>
        <span class="wlevel-enter">进入关卡 →</span>
      </button>`;
  }).join('');

  const root = document.createElement('div');
  root.id = 'walk-root';
  root.className = 'wselect-root';
  root.innerHTML = `
    <main class="wselect" aria-labelledby="wselect-title">
      <div class="wselect-card">
        <div class="wselect-kicker">《一平方米》 · 可走切片</div>
        <h1 id="wselect-title" class="wselect-title">选择关卡</h1>
        <p class="wselect-lead">两段日常的路：从家到地铁站，从校门到教学楼。按 <kbd>Tab</kbd> 切换卡片、<kbd>Enter</kbd> 进入关卡。</p>
        <div class="wselect-grid">${cards}</div>
        <p class="wselect-foot">通关标记只保存在本机浏览器；没有失败，也没有倒计时。</p>
      </div>
    </main>
  `;
  document.body.appendChild(root);

  const cardsEls = [...root.querySelectorAll<HTMLButtonElement>('.wlevel-card')];

  const syncClearedMarks = (): void => {
    for (const card of cardsEls) {
      const id = card.dataset.level;
      const meta = id ? LEVEL_META[id] : undefined;
      if (!id || !meta) continue;
      const cleared = isLevelCleared(id);
      const status = cleared ? '已通关' : '未通关';
      card.classList.toggle('is-cleared', cleared);
      card.setAttribute('aria-label', `${meta.label} ${meta.title}，${status}，进入关卡`);
      const badge = card.querySelector<HTMLElement>('.wlevel-status');
      if (badge) {
        badge.className = `wlevel-status ${cleared ? 'is-cleared' : 'is-uncleared'}`;
        badge.textContent = `${cleared ? '✓ ' : ''}${status}`;
      }
    }
  };

  // 从关卡返回或浏览器 bfcache 恢复时，按 localStorage 重算通关标记，避免显示旧状态
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) syncClearedMarks();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncClearedMarks();
  });

  for (const card of cardsEls) {
    card.addEventListener('click', () => {
      const id = card.dataset.level;
      if (id) goToLevel(id);
    });
  }
}
