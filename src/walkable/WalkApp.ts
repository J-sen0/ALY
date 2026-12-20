// 「可操控等距切片」DOM 控制层：
// HUD、F1 面板、等待跳切卡、E 风格 CG、绕楼转场、终点结算、键盘可达与焦点管理。
import Phaser from 'phaser';
import { WalkScene } from './WalkScene';
import type { WalkHost, WalkSceneApi } from './types';
import {
  F1_ANCHOR,
  SIDE_EXIT,
  STEP_BOTTOM,
  TRIGGER_CENTER,
  VIEW_H,
  VIEW_W,
  inTriggerRect,
  type Point,
  type Proximity,
} from './world';
import {
  applyF1Choice,
  createInitialCounters,
  formatHud,
  hudAriaLabel,
  timeBreakdown,
  type Counters,
  type F1Choice,
} from './state';

type Phase = 'loading' | 'playing' | 'panel' | 'wait' | 'cg' | 'transition' | 'finishing' | 'settlement';

const WAIT_MS = 1500; // 等待跳切卡自动停留 1.2–1.8s
const CG_MS = 5200; // CG 自动播放 4–6s
const CG_LINE1_DELAY = 260;
const CG_LINE2_DELAY = 2000;
const DEST_PROMPT_RADIUS = 120; // 距离地铁口触发区中心 120px 内提示「进入地铁口」

type PromptMode = 'f1' | 'dest' | null;

const MOVEMENT_CODES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

const ART_BASE = `${import.meta.env.BASE_URL}art/`;

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`缺少元素 #${id}`);
  return el as T;
}

function escapeHtml(raw: string): string {
  return raw.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

export class WalkApp implements WalkHost {
  private root!: HTMLElement;
  private phase: Phase = 'loading';
  private reducedMotion = false;

  private scene: WalkSceneApi | null = null;
  private sceneReady = false;

  private counters: Counters = createInitialCounters();
  private f1Choice: F1Choice | null = null;
  private f1Resolved = false;
  private f1AutoOpened = false;
  private destinationReached = false;
  private pendingDeltas: string[] = [];

  private pressed = new Set<string>();
  private prox: Proximity = { dist: Infinity, near80: false, front56: false };
  private destinationNear = false;
  private promptMode: PromptMode = null;
  private goalText = '';
  private legendOpen = true;

  private waitTimer: number | null = null;
  private cgTimer: number | null = null;
  private line1Timer: number | null = null;
  private line2Timer: number | null = null;
  private toastTimer: number | null = null;
  private optionIndex = 0;

  private el!: {
    stage: HTMLElement;
    game: HTMLElement;
    hud: HTMLElement;
    hudTime: HTMLElement;
    hudDetour: HTMLElement;
    hudWait: HTMLElement;
    hudHelp: HTMLElement;
    goal: HTMLElement;
    legend: HTMLElement;
    legendToggle: HTMLButtonElement;
    deltas: HTMLElement;
    pauseBadge: HTMLElement;
    prompt: HTMLElement;
    toast: HTMLElement;
    loading: HTMLElement;
    loadingTitle: HTMLElement;
    loadingBar: HTMLElement;
    loadingFill: HTMLElement;
    loadingPct: HTMLElement;
    degrade: HTMLElement;
    degradeText: HTMLElement;
    degradeRetry: HTMLButtonElement;
    panel: HTMLElement;
    optA: HTMLButtonElement;
    optB: HTMLButtonElement;
    wait: HTMLElement;
    waitSkip: HTMLButtonElement;
    cg: HTMLElement;
    cgSkip: HTMLButtonElement;
    cgLine1: HTMLElement;
    cgLine2: HTMLElement;
    fade: HTMLElement;
    settle: HTMLElement;
    settleStats: HTMLElement;
    settleEndBtn: HTMLButtonElement;
    announcer: HTMLElement;
  };

  start(): void {
    const oldApp = document.getElementById('app');
    if (oldApp) oldApp.style.display = 'none';

    this.mountShell();
    this.bindEvents();
    this.renderHud();
    this.syncReducedMotion();
    this.phase = 'loading';

    const scene = new WalkScene(this);
    new Phaser.Game({
      type: Phaser.CANVAS,
      parent: this.el.game,
      width: VIEW_W,
      height: VIEW_H,
      backgroundColor: '#FAF5E3',
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      render: {
        antialias: true,
      },
      scene: [scene],
    });

    requestAnimationFrame(this.tick);

    // 仅开发环境暴露只读调试状态，便于自动化实测
    if (import.meta.env.DEV) {
      (window as unknown as { __walkDebug?: () => unknown }).__walkDebug = () => ({
        phase: this.phase,
        counters: { ...this.counters },
        f1Choice: this.f1Choice,
        f1Resolved: this.f1Resolved,
        f1AutoOpened: this.f1AutoOpened,
        player: this.scene?.getPlayerPosition() ?? null,
        prox: { ...this.prox },
      });
    }
  }

  // ---------------------------------------------------------------------------
  // DOM 骨架
  // ---------------------------------------------------------------------------
  private mountShell(): void {
    const root = document.createElement('div');
    root.id = 'walk-root';
    root.innerHTML = `
      <div id="walk-stage" tabindex="-1">
        <div id="walk-game" aria-hidden="true"></div>
        <div id="walk-ui">
          <div class="wleft">
            <header id="walk-hud" class="whud" aria-label="行程状态">
              <div class="whud-counters">
                <div class="whud-item"><span class="whud-k">行程</span><span class="whud-v" id="whud-time">9′</span></div>
                <span class="whud-sep" aria-hidden="true"></span>
                <div class="whud-item"><span class="whud-k">绕路</span><span class="whud-v" id="whud-detour">0m</span></div>
                <span class="whud-sep" aria-hidden="true"></span>
                <div class="whud-item"><span class="whud-k">等待</span><span class="whud-v" id="whud-wait">0′</span></div>
                <span class="whud-sep" aria-hidden="true"></span>
                <div class="whud-item"><span class="whud-k">求助</span><span class="whud-v" id="whud-help">0 次</span></div>
              </div>
              <div class="wgoal-row">
                <span class="wgoal-label">目标</span>
                <span id="walk-goal" class="wgoal-text" aria-live="polite">前往单元门台阶</span>
                <button id="walk-legend-toggle" type="button" class="wlegend-toggle" aria-expanded="true" aria-controls="walk-legend">收起图例 ▴</button>
              </div>
              <div id="walk-legend" class="wlegend" role="region" aria-label="操作图例">
                <div class="wlegend-item"><kbd>WASD</kbd> / <kbd>方向键</kbd> 移动</div>
                <div class="wlegend-item"><kbd>E</kbd> / <kbd>空格</kbd> / <kbd>Enter</kbd> 交互 · <kbd>Esc</kbd> 关闭</div>
                <div class="wlegend-item"><span class="wdot wdot-guide" aria-hidden="true"></span>橙黄虚线＝路径提示（移动后淡出）</div>
                <div class="wlegend-item"><span class="wdot wdot-ring" aria-hidden="true"></span>脉冲圆环＝目标点</div>
              </div>
            </header>
            <div class="wleft-meta">
              <div id="whud-deltas" class="whud-deltas" aria-hidden="true"></div>
              <div id="walk-pause-badge" class="wpause w-hidden" role="status">计数器暂停</div>
            </div>
          </div>

          <div id="walk-prompt" class="wprompt w-hidden" role="status"></div>
          <div id="walk-toast" class="wtoast w-hidden" role="status" aria-live="polite"></div>

          <div id="walk-degrade" class="wdegrade w-hidden" role="alert">
            <span id="walk-degrade-text" class="wdegrade-text">部分素材加载失败，已切换为简化画面</span>
            <button id="walk-degrade-retry" type="button" class="wdegrade-btn">重试</button>
          </div>

          <div id="walk-loading" class="wloading" role="status" aria-live="polite">
            <div class="wloading-box">
              <div id="walk-load-title" class="wloading-title">正在加载场景…</div>
              <div id="walk-load-bar" class="wloading-bar" role="progressbar" aria-label="场景加载进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                <i id="walk-load-fill"></i>
              </div>
              <div id="walk-load-pct" class="wloading-pct">0%</div>
            </div>
          </div>

          <section id="walk-panel" class="wpanel w-hidden" role="dialog" aria-modal="true" aria-labelledby="wpanel-title" aria-describedby="wpanel-sub">
            <div class="wpanel-head">
              <h2 id="wpanel-title" class="wpanel-title">F1 · 单元门台阶</h2>
              <p id="wpanel-sub" class="wpanel-sub">3 级台阶，无坡道</p>
            </div>
            <p class="wpanel-lead">台阶就在门口。你可以：</p>
            <div class="wpanel-opts" role="radiogroup" aria-label="处理台阶的两个选择">
              <button id="walk-opt-a" type="button" class="wopt" role="radio" aria-checked="false">
                <span class="wopt-badge" aria-hidden="true">A</span>
                <span class="wopt-main">
                  <span class="wopt-title">等物业送临时坡道</span>
                  <span class="wopt-hint">物业送来临时坡道后，从台阶下去</span>
                  <span class="wopt-costs"><span class="wcost wcost-warn">等待 12 分钟</span><span class="wcost wcost-warn">求助 +1</span></span>
                </span>
              </button>
              <button id="walk-opt-b" type="button" class="wopt" role="radio" aria-checked="false">
                <span class="wopt-badge wopt-badge-b" aria-hidden="true">B</span>
                <span class="wopt-main">
                  <span class="wopt-title">绕楼后无障碍入口</span>
                  <span class="wopt-hint">走楼侧通道，接回小区路，不求助</span>
                  <span class="wopt-costs"><span class="wcost">+600m</span><span class="wcost">+10 分钟</span></span>
                </span>
              </button>
            </div>
            <div class="wpanel-foot">↑ / ↓ 选择 · Enter 确认 · Esc 关闭</div>
          </section>

          <div id="walk-wait" class="woverlay w-hidden" role="dialog" aria-modal="true" aria-labelledby="wwait-title">
            <div class="wwait-card">
              <div class="wwait-kicker">时间跳切 · 不用真的等</div>
              <h2 id="wwait-title" class="wwait-title">等待 12 分钟</h2>
              <p class="wwait-sub">时间 +12 分钟 / 求助 +1</p>
              <div class="wwait-bar" aria-hidden="true"><i id="wwait-fill"></i></div>
              <button id="wwait-skip" type="button" class="wbtn wbtn-primary">跳过（空格 / 点击）</button>
              <div class="wwait-foot">约 1.5 秒后自动继续 · 期间计数器暂停</div>
            </div>
          </div>

          <div id="walk-cg" class="wcg w-hidden" role="dialog" aria-modal="true" aria-label="在单元门口等待物业">
            <img class="wcg-img" src="${ART_BASE}style-e-cartoon-cg-elevator.jpg" alt="" />
            <div class="wcg-shade" aria-hidden="true"></div>
            <div class="wcg-top">
              <span class="wcg-pause" role="status">计数器暂停</span>
              <button id="wcg-skip" type="button" class="wcg-skip-btn">跳过（空格 / Esc / 点击）</button>
            </div>
            <div class="wcg-lines">
              <p id="wcg-line1" class="wcg-line">“门就在眼前。三级台阶，十二分钟，等一块临时坡道。”</p>
              <p id="wcg-line2" class="wcg-line">“不是轮椅过不去，是这里还没有坡道。”</p>
            </div>
          </div>

          <div id="walk-fade" class="wfade w-hidden" aria-hidden="true"></div>

          <div id="walk-settle" class="wsettle w-hidden" role="dialog" aria-modal="true" aria-labelledby="wsettle-title">
            <div class="wsettle-card">
              <div class="wsettle-kicker">本段结算</div>
              <h2 id="wsettle-title" class="wsettle-title">到达地铁口</h2>
              <dl class="wsettle-stats" id="wsettle-stats"></dl>
              <p class="wsettle-note">地铁口之后的路，这里还没做到。</p>
              <div class="wsettle-foot">
                <span class="wsettle-end">本段结束 · 谢谢你走这一段</span>
                <button id="wsettle-end-btn" type="button" class="wbtn wbtn-primary">结束试玩</button>
              </div>
            </div>
          </div>

          <div id="walk-announcer" class="wsr" aria-live="polite"></div>
        </div>
      </div>
    `;
    document.body.appendChild(root);
    this.root = root;

    this.el = {
      stage: byId('walk-stage'),
      game: byId('walk-game'),
      hud: byId('walk-hud'),
      hudTime: byId('whud-time'),
      hudDetour: byId('whud-detour'),
      hudWait: byId('whud-wait'),
      hudHelp: byId('whud-help'),
      goal: byId('walk-goal'),
      legend: byId('walk-legend'),
      legendToggle: byId<HTMLButtonElement>('walk-legend-toggle'),
      deltas: byId('whud-deltas'),
      pauseBadge: byId('walk-pause-badge'),
      prompt: byId('walk-prompt'),
      toast: byId('walk-toast'),
      loading: byId('walk-loading'),
      loadingTitle: byId('walk-load-title'),
      loadingBar: byId('walk-load-bar'),
      loadingFill: byId('walk-load-fill'),
      loadingPct: byId('walk-load-pct'),
      degrade: byId('walk-degrade'),
      degradeText: byId('walk-degrade-text'),
      degradeRetry: byId<HTMLButtonElement>('walk-degrade-retry'),
      panel: byId('walk-panel'),
      optA: byId<HTMLButtonElement>('walk-opt-a'),
      optB: byId<HTMLButtonElement>('walk-opt-b'),
      wait: byId('walk-wait'),
      waitSkip: byId<HTMLButtonElement>('wwait-skip'),
      cg: byId('walk-cg'),
      cgSkip: byId<HTMLButtonElement>('wcg-skip'),
      cgLine1: byId('wcg-line1'),
      cgLine2: byId('wcg-line2'),
      fade: byId('walk-fade'),
      settle: byId('walk-settle'),
      settleStats: byId('wsettle-stats'),
      settleEndBtn: byId<HTMLButtonElement>('wsettle-end-btn'),
      announcer: byId('walk-announcer'),
    };
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    window.addEventListener('resize', this.scaleUi);
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => this.scaleUi()).observe(this.el.stage);
    }
    this.scaleUi();

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    mq.addEventListener?.('change', () => this.syncReducedMotion());

    this.el.optA.addEventListener('click', () => this.choose('A'));
    this.el.optB.addEventListener('click', () => this.choose('B'));
    this.el.optA.addEventListener('focus', () => this.setOptionIndex(0));
    this.el.optB.addEventListener('focus', () => this.setOptionIndex(1));

    this.el.legendToggle.addEventListener('click', () => this.toggleLegend());
    this.el.degradeRetry.addEventListener('click', () => window.location.reload());
    this.el.waitSkip.addEventListener('click', () => this.skipWait());
    this.el.cg.addEventListener('click', () => this.skipCg());
    this.el.settleEndBtn.addEventListener('click', () => this.exitToTitle());
  }

  private toggleLegend(): void {
    this.legendOpen = !this.legendOpen;
    this.el.legend.hidden = !this.legendOpen;
    this.el.legendToggle.setAttribute('aria-expanded', this.legendOpen ? 'true' : 'false');
    this.el.legendToggle.textContent = this.legendOpen ? '收起图例 ▴' : '展开图例 ▾';
  }

  private scaleUi(): void {
    const scale = this.el.stage.clientWidth / VIEW_W;
    const ui = this.root.querySelector<HTMLElement>('#walk-ui');
    if (ui) ui.style.transform = `scale(${scale})`;
  }

  private syncReducedMotion(): void {
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.root.classList.toggle('w-reduced', this.reducedMotion);
  }

  // ---------------------------------------------------------------------------
  // WalkHost：场景回调
  // ---------------------------------------------------------------------------
  isReducedMotion(): boolean {
    return this.reducedMotion;
  }

  getMoveVector(): Point {
    if (this.phase !== 'playing') return { x: 0, y: 0 };
    const p = this.pressed;
    let x = 0;
    let y = 0;
    if (p.has('KeyA') || p.has('ArrowLeft')) x -= 1;
    if (p.has('KeyD') || p.has('ArrowRight')) x += 1;
    if (p.has('KeyW') || p.has('ArrowUp')) y -= 1;
    if (p.has('KeyS') || p.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  }

  isMovementAllowed(): boolean {
    return this.phase === 'playing' && this.sceneReady;
  }

  onLoadProgress(progress: number): void {
    const pct = Math.max(0, Math.min(100, Math.round(progress * 100)));
    this.el.loadingFill.style.width = `${pct}%`;
    this.el.loadingPct.textContent = `${pct}%`;
    this.el.loadingBar.setAttribute('aria-valuenow', String(pct));
  }

  onLoadDegraded(failedKeys: readonly string[]): void {
    const labels = [
      ...new Set(
        failedKeys.map((k) => {
          if (k === 'walk-bg') return '背景';
          if (k.startsWith('hero-')) return '角色';
          return k;
        }),
      ),
    ];
    const text = `部分素材加载失败（${labels.join('、')}），已切换为简化画面`;
    this.el.degradeText.textContent = text;
    this.el.degrade.classList.remove('w-hidden');
    this.el.loadingTitle.textContent = '素材加载异常，已切换简化画面';
    this.announce(text);
  }

  onSceneReady(scene: WalkSceneApi): void {
    this.scene = scene;
    this.sceneReady = true;
    this.onLoadProgress(1);
    this.el.loading.classList.add('w-hidden');
    this.phase = 'playing';
    this.renderHud();
    this.syncPromptAndGoal();
    this.focusStage();
  }

  onProximity(proximity: Proximity): void {
    const prev = this.prox;
    this.prox = proximity;
    if (prev.near80 !== proximity.near80) {
      this.syncPromptAndGoal();
    }
    if (
      this.phase === 'playing' &&
      !this.f1Resolved &&
      proximity.front56 &&
      !this.f1AutoOpened
    ) {
      this.f1AutoOpened = true;
      this.openPanel();
    }
  }

  onReachDestination(): void {
    if (this.phase !== 'playing' || this.destinationReached) return;
    this.destinationReached = true;
    this.phase = 'finishing';
    this.pressed.clear();
    this.syncPromptAndGoal();

    this.el.fade.classList.remove('w-hidden', 'is-on');
    void this.el.fade.offsetWidth;
    this.el.fade.classList.add('is-on');

    this.announce('到达地铁口，本段结束');
    const ms = this.reducedMotion ? 120 : 400; // 0.4s 淡出
    window.setTimeout(() => {
      this.el.fade.classList.add('w-hidden');
      this.el.fade.classList.remove('is-on');
      this.showSettlement();
    }, ms);
  }

  // ---------------------------------------------------------------------------
  // 键盘与焦点
  // ---------------------------------------------------------------------------
  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;

    if (this.phase === 'panel') {
      if (code === 'Escape') {
        e.preventDefault();
        this.closePanel();
        return;
      }
      if (code === 'ArrowUp' || code === 'ArrowDown') {
        e.preventDefault();
        this.setOptionIndex(this.optionIndex + (code === 'ArrowDown' ? 1 : -1));
        return;
      }
      if (code === 'Digit1' || code === 'Numpad1') {
        e.preventDefault();
        this.choose('A');
        return;
      }
      if (code === 'Digit2' || code === 'Numpad2') {
        e.preventDefault();
        this.choose('B');
        return;
      }
      if (code === 'Tab') {
        e.preventDefault();
        this.setOptionIndex(this.optionIndex + (e.shiftKey ? -1 : 1));
        return;
      }
      if (code === 'Enter') {
        e.preventDefault();
        const active = document.activeElement;
        if (active === this.el.optB) this.choose('B');
        else if (active === this.el.optA) this.choose('A');
        else this.setOptionIndex(0);
        return;
      }
      if (code === 'Space') {
        const active = document.activeElement;
        if (active !== this.el.optA && active !== this.el.optB) {
          e.preventDefault();
          this.setOptionIndex(0);
        }
      }
      return;
    }

    if (this.phase === 'wait') {
      if (code === 'Space' || code === 'Enter' || code === 'Escape' || code === 'KeyE') {
        e.preventDefault();
        this.skipWait();
      }
      return;
    }

    if (this.phase === 'cg') {
      if (code === 'Space' || code === 'Enter' || code === 'Escape' || code === 'KeyE') {
        e.preventDefault();
        this.skipCg();
      }
      return;
    }

    if (this.phase === 'playing') {
      if (MOVEMENT_CODES.has(code)) {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        this.pressed.add(code);
        if (code.startsWith('Arrow') || code === 'Space') e.preventDefault();
        return;
      }
      if (code === 'Space' || code === 'Enter') {
        const active = document.activeElement;
        // HUD 内的键盘控件（折叠图例 / 降级重试）：显式触发点击，保证各浏览器 Enter 与空格都生效
        if (active === this.el.legendToggle || active === this.el.degradeRetry) {
          e.preventDefault();
          if (!e.repeat) (active as HTMLButtonElement).click();
          return;
        }
        // 其他可交互控件让 Enter/Space 走原生点击，不误触场景交互
        if (active instanceof HTMLButtonElement || active instanceof HTMLAnchorElement) return;
      }
      if (code === 'KeyE' || code === 'Space' || code === 'Enter') {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        e.preventDefault();
        if (!this.f1Resolved && this.prox.near80) {
          this.openPanel();
        }
      }
      return;
    }

    if (this.phase === 'settlement') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.exitToTitle();
      }
      return;
    }

    // transition / finishing：锁定输入，仅拦截空格滚动
    if (code === 'Space') e.preventDefault();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.pressed.delete(e.code);
  };

  private onWindowBlur = (): void => {
    this.pressed.clear();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) this.pressed.clear();
  };

  private focusStage(): void {
    this.el.stage.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------------------
  // F1 面板
  // ---------------------------------------------------------------------------
  private openPanel(): void {
    if (this.phase !== 'playing' || this.f1Resolved) return;
    this.phase = 'panel';
    this.pressed.clear();
    this.pendingDeltas = [];
    this.el.fade.classList.remove('is-on');
    this.el.panel.classList.remove('w-hidden');
    this.syncPromptAndGoal();
    this.setOptionIndex(0);
    this.announce('F1 单元门台阶，三级台阶无坡道。A 等物业送临时坡道：等待 12 分钟，求助 1 次。B 绕楼后无障碍入口：加 600 米，加 10 分钟。');
  }

  private closePanel(): void {
    if (this.phase !== 'panel') return;
    this.el.panel.classList.add('w-hidden');
    this.phase = 'playing';
    this.focusStage();
    this.syncPromptAndGoal();
    this.announce('已关闭面板，台阶仍未解决');
  }

  private setOptionIndex(index: number): void {
    const next = ((index % 2) + 2) % 2;
    this.optionIndex = next;
    this.el.optA.setAttribute('aria-checked', next === 0 ? 'true' : 'false');
    this.el.optB.setAttribute('aria-checked', next === 1 ? 'true' : 'false');
    this.el.optA.classList.toggle('is-selected', next === 0);
    this.el.optB.classList.toggle('is-selected', next === 1);
    const target = next === 0 ? this.el.optA : this.el.optB;
    if (document.activeElement !== target) target.focus({ preventScroll: true });
  }

  private choose(choice: F1Choice): void {
    if (this.phase !== 'panel' || this.f1Choice) return;
    this.f1Choice = choice;
    this.el.panel.classList.add('w-hidden');
    this.el.optA.blur();
    this.el.optB.blur();
    if (choice === 'A') this.startWaitSequence();
    else this.startDetourSequence();
  }

  // ---------------------------------------------------------------------------
  // A 路径：等待跳切卡 → 入账 → E 风格 CG → 台阶下方继续
  // ---------------------------------------------------------------------------
  private startWaitSequence(): void {
    this.phase = 'wait';
    this.pressed.clear();
    this.syncPromptAndGoal();
    this.el.hud.classList.add('is-paused');
    this.el.pauseBadge.classList.remove('w-hidden');
    this.el.wait.classList.remove('w-hidden', 'is-running');
    void this.el.wait.offsetWidth;
    this.el.wait.classList.add('is-running');
    this.el.waitSkip.focus({ preventScroll: true });
    this.announce('等待 12 分钟，时间加 12 分钟，求助加 1 次。可以按空格跳过。');
    this.waitTimer = window.setTimeout(() => this.finishWait(), WAIT_MS);
  }

  private skipWait(): void {
    if (this.phase !== 'wait') return;
    if (this.waitTimer !== null) {
      window.clearTimeout(this.waitTimer);
      this.waitTimer = null;
    }
    this.finishWait();
  }

  private finishWait(): void {
    if (this.phase !== 'wait') return;
    if (this.waitTimer !== null) {
      window.clearTimeout(this.waitTimer);
      this.waitTimer = null;
    }
    this.el.wait.classList.add('w-hidden');
    this.el.wait.classList.remove('is-running');
    this.el.hud.classList.remove('is-paused');
    this.el.pauseBadge.classList.add('w-hidden');

    // 一次性入账：等待 +12 分钟、求助 +1
    this.counters = applyF1Choice(this.counters, 'A');
    this.pendingDeltas = ['等待 +12′', '求助 +1'];
    this.renderHud();
    this.popDeltas(this.pendingDeltas);

    this.startCg();
  }

  private startCg(): void {
    this.phase = 'cg';
    this.pressed.clear();
    this.syncPromptAndGoal();
    this.el.cg.classList.remove('w-hidden');
    this.el.cgLine1.classList.remove('is-in');
    this.el.cgLine2.classList.remove('is-in');
    this.el.cgSkip.focus({ preventScroll: true });
    this.announce('在台阶前等待物业。可随时按空格、Esc 或点击跳过。');

    if (this.reducedMotion) {
      this.el.cgLine1.classList.add('is-in');
      this.el.cgLine2.classList.add('is-in');
    } else {
      this.line1Timer = window.setTimeout(() => {
        this.line1Timer = null;
        if (this.phase === 'cg') this.el.cgLine1.classList.add('is-in');
      }, CG_LINE1_DELAY);
      this.line2Timer = window.setTimeout(() => {
        this.line2Timer = null;
        if (this.phase === 'cg') this.el.cgLine2.classList.add('is-in');
      }, CG_LINE2_DELAY);
    }

    this.cgTimer = window.setTimeout(() => this.finishCg(), CG_MS);
  }

  private skipCg(): void {
    if (this.phase !== 'cg') return;
    this.clearCgTimers();
    this.finishCg();
  }

  private clearCgTimers(): void {
    if (this.cgTimer !== null) {
      window.clearTimeout(this.cgTimer);
      this.cgTimer = null;
    }
    if (this.line1Timer !== null) {
      window.clearTimeout(this.line1Timer);
      this.line1Timer = null;
    }
    if (this.line2Timer !== null) {
      window.clearTimeout(this.line2Timer);
      this.line2Timer = null;
    }
  }

  private finishCg(): void {
    if (this.phase !== 'cg') return;
    this.clearCgTimers();
    this.el.cg.classList.add('w-hidden');
    this.el.cgLine1.classList.remove('is-in');
    this.el.cgLine2.classList.remove('is-in');

    // 恢复移动：F1 已解决，角色置于台阶下方接驳点
    this.f1Resolved = true;
    this.scene?.setF1Resolved(true);
    this.scene?.placePlayer(STEP_BOTTOM.x, STEP_BOTTOM.y, 'front', true);
    this.phase = 'playing';
    this.destinationNear = false;
    this.focusStage();
    this.renderHud();
    this.syncPromptAndGoal();
    if (this.pendingDeltas.length > 0) {
      this.popDeltas(this.pendingDeltas);
      this.pendingDeltas = [];
    }
    this.showToast('已从台阶下方继续 · 沿橙黄引导线去地铁口');
    this.announce('等待结束，已从台阶下方继续。行程 21 分钟，绕路 0 米，等待 12 分钟，求助 1 次。');
  }

  // ---------------------------------------------------------------------------
  // B 路径：入账 → 0.8s 淡出转场到楼侧出口 → 接回小区路
  // ---------------------------------------------------------------------------
  private startDetourSequence(): void {
    this.phase = 'transition';
    this.pressed.clear();
    this.focusStage();
    this.syncPromptAndGoal();
    this.counters = applyF1Choice(this.counters, 'B');
    this.renderHud();
    this.popDeltas(['绕路 +600m', '行程 +10′']);
    this.announce('绕楼后无障碍入口：绕路 600 米，行程加 10 分钟。');
    this.el.fade.classList.remove('w-hidden', 'is-on');
    void this.el.fade.offsetWidth;
    this.el.fade.classList.add('is-on');

    // 转场合计 0.8s（减少动态效果时仅缩短淡入淡出过渡时长，节奏不变）
    const outMs = 400;
    const inMs = 400;
    window.setTimeout(() => {
      this.f1Resolved = true;
      this.scene?.setF1Resolved(true);
      this.scene?.placePlayer(SIDE_EXIT.x, SIDE_EXIT.y, 'right', true);
      this.el.fade.classList.remove('is-on');
      window.setTimeout(() => {
        this.el.fade.classList.add('w-hidden');
        this.phase = 'playing';
        this.destinationNear = false;
        this.focusStage();
        this.syncPromptAndGoal();
        this.showToast('从楼侧通道出来 · 接回小区路');
        this.announce('已从楼侧通道出来，接回小区路。行程 19 分钟，绕路 600 米，等待 0 分钟，求助 0 次。');
      }, inMs);
    }, outMs);
  }

  // ---------------------------------------------------------------------------
  // 终点结算
  // ---------------------------------------------------------------------------
  private showSettlement(): void {
    if (this.phase === 'settlement') return;
    this.phase = 'settlement';
    this.pressed.clear();
    this.syncPromptAndGoal();
    this.el.panel.classList.add('w-hidden');
    this.el.prompt.classList.add('w-hidden');
    const choice: F1Choice = this.f1Choice ?? 'A';
    const c = this.counters;
    const rows: Array<{ label: string; value: string; sub: string }> = [
      {
        label: '行程时间',
        value: `${c.timeMin} 分钟`,
        sub: timeBreakdown(choice),
      },
      {
        label: '绕路里程',
        value: `${c.detourM} 米`,
        sub: c.detourM > 0 ? '绕楼到无障碍入口' : '本段未绕路',
      },
      {
        label: '等待时间',
        value: `${c.waitMin} 分钟`,
        sub: c.waitMin > 0 ? '等物业送临时坡道' : '本段未等待',
      },
      {
        label: '求助次数',
        value: `${c.helpCount} 次`,
        sub: c.helpCount > 0 ? '向物业求助一次' : '本段未求助',
      },
    ];
    this.el.settleStats.innerHTML = rows
      .map(
        (r) => `
          <div class="wstat">
            <dt>${escapeHtml(r.label)}</dt>
            <dd><strong>${escapeHtml(r.value)}</strong><span>${escapeHtml(r.sub)}</span></dd>
          </div>`,
      )
      .join('');
    this.el.settle.classList.remove('w-hidden');
    this.el.settleEndBtn.focus({ preventScroll: true });
    this.announce(
      `本段结束。行程 ${c.timeMin} 分钟，绕路 ${c.detourM} 米，等待 ${c.waitMin} 分钟，求助 ${c.helpCount} 次。`,
    );
  }

  private exitToTitle(): void {
    window.location.href = window.location.pathname;
  }

  // ---------------------------------------------------------------------------
  // HUD / 提示 / 浮字
  // ---------------------------------------------------------------------------
  private renderHud(): void {
    const f = formatHud(this.counters);
    this.el.hudTime.textContent = f.time;
    this.el.hudDetour.textContent = f.detour;
    this.el.hudWait.textContent = f.wait;
    this.el.hudHelp.textContent = f.help;
    this.el.hud.setAttribute('aria-label', `行程状态：${hudAriaLabel(this.counters)}`);
  }

  private popDeltas(list: readonly string[]): void {
    this.el.deltas.innerHTML = '';
    for (const text of list) {
      const span = document.createElement('span');
      span.className = 'wdelta';
      span.textContent = text;
      this.el.deltas.appendChild(span);
      window.setTimeout(() => span.remove(), 780);
    }
  }

  private isNearDestination(): boolean {
    if (!this.scene) return false;
    const p = this.scene.getPlayerPosition();
    if (inTriggerRect(p.x, p.y)) return true;
    return Math.hypot(p.x - TRIGGER_CENTER.x, p.y - TRIGGER_CENTER.y) <= DEST_PROMPT_RADIUS;
  }

  /** 同步当前目标文字与场景内提示（F1 台阶 / 地铁口） */
  private syncPromptAndGoal(): void {
    const playing = this.phase === 'playing';
    const nearDest = playing && this.f1Resolved && this.isNearDestination();
    this.destinationNear = nearDest;

    let mode: PromptMode = null;
    if (playing && !this.f1Resolved && this.prox.near80) mode = 'f1';
    else if (nearDest) mode = 'dest';

    if (mode !== this.promptMode) {
      this.promptMode = mode;
      if (mode === 'f1') {
        this.el.prompt.innerHTML = '<kbd>E</kbd> / <kbd>空格</kbd>：查看台阶';
        this.el.prompt.classList.remove('wprompt-dest');
      } else if (mode === 'dest') {
        this.el.prompt.innerHTML = '<span class="wprompt-icon" aria-hidden="true">◎</span> 进入地铁口';
        this.el.prompt.classList.add('wprompt-dest');
      } else {
        this.el.prompt.innerHTML = '';
        this.el.prompt.classList.remove('wprompt-dest');
      }
    }
    this.el.prompt.classList.toggle('w-hidden', mode === null);

    let goal: string;
    if (this.phase === 'settlement') goal = '到达地铁口';
    else if (this.phase === 'finishing') goal = '进入地铁口';
    else if (this.f1Resolved) goal = nearDest ? '进入地铁口' : '前往地铁口';
    else if (this.phase === 'panel' || this.phase === 'wait' || this.phase === 'cg') goal = '查看台阶';
    else if (this.phase === 'transition') goal = '前往地铁口';
    else goal = this.prox.near80 ? '查看台阶' : '前往单元门台阶';
    if (goal !== this.goalText) {
      this.goalText = goal;
      this.el.goal.textContent = goal;
    }
  }

  private showToast(text: string): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.el.toast.textContent = text;
    this.el.toast.classList.remove('w-hidden');
    this.toastTimer = window.setTimeout(() => {
      this.toastTimer = null;
      this.el.toast.classList.add('w-hidden');
    }, 2300);
  }

  private announce(text: string): void {
    this.el.announcer.textContent = '';
    window.setTimeout(() => {
      this.el.announcer.textContent = text;
    }, 30);
  }

  // ---------------------------------------------------------------------------
  // 每帧：定位“E / 空格：查看台阶”提示
  // ---------------------------------------------------------------------------
  private tick = (): void => {
    requestAnimationFrame(this.tick);
    if (!this.scene) return;

    // 解决 F1 后：进入/离开地铁口提示范围时切换“前往地铁口 / 进入地铁口”
    if (this.phase === 'playing' && this.f1Resolved) {
      const near = this.isNearDestination();
      if (near !== this.destinationNear) this.syncPromptAndGoal();
    }

    if (this.promptMode === null || this.el.prompt.classList.contains('w-hidden')) return;
    if (this.promptMode === 'f1') {
      const sp = this.scene.worldToScreen(F1_ANCHOR.x, F1_ANCHOR.y);
      const x = Math.min(VIEW_W - 130, Math.max(130, sp.x));
      // 放在 F1 标签下方，避开角色
      const y = Math.min(VIEW_H - 64, Math.max(64, sp.y + 64));
      this.el.prompt.style.left = `${x}px`;
      this.el.prompt.style.top = `${y}px`;
    } else {
      const sp = this.scene.worldToScreen(TRIGGER_CENTER.x, TRIGGER_CENTER.y);
      const x = Math.min(VIEW_W - 110, Math.max(110, sp.x));
      const y = Math.min(VIEW_H - 64, Math.max(64, sp.y + 76));
      this.el.prompt.style.left = `${x}px`;
      this.el.prompt.style.top = `${y}px`;
    }
  };
}
