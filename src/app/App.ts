// 应用控制层：串联纯逻辑引擎、Phaser 地图场景与 DOM 界面
import { BUS_SCENE_READY, bus } from '../game/bus';
import {
  buildAdvice,
  createInitialState,
  deriveProgress,
  formatChoiceCost,
  resolveChoice,
  summarize,
  type GameState,
  type Summary,
} from '../game/engine';
import { exportAdviceCardPng } from '../game/adviceCard';
import {
  MAP_LAYOUT,
  POINTS,
  POINT_ORDER,
  SOURCES,
  SOURCES_NOTE,
  standPos,
  type Choice,
  type FrictionId,
  type FrictionPoint,
} from '../game/level1';
import { loadGame, saveGame } from '../game/storage';
import type { MapView, MoveRequest } from '../game/view';
import type { GameScene } from '../scenes/GameScene';

type Screen = 'intro' | 'playing' | 'settlement';
type ModalOrigin = 'intro' | 'playing' | 'pause' | 'settlement';

const WAIT_CARD_MS = 1200;

const SVG = {
  clock:
    '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5l3.2 2"/></svg>',
  route:
    '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 18c0-4 4-4 4-8s6-2 6 2 4 2 4 6"/><circle cx="5" cy="18" r="1.8"/><circle cx="19" cy="18" r="1.8"/></svg>',
  wait:
    '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10M7 20h10M8 4c0 4 8 4 8 8s-8 4-8 8M16 4c0 4-8 4-8 8s8 4 8 8"/></svg>',
  help:
    '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11"/><path d="M11 10.5V4.5a1.5 1.5 0 0 1 3 0V11"/><path d="M14 10.5V6a1.5 1.5 0 0 1 3 0v7"/><path d="M17 11.5V8.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-2.5a6 6 0 0 1-4.8-2.4L4 15.2a1.6 1.6 0 0 1 2.6-1.9L8 15"/></svg>',
  self: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h13M13 7l5 5-5 5"/><path d="M19 5v14"/></svg>',
  swap: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h11l-3-3M19 17H8l3 3"/></svg>',
  soundOn:
    '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h3l4 3.5v-11L7 10H4z"/><path d="M15 9.5a4 4 0 0 1 0 5M17.5 7a7.5 7.5 0 0 1 0 10"/></svg>',
  soundOff:
    '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h3l4 3.5v-11L7 10H4z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/></svg>',
} as const;

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`页面缺少元素 #${id}`);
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

export class App {
  private state: GameState = createInitialState();
  private screen: Screen = 'intro';
  private scene: GameScene | null = null;

  private paused = false;
  private moving = false;
  private moveSerial = 0;
  private moveFallbackTimer: number | null = null;

  private waitCard: { point: FrictionPoint; choice: Choice } | null = null;
  private waitTimer: number | null = null;
  private waitDeadline = 0;
  private waitRemaining = 0;

  private sourcesOpen = false;
  private sourcesFrom: ModalOrigin | null = null;
  private frozenForSources = false;
  private lastFocus: HTMLElement | null = null;

  private advicePointId: FrictionId | null = null;
  private toastTimer: number | null = null;
  private prevCounters = { time: 0, detour: 0, wait: 0, help: 0 };

  private readonly el = {
    stage: byId('stage'),
    hud: byId('hud'),
    uiLayer: byId('ui-layer'),
    routeChip: byId('route-chip'),

    counterTime: byId('counter-time'),
    counterDetour: byId('counter-detour'),
    counterWait: byId('counter-wait'),
    counterHelp: byId('counter-help'),
    cTime: byId('c-time'),
    cTimeSub: byId('c-time-sub'),
    cDetour: byId('c-detour'),
    cDetourSub: byId('c-detour-sub'),
    cWait: byId('c-wait'),
    cWaitSub: byId('c-wait-sub'),
    cHelp: byId('c-help'),
    cHelpSub: byId('c-help-sub'),

    soundBtn: byId<HTMLButtonElement>('btn-sound'),
    soundIcon: byId('sound-icon'),
    soundLabel: byId('sound-label'),
    pauseBtn: byId<HTMLButtonElement>('btn-pause'),
    sourcesBtn: byId<HTMLButtonElement>('btn-sources'),

    choicePanel: byId('choice-panel'),
    choiceCode: byId('choice-code'),
    choiceTitle: byId('choice-title'),
    choiceLocation: byId('choice-location'),
    choiceProgress: byId('choice-progress'),
    choiceNarrative: byId('choice-narrative'),
    choiceOptions: byId('choice-options'),

    movingBar: byId<HTMLButtonElement>('moving-bar'),
    movingText: byId('moving-text'),

    waitOverlay: byId('wait-overlay'),
    waitCard: byId('wait-card'),
    waitTitle: byId('wait-title'),
    waitAction: byId('wait-action'),
    waitNote: byId('wait-note'),
    waitProgressFill: byId('wait-progress-fill'),
    skipWaitBtn: byId<HTMLButtonElement>('btn-skip-wait'),

    introOverlay: byId('intro-overlay'),
    introSaveBox: byId('intro-save-box'),
    introSaveText: byId('intro-save-text'),
    startBtn: byId<HTMLButtonElement>('btn-start'),
    restartIntroBtn: byId<HTMLButtonElement>('btn-restart-intro'),
    sourcesIntroBtn: byId<HTMLButtonElement>('btn-sources-intro'),

    pauseOverlay: byId('pause-overlay'),
    resumeBtn: byId<HTMLButtonElement>('btn-resume'),
    restartPauseBtn: byId<HTMLButtonElement>('btn-restart-pause'),
    sourcesPauseBtn: byId<HTMLButtonElement>('btn-sources-pause'),

    sourcesOverlay: byId('sources-overlay'),
    sourcesList: byId('sources-list'),
    sourcesNote: byId('sources-note'),
    closeSourcesBtn: byId<HTMLButtonElement>('btn-close-sources'),

    settlementOverlay: byId('settlement-overlay'),
    settleTitle: byId('settle-title'),
    settleRoute: byId('settle-route'),
    settleStats: byId('settle-stats'),
    settleMain: byId('settle-main'),
    reviewList: byId('review-list'),
    adviceCode: byId('advice-code'),
    advicePoint: byId('advice-point'),
    adviceStatus: byId('advice-status'),
    adviceBasis: byId('advice-basis'),
    adviceSuggestion: byId('advice-suggestion'),
    adviceOwner: byId('advice-owner'),
    adviceFoot: byId('advice-foot'),
    exportBtn: byId<HTMLButtonElement>('btn-export-png'),
    restartSettleBtn: byId<HTMLButtonElement>('btn-restart-settle'),
    sourcesSettleBtn: byId<HTMLButtonElement>('btn-sources-settle'),

    toast: byId('toast'),
  };

  start(): void {
    this.scaleUi();
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => this.scaleUi()).observe(this.el.stage);
    }
    window.addEventListener('resize', () => this.scaleUi());

    bus.on(BUS_SCENE_READY, this.handleSceneReady, this);
    this.bindEvents();
    this.populateSources();

    const loaded = loadGame();
    if (loaded) {
      this.state = loaded;
      this.advicePointId = loaded.advicePointId;
    } else {
      this.state = createInitialState(false);
    }

    this.updateSoundButton();
    this.updateHud(false);
    this.applyView();
    this.showIntro();
  }

  private scaleUi(): void {
    const scale = this.el.stage.clientWidth / 960;
    this.el.uiLayer.style.transform = `scale(${scale})`;
  }

  private handleSceneReady(scene: GameScene): void {
    this.scene = scene;
    scene.onPassHandled = (note: string) => this.showToast(note);
    scene.applyView(this.currentMapView());
    const progress = deriveProgress(this.state.history);
    if (progress.finished) {
      scene.resetToken(MAP_LAYOUT.stationCenter.x, MAP_LAYOUT.stationCenter.y);
    } else if (progress.entries.length === 0) {
      scene.resetToken(MAP_LAYOUT.home.x, MAP_LAYOUT.home.y);
    } else {
      const pos = standPos(progress.nextPointId ?? 'F1');
      scene.resetToken(pos.x, pos.y);
    }
  }

  // ---------------------------------------------------------------------------
  // 事件绑定
  // ---------------------------------------------------------------------------
  private bindEvents(): void {
    this.el.startBtn.addEventListener('click', () => this.onStartClick());
    this.el.restartIntroBtn.addEventListener('click', () => this.restartTrip());
    this.el.sourcesIntroBtn.addEventListener('click', () => this.openSources('intro'));

    this.el.pauseBtn.addEventListener('click', () => this.pause());
    this.el.resumeBtn.addEventListener('click', () => this.resume());
    this.el.restartPauseBtn.addEventListener('click', () => this.restartTrip());
    this.el.sourcesPauseBtn.addEventListener('click', () => this.openSources('pause'));
    this.el.sourcesBtn.addEventListener('click', () => this.openSources('playing'));
    this.el.soundBtn.addEventListener('click', () => this.toggleSound());

    this.el.closeSourcesBtn.addEventListener('click', () => this.closeSources());

    this.el.waitOverlay.addEventListener('click', () => this.finishWaitCard());
    this.el.movingBar.addEventListener('click', () => this.skipMove());

    this.el.restartSettleBtn.addEventListener('click', () => this.restartTrip());
    this.el.sourcesSettleBtn.addEventListener('click', () => this.openSources('settlement'));
    this.el.exportBtn.addEventListener('click', () => {
      void this.exportPng();
    });

    window.addEventListener('keydown', (e) => this.onKeyDown(e));
  }

  private onKeyDown(e: KeyboardEvent): void {
    const key = e.key;

    if (this.sourcesOpen) {
      if (key === 'Escape') {
        e.preventDefault();
        this.closeSources();
      }
      return;
    }
    if (this.screen === 'intro' || this.screen === 'settlement') return;

    // playing
    if (this.paused) {
      if (key === 'Escape') {
        e.preventDefault();
        this.resume();
      }
      return;
    }
    if (this.waitCard) {
      if (key === ' ' || key === 'Spacebar' || key === 'Enter') {
        e.preventDefault();
        this.finishWaitCard();
      } else if (key === 'Escape') {
        e.preventDefault();
        this.pause();
      }
      return;
    }
    if (key === 'Escape') {
      e.preventDefault();
      this.pause();
      return;
    }
    if (this.moving) {
      if (key === ' ' || key === 'Spacebar' || key === 'Enter') {
        e.preventDefault();
        this.skipMove();
      }
      return;
    }
    if (key === '1' || key === '2') {
      const progress = deriveProgress(this.state.history);
      const pointId = progress.nextPointId;
      if (!pointId) return;
      const choice = POINTS[pointId].choices[Number(key) - 1];
      if (choice) {
        e.preventDefault();
        this.choose(choice.key);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 开场 / 开始 / 继续 / 重开
  // ---------------------------------------------------------------------------
  private showIntro(): void {
    this.screen = 'intro';
    this.paused = false;
    this.moving = false;
    this.hide(this.el.hud);
    this.hide(this.el.choicePanel);
    this.hide(this.el.movingBar);
    this.hide(this.el.pauseOverlay);
    this.hide(this.el.waitOverlay);
    this.hide(this.el.sourcesOverlay);
    this.hide(this.el.settlementOverlay);
    this.el.introOverlay.classList.remove('hidden');

    const progress = deriveProgress(this.state.history);
    const summary = summarize(this.state);
    if (this.state.started) {
      this.el.introSaveBox.classList.remove('hidden');
      this.el.restartIntroBtn.classList.remove('hidden');
      if (progress.finished) {
        this.el.introSaveText.textContent =
          `上次已抵达站厅/站台：行程 ${summary.tripMin} 分钟（比参考 +${summary.addedMin} 分钟）` +
          ` · 绕路 ${summary.detourM} 米 · 等待 ${summary.waitMin} 分钟 · 求助 ${summary.helpCount} 次。`;
        this.el.startBtn.textContent = '查看结算';
      } else {
        const done = progress.entries.length;
        const next = progress.nextPointId
          ? `${progress.nextPointId} ${POINTS[progress.nextPointId].shortName}`
          : '';
        this.el.introSaveText.textContent = `已处理 ${done} 个摩擦点 · 累计 +${summary.addedMin} 分钟 · 下一处：${next}`;
        this.el.startBtn.textContent = '继续上次行程';
      }
    } else {
      this.el.introSaveBox.classList.add('hidden');
      this.el.restartIntroBtn.classList.add('hidden');
      this.el.startBtn.textContent = '开始行程';
    }

    this.refreshLayers();
    this.el.startBtn.focus();
  }

  private onStartClick(): void {
    if (this.state.started) {
      const progress = deriveProgress(this.state.history);
      if (progress.finished) {
        this.enterSettlement();
      } else {
        this.resumePlaying();
      }
    } else {
      this.startNewTrip();
    }
  }

  private startNewTrip(): void {
    this.state = {
      started: true,
      history: [],
      advicePointId: null,
      muted: this.state.muted,
    };
    this.advicePointId = null;
    this.persist();
    this.enterPlayingFromStart();
  }

  private enterPlayingFromStart(): void {
    this.screen = 'playing';
    this.paused = false;
    this.moving = false;
    this.moveSerial += 1;
    this.hide(this.el.introOverlay);
    this.hide(this.el.settlementOverlay);
    this.hide(this.el.pauseOverlay);
    this.hide(this.el.waitOverlay);
    this.hide(this.el.sourcesOverlay);
    this.hide(this.el.movingBar);
    this.sourcesOpen = false;
    this.el.hud.classList.remove('hidden');

    this.updateHud(false);
    this.applyView();

    const home = MAP_LAYOUT.home;
    const f1 = standPos('F1');
    this.scene?.cancelMove();
    this.scene?.resetToken(home.x, home.y);
    this.renderCurrentChoice();
    this.scene?.moveToken({ waypoints: [home, f1] }, () => {});
    this.refreshLayers();
    this.focusChoice(0);
  }

  private resumePlaying(): void {
    this.screen = 'playing';
    this.paused = false;
    this.moving = false;
    this.moveSerial += 1;
    this.hide(this.el.introOverlay);
    this.hide(this.el.settlementOverlay);
    this.hide(this.el.pauseOverlay);
    this.hide(this.el.waitOverlay);
    this.hide(this.el.sourcesOverlay);
    this.hide(this.el.movingBar);
    this.sourcesOpen = false;
    this.el.hud.classList.remove('hidden');

    this.updateHud(false);
    this.applyView();
    const progress = deriveProgress(this.state.history);
    if (progress.nextPointId) {
      const pos = standPos(progress.nextPointId);
      this.scene?.cancelMove();
      this.scene?.resetToken(pos.x, pos.y);
    }
    this.renderCurrentChoice();
    this.refreshLayers();
    this.focusChoice(0);
  }

  private restartTrip(): void {
    this.clearWaitCard();
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.sourcesOpen = false;
    this.sourcesFrom = null;
    this.frozenForSources = false;
    this.lastFocus = null;
    this.moveSerial += 1;
    if (this.moveFallbackTimer !== null) {
      window.clearTimeout(this.moveFallbackTimer);
      this.moveFallbackTimer = null;
    }
    this.scene?.cancelMove();
    this.scene?.resumeGame();

    this.state = {
      started: true,
      history: [],
      advicePointId: null,
      muted: this.state.muted,
    };
    this.advicePointId = null;
    this.persist();
    this.enterPlayingFromStart();
    this.showToast('已重新开始 · 从 F1 单元门口出发');
  }

  // ---------------------------------------------------------------------------
  // 视图状态
  // ---------------------------------------------------------------------------
  private currentMapView(): MapView {
    const progress = deriveProgress(this.state.history);
    return {
      route: progress.route,
      resolved: progress.entries.map((entry) => entry.pointId),
      current: progress.nextPointId,
      skipped: progress.skipped,
      finished: progress.finished,
    };
  }

  private applyView(): void {
    this.scene?.applyView(this.currentMapView());
  }

  private updateHud(animate: boolean): void {
    const summary = summarize(this.state);
    const progress = deriveProgress(this.state.history);

    this.el.cTime.textContent = String(summary.tripMin);
    this.el.cTimeSub.textContent =
      summary.addedMin > 0 ? `基础 9′ · 附加 +${summary.addedMin}′` : '基础 9 分钟';
    this.el.cDetour.textContent = String(summary.detourM);
    this.el.cDetourSub.textContent = summary.detourM > 0 ? '本趟累计绕行' : '本趟累计';
    this.el.cWait.textContent = String(summary.waitMin);
    this.el.cWaitSub.textContent =
      summary.waitMin > 0 ? `跳切 ${summary.waitCardCount} 张等待卡` : '等待卡计入';
    this.el.cHelp.textContent = String(summary.helpCount);
    this.el.cHelpSub.textContent = '向他人求助';

    if (progress.route === 'B') {
      this.el.routeChip.textContent = 'B 路线 · 直达';
      this.el.routeChip.classList.remove('route-a');
      this.el.routeChip.classList.add('route-b');
    } else {
      this.el.routeChip.textContent = 'A 路线';
      this.el.routeChip.classList.remove('route-b');
      this.el.routeChip.classList.add('route-a');
    }

    const values = {
      time: summary.tripMin,
      detour: summary.detourM,
      wait: summary.waitMin,
      help: summary.helpCount,
    };
    if (animate) {
      (Object.keys(values) as Array<keyof typeof values>).forEach((key) => {
        if (values[key] !== this.prevCounters[key]) this.popCounter(key);
      });
    }
    this.prevCounters = values;
  }

  private popCounter(key: 'time' | 'detour' | 'wait' | 'help'): void {
    const el =
      key === 'time'
        ? this.el.counterTime
        : key === 'detour'
          ? this.el.counterDetour
          : key === 'wait'
            ? this.el.counterWait
            : this.el.counterHelp;
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
    window.setTimeout(() => el.classList.remove('pop'), 540);
  }

  // ---------------------------------------------------------------------------
  // 摩擦点选择
  // ---------------------------------------------------------------------------
  private renderCurrentChoice(): void {
    const progress = deriveProgress(this.state.history);
    const pointId = progress.nextPointId;
    if (!pointId) return;
    const point = POINTS[pointId];

    this.hide(this.el.movingBar);
    this.el.choicePanel.classList.remove('hidden');
    this.el.choiceCode.textContent = `${point.id} · 第 ${POINT_ORDER.indexOf(point.id) + 1} / 6 处`;
    this.el.choiceTitle.textContent = point.title;
    this.el.choiceLocation.textContent = `· ${point.location}`;
    this.el.choiceProgress.textContent = `已处理 ${progress.entries.length} 个 · Tab / Enter 选择`;
    this.el.choiceNarrative.textContent = point.narrative;

    this.el.choiceOptions.innerHTML = point.choices
      .map((choice, index) => this.choiceButtonHtml(choice, index))
      .join('');

    this.el.choiceOptions
      .querySelectorAll<HTMLButtonElement>('.choice-btn')
      .forEach((btn, index) => {
        btn.addEventListener('click', () => this.choose(point.choices[index].key));
      });
  }

  private choiceButtonHtml(choice: Choice, index: number): string {
    const chips: string[] = [];
    if (choice.waitMin > 0) {
      chips.push(
        `<span class="cost-chip cost-wait">${SVG.wait}等待 ${choice.waitMin} 分钟</span>`,
      );
    }
    if (choice.detourM > 0) {
      chips.push(
        `<span class="cost-chip cost-detour">${SVG.route}绕行 ${choice.detourM} 米</span>`,
      );
    }
    if (choice.waitMin === 0 && choice.kind !== 'self' && choice.timeMin > 0) {
      chips.push(
        `<span class="cost-chip cost-detour">${SVG.clock}多花 ${choice.timeMin} 分钟</span>`,
      );
    }
    if (choice.kind === 'self') {
      chips.push(
        `<span class="cost-chip cost-self">${SVG.self}自己动手 ${choice.timeMin} 分钟</span>`,
      );
    }
    if (choice.help > 0) {
      chips.push(
        `<span class="cost-chip cost-help">${SVG.help}求助 +${choice.help} 次</span>`,
      );
    }
    if (choice.switchToB) {
      chips.push(
        `<span class="cost-chip cost-switch">${SVG.swap}换 B 口 · 直达站厅/站台</span>`,
      );
    }

    const aria = `选项 ${index + 1}：${choice.label}。${choice.hint}。代价：${formatChoiceCost(choice)}。`;
    return `
      <button type="button" class="choice-btn" data-choice="${escapeHtml(choice.key)}" data-index="${index}" aria-label="${escapeHtml(aria)}">
        <span class="choice-btn-top">
          <span class="choice-key">${index + 1}</span>
          <span class="choice-label">${escapeHtml(choice.label)}</span>
        </span>
        <span class="choice-hint">${escapeHtml(choice.hint)}</span>
        <span class="choice-costs">${chips.join('')}</span>
        ${choice.note ? `<span class="choice-note">${escapeHtml(choice.note)}</span>` : ''}
      </button>`;
  }

  private focusChoice(index: number): void {
    if (this.screen !== 'playing' || this.paused || this.waitCard || this.moving || this.sourcesOpen) {
      return;
    }
    const btn = this.el.choiceOptions.querySelectorAll<HTMLButtonElement>('.choice-btn')[index];
    btn?.focus();
  }

  private choose(choiceKey: string): void {
    if (this.screen !== 'playing' || this.paused || this.waitCard || this.moving || this.sourcesOpen) {
      return;
    }
    const progress = deriveProgress(this.state.history);
    const pointId = progress.nextPointId;
    if (!pointId) return;
    const point = POINTS[pointId];
    const choice = point.choices.find((item) => item.key === choiceKey);
    if (!choice) return;

    const result = resolveChoice(this.state, pointId, choiceKey);
    if (!result.applied) return;

    this.state = { ...result.state, advicePointId: null };
    this.advicePointId = null;
    this.persist();
    this.updateHud(true);
    this.applyView();

    if (choice.waitMin > 0) {
      this.openWaitCard(point, choice);
    } else {
      this.afterChoice(point);
    }
  }

  // ---------------------------------------------------------------------------
  // 等待跳切卡（1.2 秒自动继续，可点击 / 空格 / Enter 跳过）
  // ---------------------------------------------------------------------------
  private openWaitCard(point: FrictionPoint, choice: Choice): void {
    this.waitCard = { point, choice };
    this.el.waitTitle.textContent = `等待 ${choice.waitMin} 分钟`;
    this.el.waitAction.textContent = `${point.id} ${point.shortName} · ${choice.label}`;
    this.el.waitNote.textContent = `${formatChoiceCost(choice)} · 已计入计数器（行程 +${choice.timeMin} 分钟）`;
    this.el.waitOverlay.classList.remove('hidden');
    this.el.waitCard.classList.remove('is-paused');
    const fill = this.el.waitProgressFill;
    fill.style.animation = 'none';
    void fill.offsetWidth;
    fill.style.animation = '';

    this.waitRemaining = WAIT_CARD_MS;
    this.waitTimer = null;
    this.armWaitTimer();
    this.refreshLayers();
    this.el.skipWaitBtn.focus();
  }

  private armWaitTimer(): void {
    if (!this.waitCard || this.paused) return;
    if (this.waitRemaining <= 0) {
      this.finishWaitCard();
      return;
    }
    this.waitDeadline = performance.now() + this.waitRemaining;
    this.waitTimer = window.setTimeout(() => {
      this.waitTimer = null;
      this.waitRemaining = 0;
      this.finishWaitCard();
    }, this.waitRemaining);
  }

  private freezeWaitTimer(): void {
    if (this.waitTimer !== null) {
      window.clearTimeout(this.waitTimer);
      this.waitTimer = null;
      this.waitRemaining = Math.max(0, this.waitDeadline - performance.now());
    }
  }

  private clearWaitCard(): void {
    if (this.waitTimer !== null) {
      window.clearTimeout(this.waitTimer);
      this.waitTimer = null;
    }
    this.waitCard = null;
    this.waitRemaining = 0;
    this.el.waitOverlay.classList.add('hidden');
    this.el.waitCard.classList.remove('is-paused');
  }

  private finishWaitCard(): void {
    if (!this.waitCard || this.paused) return;
    if (this.waitTimer !== null) {
      window.clearTimeout(this.waitTimer);
      this.waitTimer = null;
    }
    this.waitRemaining = 0;
    this.el.waitOverlay.classList.add('hidden');
    this.el.waitCard.classList.remove('is-paused');
    const ctx = this.waitCard;
    this.waitCard = null;
    this.refreshLayers();
    this.afterChoice(ctx.point);
  }

  // ---------------------------------------------------------------------------
  // 选择后的移动动画 → 下一处 / 结算
  // ---------------------------------------------------------------------------
  private afterChoice(point: FrictionPoint): void {
    const progress = deriveProgress(this.state.history);
    const nextId = progress.nextPointId;
    const from = standPos(point.id);

    let waypoints: MoveRequest['waypoints'];
    let hold: MoveRequest['hold'];
    let movingLabel: string;

    if (progress.route === 'B') {
      // F4-B：沿原路回头，经过已处理的 F3（不重复计费），从 B 口直达站厅/站台
      const f3 = standPos('F3');
      waypoints = [
        from,
        { x: f3.x, y: f3.y },
        { ...MAP_LAYOUT.bCorner },
        { ...MAP_LAYOUT.bNorthWest },
        { ...MAP_LAYOUT.bNorthEast },
        { ...MAP_LAYOUT.stationBEntrance },
        { ...MAP_LAYOUT.stationCenter },
      ];
      hold = {
        waypointIndex: 1,
        note: '途经已处理的 F3：回头重走不重复计费',
        bubble: 'F3 已处理 · 不重复计费',
        durationMs: 420,
      };
      movingLabel = '换 B 口：途经已处理的 F3（不重复计费），直达站厅 / 站台';
    } else if (progress.finished) {
      waypoints = [
        from,
        { ...MAP_LAYOUT.stationAEntrance },
        { ...MAP_LAYOUT.stationCenter },
      ];
      movingLabel = '正在前往站厅 / 站台…';
    } else {
      const next = POINTS[nextId as FrictionId];
      const target = standPos(next.id);
      waypoints = [from, { x: target.x, y: target.y }];
      movingLabel = `正在前往 ${next.id} · ${next.shortName}…`;
    }

    this.moving = true;
    this.moveSerial += 1;
    const serial = this.moveSerial;
    this.hide(this.el.choicePanel);
    this.el.movingText.textContent = movingLabel;
    this.el.movingBar.classList.remove('hidden');
    this.refreshLayers();
    this.el.movingBar.focus();

    const done = (): void => {
      if (serial !== this.moveSerial) return;
      this.onMoveDone();
    };

    if (this.scene) {
      this.scene.moveToken({ waypoints, hold }, done);
    } else {
      // 极端情况下场景尚未就绪：用定时器兜底，保证流程不卡死
      this.moveFallbackTimer = window.setTimeout(() => {
        this.moveFallbackTimer = null;
        done();
      }, 300);
    }
  }

  private skipMove(): void {
    if (!this.moving) return;
    if (this.scene) {
      this.scene.finishMoveNow();
    } else {
      if (this.moveFallbackTimer !== null) {
        window.clearTimeout(this.moveFallbackTimer);
        this.moveFallbackTimer = null;
      }
      this.onMoveDone();
    }
  }

  private onMoveDone(): void {
    if (this.screen !== 'playing') return;
    this.moving = false;
    this.hide(this.el.movingBar);
    const progress = deriveProgress(this.state.history);
    if (progress.finished) {
      this.enterSettlement();
      return;
    }
    this.renderCurrentChoice();
    this.refreshLayers();
    this.focusChoice(0);
  }

  // ---------------------------------------------------------------------------
  // 暂停 / 声音 / 资料
  // ---------------------------------------------------------------------------
  private pause(): void {
    if (this.screen !== 'playing' || this.paused || this.sourcesOpen) return;
    this.paused = true;
    if (this.waitCard) {
      this.freezeWaitTimer();
      this.el.waitCard.classList.add('is-paused');
    }
    this.scene?.pauseGame();
    this.el.pauseOverlay.classList.remove('hidden');
    this.refreshLayers();
    this.el.resumeBtn.focus();
  }

  private resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.el.pauseOverlay.classList.add('hidden');
    this.scene?.resumeGame();
    if (this.waitCard) {
      this.el.waitCard.classList.remove('is-paused');
      this.armWaitTimer();
    }
    this.refreshLayers();
    this.restoreFocusForPlaying();
  }

  private restoreFocusForPlaying(): void {
    if (this.screen !== 'playing') return;
    if (this.waitCard) {
      this.el.skipWaitBtn.focus();
    } else if (this.moving) {
      this.el.movingBar.focus();
    } else {
      this.focusChoice(0);
    }
  }

  private toggleSound(): void {
    this.state = { ...this.state, muted: !this.state.muted };
    this.persist();
    this.updateSoundButton();
    this.showToast(
      this.state.muted ? '已静音（原型暂无音频，保留开关状态）' : '已开启声音（原型暂无音频，保留开关状态）',
    );
  }

  private updateSoundButton(): void {
    const muted = this.state.muted;
    this.el.soundBtn.setAttribute('aria-pressed', String(muted));
    this.el.soundIcon.innerHTML = muted ? SVG.soundOff : SVG.soundOn;
    this.el.soundLabel.textContent = muted ? '声音：关' : '声音：开';
    this.el.soundBtn.title = muted
      ? '当前静音（原型暂无音频，点击恢复）'
      : '当前开启（原型暂无音频，点击静音）';
  }

  private populateSources(): void {
    this.el.sourcesList.innerHTML = SOURCES.map((source) => {
      const point = POINTS[source.pointId];
      return `<li class="source-item">
        <span class="source-id">${source.id}</span>
        <span class="source-point">${source.pointId} ${escapeHtml(point.shortName)}</span>
        <div class="source-body">
          <div class="source-title">${escapeHtml(source.title)}</div>
          <div class="source-detail">${escapeHtml(source.detail)}</div>
        </div>
        <span class="source-type">${escapeHtml(source.type)}</span>
      </li>`;
    }).join('');
    this.el.sourcesNote.textContent = SOURCES_NOTE;
  }

  private openSources(from: ModalOrigin): void {
    if (this.sourcesOpen) return;
    this.sourcesOpen = true;
    this.sourcesFrom = from;
    this.lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (from === 'playing') {
      this.frozenForSources = true;
      if (this.waitCard) {
        this.freezeWaitTimer();
        this.el.waitCard.classList.add('is-paused');
      }
      this.scene?.pauseGame();
    }
    this.el.sourcesOverlay.classList.remove('hidden');
    this.refreshLayers();
    this.el.closeSourcesBtn.focus();
  }

  private closeSources(): void {
    if (!this.sourcesOpen) return;
    this.sourcesOpen = false;
    const from = this.sourcesFrom;
    this.sourcesFrom = null;
    this.el.sourcesOverlay.classList.add('hidden');
    if (from === 'playing' && this.frozenForSources) {
      this.frozenForSources = false;
      if (!this.paused) {
        this.scene?.resumeGame();
        if (this.waitCard) {
          this.el.waitCard.classList.remove('is-paused');
          this.armWaitTimer();
        }
      }
    }
    this.refreshLayers();
    if (this.lastFocus && document.contains(this.lastFocus)) {
      this.lastFocus.focus();
    } else if (from === 'intro') {
      this.el.startBtn.focus();
    } else if (from === 'settlement') {
      this.el.settleTitle.focus();
    } else if (from === 'pause') {
      this.el.resumeBtn.focus();
    } else {
      this.restoreFocusForPlaying();
    }
  }

  // ---------------------------------------------------------------------------
  // 终点结算 + 建议卡
  // ---------------------------------------------------------------------------
  private enterSettlement(): void {
    this.screen = 'settlement';
    this.paused = false;
    this.moving = false;
    this.hide(this.el.hud);
    this.hide(this.el.choicePanel);
    this.hide(this.el.movingBar);
    this.hide(this.el.pauseOverlay);
    this.hide(this.el.waitOverlay);
    this.hide(this.el.introOverlay);
    this.el.sourcesOverlay.classList.add('hidden');
    this.sourcesOpen = false;
    this.scene?.resumeGame();

    const summary = summarize(this.state);
    const resolvedIds = new Set(summary.items.map((item) => item.point.id));
    let adviceId = this.advicePointId ?? this.state.advicePointId;
    if (!adviceId || !resolvedIds.has(adviceId)) adviceId = summary.mainPointId;
    this.advicePointId = adviceId;
    this.state = { ...this.state, advicePointId: adviceId };
    this.persist();

    this.applyView();
    this.el.settlementOverlay.classList.remove('hidden');
    this.renderSettlement();
    this.refreshLayers();
    this.el.settleTitle.focus();
  }

  private renderSettlement(): void {
    const summary = summarize(this.state);
    if (summary.route === 'B') {
      this.el.settleRoute.textContent = 'B 路线 · 换 B 口直达（跳过 F5、F6）';
      this.el.settleRoute.classList.add('route-b');
    } else {
      this.el.settleRoute.textContent = 'A 路线 · 经 F5、F6 到站';
      this.el.settleRoute.classList.remove('route-b');
    }
    this.el.settleStats.innerHTML = this.statCardsHtml(summary);
    this.el.settleMain.innerHTML = this.mainFrictionHtml(summary);
    this.renderReviewList(summary);
    this.renderAdvicePreview();
  }

  private statCardsHtml(summary: Summary): string {
    const timeSub =
      summary.addedMin > 0
        ? `参考 ${summary.baseMin} 分钟 · 多花 ${summary.addedMin} 分钟（+${summary.addedPct}%）`
        : `参考 ${summary.baseMin} 分钟`;
    const detourSub = summary.detourM > 0 ? '本趟累计额外绕行' : '本趟没有绕路';
    const waitSub =
      summary.waitCardCount > 0 ? `跳过 ${summary.waitCardCount} 张等待卡` : '本趟未触发等待卡';
    const helpSub = summary.helpCount > 0 ? '向物业 / 路人 / 工作人员求助' : '本趟没有求助';

    return `
      <div class="stat-card stat-main">
        <div class="stat-label">实际用时</div>
        <div class="stat-value" data-stat="trip">${summary.tripMin}<small>分钟</small></div>
        <div class="stat-sub">${timeSub}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">绕路里程</div>
        <div class="stat-value" data-stat="detour">${summary.detourM}<small>米</small></div>
        <div class="stat-sub">${detourSub}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">等待时间</div>
        <div class="stat-value" data-stat="wait">${summary.waitMin}<small>分钟</small></div>
        <div class="stat-sub">${waitSub}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">求助次数</div>
        <div class="stat-value" data-stat="help">${summary.helpCount}<small>次</small></div>
        <div class="stat-sub">${helpSub}</div>
      </div>`;
  }

  private mainFrictionHtml(summary: Summary): string {
    const main = summary.items.find((item) => item.isMain);
    if (!main) return '';
    return (
      `主要摩擦点：<b>${main.point.id} ${escapeHtml(main.point.shortName)}</b> · ` +
      `${escapeHtml(main.choice.label)}（行程 +${main.choice.timeMin}′）`
    );
  }

  private renderReviewList(summary: Summary): void {
    const rows: string[] = [];
    for (const id of POINT_ORDER) {
      const item = summary.items.find((it) => it.point.id === id);
      if (item) {
        const selected = this.advicePointId === id;
        rows.push(`<button type="button" class="review-row" data-point="${id}" aria-pressed="${selected}">
          <span class="review-code">${id}</span>
          <span class="review-main-text">${escapeHtml(item.point.shortName)} · ${escapeHtml(item.choice.label)}</span>
          ${item.isMain ? '<span class="review-badge">主要摩擦</span>' : ''}
          <span class="review-cost">${escapeHtml(formatChoiceCost(item.choice))}</span>
        </button>`);
      } else if (summary.skipped.includes(id)) {
        rows.push(`<div class="review-row skipped">
          <span class="review-code">${id}</span>
          <span class="review-main-text">${escapeHtml(POINTS[id].shortName)} · 未经过（换 B 口直接进站）</span>
          <span class="review-cost">不计费</span>
        </div>`);
      }
    }
    this.el.reviewList.innerHTML = rows.join('');
    this.el.reviewList
      .querySelectorAll<HTMLButtonElement>('.review-row[data-point]')
      .forEach((btn) => {
        const id = btn.dataset.point as FrictionId;
        btn.addEventListener('click', () => this.selectAdvice(id));
      });
  }

  private selectAdvice(id: FrictionId): void {
    if (this.screen !== 'settlement') return;
    const summary = summarize(this.state);
    if (!summary.items.some((item) => item.point.id === id)) return;
    this.advicePointId = id;
    this.state = { ...this.state, advicePointId: id };
    this.persist();
    this.el.reviewList
      .querySelectorAll<HTMLButtonElement>('.review-row[data-point]')
      .forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.point === id)));
    this.renderAdvicePreview();
  }

  private renderAdvicePreview(): void {
    if (!this.advicePointId) return;
    const advice = buildAdvice(this.state, this.advicePointId);
    if (!advice) return;
    this.el.adviceCode.textContent = advice.point.id;
    this.el.advicePoint.innerHTML =
      `<span>${escapeHtml(advice.point.shortName)} · ${escapeHtml(advice.point.title)}</span>` +
      `${advice.isMain ? '<span class="advice-main-tag">主要摩擦点</span>' : ''}`;
    this.el.adviceStatus.textContent = advice.status;
    this.el.adviceBasis.textContent = advice.basis;
    this.el.adviceSuggestion.textContent = advice.suggestion;
    this.el.adviceOwner.textContent = `${advice.owner} · 出处 ${advice.source.id}`;
    this.el.adviceFoot.textContent = `对应出处 ${advice.source.id} · ${advice.source.title} · 模板化文案`;
  }

  private async exportPng(): Promise<void> {
    if (!this.advicePointId) return;
    const advice = buildAdvice(this.state, this.advicePointId);
    if (!advice) return;
    const btn = this.el.exportBtn;
    btn.disabled = true;
    try {
      const result = await exportAdviceCardPng(advice);
      this.showToast(`已导出 PNG：${result.filename}（${result.width}×${result.height}）`);
    } catch {
      this.showToast('导出失败：当前浏览器不支持 PNG 导出');
    } finally {
      btn.disabled = false;
    }
  }

  // ---------------------------------------------------------------------------
  // 通用工具
  // ---------------------------------------------------------------------------
  private persist(): void {
    saveGame(this.state);
  }

  private refreshLayers(): void {
    const top: HTMLElement | null = this.sourcesOpen
      ? this.el.sourcesOverlay
      : this.screen === 'intro'
        ? this.el.introOverlay
        : this.paused
          ? this.el.pauseOverlay
          : this.waitCard
            ? this.el.waitOverlay
            : this.screen === 'settlement'
              ? this.el.settlementOverlay
              : null;
    const modalOpen = top !== null;

    this.setInert(this.el.hud, modalOpen || this.screen !== 'playing');
    this.setInert(this.el.choicePanel, modalOpen || this.moving || this.screen !== 'playing');
    this.setInert(this.el.movingBar, modalOpen || !this.moving);
    for (const overlay of [
      this.el.waitOverlay,
      this.el.pauseOverlay,
      this.el.introOverlay,
      this.el.settlementOverlay,
      this.el.sourcesOverlay,
    ]) {
      this.setInert(overlay, top !== overlay);
    }
  }

  private setInert(el: HTMLElement, inert: boolean): void {
    if (inert) el.setAttribute('inert', '');
    else el.removeAttribute('inert');
  }

  private hide(el: HTMLElement): void {
    el.classList.add('hidden');
  }

  private showToast(message: string): void {
    this.el.toast.textContent = message;
    this.el.toast.classList.remove('hidden');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.el.toast.classList.add('hidden');
      this.toastTimer = null;
    }, 2400);
  }
}
