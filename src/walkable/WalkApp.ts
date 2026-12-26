// 「可操控等距切片」DOM 控制层：
// HUD、F1–F6 面板、等待跳切卡、CG、转场、到达页、结算、键盘可达与焦点管理。
// 所有关卡内容（文案、锚点、路线、代价、资源）来自注入的 LevelConfig。
import Phaser from 'phaser';
import { WalkScene } from './WalkScene';
import type { MarkerState, WalkHost, WalkSceneApi } from './types';
import {
  EMPTY_PROXIMITY,
  VIEW_H,
  VIEW_W,
  type ChoiceKey,
  type FrictionId,
  type Point,
  type Proximity,
} from './world';
import {
  getChosenOptionInfo,
  sortByWeight,
  type ChosenOptionInfo,
} from './frictions';
import {
  applyOptionCost,
  createInitialCounters,
  formatHud,
  hudAriaLabel,
  type Counters,
} from './state';
import type {
  CardCopy,
  FrictionOptionConfig,
  LevelConfig,
  RouteKey,
  TransitionConfig,
} from './levels/types';
import { getLevelMeta } from './levels/meta';
import { goToLevel, goToLevelSelect } from './levelSelect';
import { markLevelCleared } from './progress';

type Phase =
  | 'loading'
  | 'briefing'
  | 'playing'
  | 'panel'
  | 'wait'
  | 'cg'
  | 'transition'
  | 'finishing'
  | 'arrival'
  | 'settlement';
type PointPhase = 'pending' | 'resolved' | 'skipped';

const WAIT_MS = 1500; // 等待跳切卡自动停留 1.2–1.8s
const CG_MS = 5200; // CG 自动播放 4–6s
const CG_LINE1_DELAY = 260;
const CG_LINE2_DELAY = 2000;
const PANEL_INPUT_GUARD_MS = 320; // 面板刚打开时忽略回车/空格，避免跳过 CG 或连按后误选默认选项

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

type MissionStepState = 'done' | 'current' | 'todo';

interface ChosenRecord {
  choice: ChoiceKey;
  info: ChosenOptionInfo;
}

interface WaitCtx {
  kind: 'waitThenCg' | 'wait' | 'action';
  pointId: FrictionId;
  choice: ChoiceKey;
}

interface CgCtx {
  mode: 'prePanel' | 'afterWait';
  pointId: FrictionId;
  choice?: ChoiceKey;
}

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

function applyTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_m, key: string) =>
    key in vars ? String(vars[key]) : `{${key}}`,
  );
}

function counterVars(counters: Counters): Record<string, number> {
  return {
    time: counters.timeMin,
    detour: counters.detourM,
    wait: counters.waitMin,
    help: counters.helpCount,
  };
}

function buildDeltas(info: ChosenOptionInfo): string[] {
  const deltas: string[] = [];
  const timeDelta = info.extraMin + info.waitMin;
  if (timeDelta > 0) deltas.push(`行程 +${timeDelta}′`);
  if (info.detourM > 0) deltas.push(`绕路 +${info.detourM}m`);
  if (info.waitMin > 0) deltas.push(`等待 +${info.waitMin}′`);
  if (info.help > 0) deltas.push(`求助 +${info.help}`);
  if (info.extraClicks > 0) deltas.push(`额外点击 +${info.extraClicks}`);
  return deltas;
}

/** 选项代价标签（选择前显示完整四项代价；可由关卡配置覆盖为短标签） */
function costTagsHtml(opt: FrictionOptionConfig): string {
  const tags: Array<{ text: string; warn: boolean }> = opt.costLabels
    ? [...opt.costLabels]
    : [
        { text: `行程 +${opt.extraMin + opt.waitMin}′`, warn: false },
        { text: `绕路 +${opt.detourM}m`, warn: false },
        {
          text: opt.waitRange
            ? `等待 ${opt.waitRange[0]}–${opt.waitRange[1]}′（按 ${opt.waitMin}′ 计）`
            : `等待 ${opt.waitMin}′`,
          warn: opt.waitMin > 0,
        },
        { text: opt.help > 0 ? `求助 +${opt.help}` : '求助 0', warn: opt.help > 0 },
      ];
  if (!opt.costLabels && opt.extraClicks > 0) {
    tags.push({ text: `额外点击 ${opt.extraClicks} 次`, warn: false });
  }
  return tags
    .map((t) => `<span class="wcost${t.warn ? ' wcost-warn' : ''}">${escapeHtml(t.text)}</span>`)
    .join('');
}

function waitRangeText(opt: FrictionOptionConfig): string {
  if (!opt.waitRange) return `${opt.waitMin} 分钟`;
  return `约 ${opt.waitRange[0]}–${opt.waitRange[1]} 分钟（本趟按 ${opt.waitMin} 分钟计）`;
}

function defaultWaitCard(opt: FrictionOptionConfig): CardCopy {
  const range = waitRangeText(opt);
  const totalMin = opt.extraMin + opt.waitMin;
  const extraNote = opt.extraMin > 0 ? `（含额外步行 ${opt.extraMin} 分钟）` : '';
  const extraNoteComma = opt.extraMin > 0 ? `，其中额外步行 ${opt.extraMin} 分钟` : '';
  return {
    kicker: '时间跳切 · 不用真的等',
    title: `等待${range}`,
    sub: `行程 +${totalMin} 分钟${extraNote}${opt.help > 0 ? ' / 求助 +1' : ''} · ${opt.title}`,
    button: '跳过（空格 / 点击）',
    foot: '约 1.5 秒后自动继续 · 期间计数器暂停',
    showBar: true,
    announce: `等待${range}，行程加 ${totalMin} 分钟${extraNoteComma}${opt.help > 0 ? '，求助加 1 次' : ''}。可以按空格跳过。`,
    missionDetail: `正在等待「${opt.title}」：等待${range}${opt.extraMin > 0 ? `、额外步行 ${opt.extraMin} 分钟` : ''}${opt.help > 0 ? '、求助 +1' : ''}。等待卡结束后会把代价（行程共 +${totalMin} 分钟）计入计数器并继续下一步；可点击或按空格 / Esc 跳过，期间计数器暂停。`,
  };
}

function defaultActionCard(opt: FrictionOptionConfig): CardCopy {
  return {
    kicker: '操作确认 · 额外点击不计权重',
    title: opt.title,
    sub: `额外点击 ${opt.extraClicks} 次 · 行程 +${opt.extraMin} 分钟`,
    button: `确认操作（空格 / 点击 · 额外点击 +${opt.extraClicks}）`,
    foot: `需要额外点击 ${opt.extraClicks} 次 · 期间计数器暂停`,
    showBar: false,
    announce: `${opt.title}，需要额外点击 ${opt.extraClicks} 次，行程加 ${opt.extraMin} 分钟。按空格或点击执行。`,
    missionDetail: `正在处理「${opt.title}」：按空格或点击完成额外点击。期间计数器暂停。`,
  };
}

function resolveCardCopy(base: CardCopy, override?: Partial<CardCopy>): CardCopy {
  return override ? { ...base, ...override } : base;
}

function costAnnounce(opt: FrictionOptionConfig): string {
  const parts: string[] = [];
  const timeDelta = opt.extraMin + opt.waitMin;
  parts.push(`行程加 ${timeDelta} 分钟`);
  if (opt.detourM > 0) parts.push(`绕路 ${opt.detourM} 米`);
  if (opt.waitMin > 0) parts.push(`等待 ${opt.waitMin} 分钟`);
  if (opt.help > 0) parts.push(`求助 ${opt.help} 次`);
  if (opt.extraClicks > 0) parts.push(`额外点击 ${opt.extraClicks} 次`);
  return parts.join('，');
}

export class WalkApp implements WalkHost {
  private readonly level: LevelConfig;
  private root!: HTMLElement;
  private phase: Phase = 'loading';
  private reducedMotion = false;

  private scene: WalkSceneApi | null = null;
  private sceneReady = false;

  private counters: Counters;
  private chosen: Partial<Record<FrictionId, ChosenRecord>> = {};
  private pointPhase: Record<FrictionId, PointPhase>;
  private activePoint: FrictionId | null;
  private route: RouteKey | null = null;
  private routeSwitchUsed = false;
  private skippedPoints = new Set<FrictionId>();
  private extraClicks = 0;

  // 关卡相关的持久状态字段（如 F3 清障前后），初值与更新完全由配置驱动
  private visualState: Record<string, unknown>;

  private initialChoice: ChoiceKey | null = null;
  private initialResolved = false;
  private pendingDeltas: string[] = [];

  private pressed = new Set<string>();
  private prox: Proximity = EMPTY_PROXIMITY;
  private promptPoint: FrictionId | null = null;
  private goalText = '';
  private legendOpen = true;

  private waitTimer: number | null = null;
  private cgTimer: number | null = null;
  private line1Timer: number | null = null;
  private line2Timer: number | null = null;
  private toastTimer: number | null = null;
  private optionIndex = 0;
  private panelPoint: FrictionId | null = null;
  private waitCtx: WaitCtx | null = null;
  private waitCardCopy: CardCopy | null = null;
  private transitionDetail: string | null = null;
  private cgCtx: CgCtx | null = null;
  private cgPlayed = new Set<FrictionId>();
  private autoOpened = new Set<FrictionId>();
  /** 本轮已主动或自动打开过的点位：关闭面板后再走近也不会被自动重新打开 */
  private openedOnce = new Set<FrictionId>();
  private panelOpenedAt = 0;
  private briefOpen = false;
  private briefFromPlay = false;
  private briefOpenedAt = 0;
  private playGuardUntil = 0;
  private settleShownAt = 0;

  private el!: {
    stage: HTMLElement;
    game: HTMLElement;
    hud: HTMLElement;
    hudTime: HTMLElement;
    hudDetour: HTMLElement;
    hudWait: HTMLElement;
    hudHelp: HTMLElement;
    goal: HTMLElement;
    missionDetail: HTMLElement;
    route: HTMLElement;
    briefBtn: HTMLButtonElement;
    brief: HTMLElement;
    briefStart: HTMLButtonElement;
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
    panelTitle: HTMLElement;
    panelSub: HTMLElement;
    panelLead: HTMLElement;
    panelOpts: HTMLElement;
    optA: HTMLButtonElement;
    optB: HTMLButtonElement;
    optATitle: HTMLElement;
    optAHint: HTMLElement;
    optACosts: HTMLElement;
    optBTitle: HTMLElement;
    optBHint: HTMLElement;
    optBCosts: HTMLElement;
    wait: HTMLElement;
    waitKicker: HTMLElement;
    waitTitle: HTMLElement;
    waitSub: HTMLElement;
    waitBar: HTMLElement;
    waitSkip: HTMLButtonElement;
    waitFoot: HTMLElement;
    cg: HTMLElement;
    cgImg: HTMLImageElement;
    cgFallback: HTMLElement;
    cgPlaceholder: HTMLElement;
    cgPlaceholderTitle: HTMLElement;
    cgSkip: HTMLButtonElement;
    cgLine1: HTMLElement;
    cgLine2: HTMLElement;
    fade: HTMLElement;
    arrive: HTMLElement;
    arriveRoute: HTMLElement;
    arriveStats: HTMLElement;
    arriveNext: HTMLButtonElement;
    settle: HTMLElement;
    settleTitle: HTMLElement;
    settleLead: HTMLElement;
    settleStats: HTMLElement;
    settleFrictions: HTMLElement;
    settleNote: HTMLElement;
    settleSelectBtn: HTMLButtonElement;
    settleNextBtn: HTMLButtonElement | null;
    settleRestartBtn: HTMLButtonElement | null;
    announcer: HTMLElement;
  };

  constructor(level: LevelConfig) {
    this.level = level;
    this.counters = createInitialCounters(level.baseMinutes);
    this.pointPhase = Object.fromEntries(
      level.pointOrder.map((id) => [id, 'pending']),
    ) as Record<FrictionId, PointPhase>;
    this.activePoint = level.initialPoint;
    this.visualState = { ...level.initialVisualState };
  }

  start(): void {
    document.title = this.level.documentTitle;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', this.level.metaDescription);
    const oldApp = document.getElementById('app');
    if (oldApp) oldApp.style.display = 'none';

    this.mountShell();
    this.bindEvents();
    this.renderHud();
    this.syncReducedMotion();
    this.phase = 'loading';

    const backgroundColor = this.level.scene.backgroundColor ?? '#FAF5E3';
    this.el.stage.style.background = backgroundColor;
    const scene = new WalkScene(this, this.level);
    new Phaser.Game({
      type: Phaser.CANVAS,
      parent: this.el.game,
      width: VIEW_W,
      height: VIEW_H,
      backgroundColor,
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
      (window as unknown as { __walkDebug?: () => unknown }).__walkDebug = () => {
        const settlement = this.computeSettlement();
        const chosenObj: Record<string, unknown> = {};
        for (const id of this.level.pointOrder) {
          const rec = this.chosen[id];
          if (!rec) continue;
          chosenObj[id] = {
            choice: rec.choice,
            title: rec.info.title,
            resolvedBy: rec.info.resolvedBy,
            weight: rec.info.weight,
            extraMin: rec.info.extraMin,
            waitMin: rec.info.waitMin,
            detourM: rec.info.detourM,
            help: rec.info.help,
            extraClicks: rec.info.extraClicks,
          };
        }
        const k = this.level.debugCompat;
        const player = this.scene?.getPlayerPosition() ?? null;
        const playerScreen = player && this.scene ? this.scene.worldToScreen(player.x, player.y) : null;
        return {
          phase: this.phase,
          counters: { ...this.counters },
          extraMin: settlement.extraMin,
          activePoint: this.activePoint,
          route: this.route,
          [k.initialChoiceKey]: this.initialChoice,
          [k.initialResolvedKey]: this.initialResolved,
          [k.initialAutoOpenedKey]: this.autoOpened.has(this.level.initialPoint),
          pointPhase: { ...this.pointPhase },
          chosen: chosenObj,
          [k.routeSwitchedKey]: this.routeSwitchUsed,
          [k.skippedKey]: this.skippedPoints.size > 0,
          extraClicks: this.extraClicks,
          weights: Object.fromEntries(settlement.sorted.map((c) => [c.pointId, c.weight])),
          topFrictionIds: settlement.top.map((c) => c.pointId),
          visual: { ...this.visualState },
          cgPlayed: [...this.cgPlayed],
          player,
          playerScreen,
          prox: { ...this.prox },
          goal: this.goalText,
        };
      };
    }
  }

  // ---------------------------------------------------------------------------
  // DOM 骨架
  // ---------------------------------------------------------------------------
  private mountShell(): void {
    const level = this.level;
    const initial = level.points[level.initialPoint];
    const initialHud = formatHud(this.counters);
    const counterInit = counterVars(this.counters);
    const initialWait = resolveCardCopy(defaultWaitCard(initial.options.A), initial.options.A.waitCard);
    const initialCg = initial.cg;
    const initialArrivalRoute = `${level.arrival.routeLinePrefix}${initial.routeStepLabel} → ${level.routes.destinationLabel}`;
    const initialArrivalStats = applyTemplate(level.arrival.statsTemplate, counterInit);
    const initialSettlementTitle = applyTemplate(level.settlement.titleTemplate, counterInit);
    const initialSettlementLead = applyTemplate(level.settlement.leadTemplate, {
      base: level.baseMinutes,
      extra: 0,
    });
    const brief = level.briefing;
    const panelAria = initial.panelOptsAriaLabel ?? `处理${initial.name}的两个选择`;
    const meta = getLevelMeta(level.id);
    const settleActionsHtml = meta?.nextLevelId
      ? `<button id="wsettle-select-btn" type="button" class="wbtn">回到关卡选择</button>
                <button id="wsettle-next-btn" type="button" class="wbtn wbtn-primary">${escapeHtml(meta.continueLabel ?? '继续')}</button>`
      : `<button id="wsettle-restart-btn" type="button" class="wbtn">重新开始</button>
                <button id="wsettle-select-btn" type="button" class="wbtn wbtn-primary">回到关卡选择</button>`;

    const root = document.createElement('div');
    root.id = 'walk-root';
    root.innerHTML = `
      <div id="walk-stage" tabindex="-1">
        <div id="walk-game" aria-hidden="true"></div>
        <div id="walk-ui">
          <div class="wleft">
            <header id="walk-hud" class="whud" aria-label="行程状态">
              <div class="whud-counters">
                <div class="whud-item"><span class="whud-k">行程</span><span class="whud-v" id="whud-time">${escapeHtml(initialHud.time)}</span></div>
                <span class="whud-sep" aria-hidden="true"></span>
                <div class="whud-item"><span class="whud-k">绕路</span><span class="whud-v" id="whud-detour">${escapeHtml(initialHud.detour)}</span></div>
                <span class="whud-sep" aria-hidden="true"></span>
                <div class="whud-item"><span class="whud-k">等待</span><span class="whud-v" id="whud-wait">${escapeHtml(initialHud.wait)}</span></div>
                <span class="whud-sep" aria-hidden="true"></span>
                <div class="whud-item"><span class="whud-k">求助</span><span class="whud-v" id="whud-help">${escapeHtml(initialHud.help)}</span></div>
              </div>
              <div class="wgoal-row">
                <span class="wgoal-label">目标</span>
                <span id="walk-goal" class="wgoal-text" aria-live="polite">${escapeHtml(initial.travelGoal)}</span>
                <button id="walk-legend-toggle" type="button" class="wlegend-toggle" aria-expanded="true" aria-controls="walk-legend">收起图例 ▴</button>
              </div>
              <div id="walk-mission" class="wmission" aria-label="当前任务指引">
                <div class="wmission-head">
                  <span class="wmission-kicker">任务指引</span>
                  <span class="wmission-dest">${escapeHtml(level.copy.finalDestination)}</span>
                  <button id="walk-brief-btn" type="button" class="wmission-btn">重看任务</button>
                </div>
                <p id="walk-mission-detail" class="wmission-detail">${escapeHtml(initial.mission.travel)}</p>
                <div class="wmission-route-row">
                  <span class="wmission-route-label">本段路线</span>
                  <div id="walk-route" class="wroute" aria-label="本段路线"></div>
                </div>
              </div>
              <div id="walk-legend" class="wlegend" role="region" aria-label="操作图例">
                <div class="wlegend-item"><kbd>WASD</kbd> / <kbd>方向键</kbd> 移动</div>
                <div class="wlegend-item"><kbd>E</kbd> / <kbd>空格</kbd> / <kbd>Enter</kbd> 交互 · <kbd>Esc</kbd> 关闭</div>
                <div class="wlegend-item"><span class="wdot wdot-guide" aria-hidden="true"></span>橙黄虚线/箭头＝前往当前目标的路线</div>
                <div class="wlegend-item"><span class="wdot wdot-ring" aria-hidden="true"></span>脉冲圆环＝当前目标点</div>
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
              <div id="walk-load-title" class="wloading-title">${escapeHtml(level.copy.loadingDetail)}</div>
              <div id="walk-load-bar" class="wloading-bar" role="progressbar" aria-label="场景加载进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                <i id="walk-load-fill"></i>
              </div>
              <div id="walk-load-pct" class="wloading-pct">0%</div>
            </div>
          </div>

          <div id="walk-brief" class="wbrief w-hidden" role="dialog" aria-modal="true" aria-labelledby="wbrief-title">
            <div class="wbrief-card">
              <div class="wbrief-kicker">${brief.kicker}</div>
              <h2 id="wbrief-title" class="wbrief-title">${brief.title}</h2>
              <p class="wbrief-lead">${brief.leadHtml}</p>
              <div class="wbrief-grid">
                <section class="wbrief-box">
                  <h3>${brief.tasksTitle}</h3>
                  <ol>
                    ${brief.tasks.map((task) => `<li>${task}</li>`).join('\n                    ')}
                  </ol>
                </section>
                <section class="wbrief-box">
                  <h3>${brief.routeTitle}</h3>
                  <ul>
                    ${brief.routeBullets.map((item) => `<li>${item}</li>`).join('\n                    ')}
                  </ul>
                </section>
              </div>
              <div class="wbrief-note">
                ${brief.noteHtml}
              </div>
              <div class="wbrief-keys" aria-label="操作提示">
                <span><kbd>WASD</kbd> / <kbd>方向键</kbd> 移动</span>
                <span><kbd>E</kbd> / <kbd>空格</kbd> 交互</span>
                <span><kbd>↑</kbd> / <kbd>↓</kbd> + <kbd>Enter</kbd> 选择</span>
                <span><kbd>Esc</kbd> 关闭面板</span>
              </div>
              <button id="wbrief-start" type="button" class="wbtn wbtn-primary wbrief-start">${brief.startButton}</button>
            </div>
          </div>

          <section id="walk-panel" class="wpanel w-hidden" role="dialog" aria-modal="true" aria-labelledby="wpanel-title" aria-describedby="wpanel-sub">
            <div class="wpanel-head">
              <h2 id="wpanel-title" class="wpanel-title">${escapeHtml(`${initial.id} · ${initial.name}`)}</h2>
              <p id="wpanel-sub" class="wpanel-sub">${escapeHtml(initial.sub)}</p>
            </div>
            <p id="wpanel-lead" class="wpanel-lead">${escapeHtml(initial.lead)}</p>
            <div id="wpanel-opts" class="wpanel-opts" role="radiogroup" aria-label="${escapeHtml(panelAria)}">
              <button id="walk-opt-a" type="button" class="wopt" role="radio" aria-checked="false">
                <span class="wopt-badge" aria-hidden="true">A</span>
                <span class="wopt-main">
                  <span class="wopt-title" id="wopt-a-title">${escapeHtml(initial.options.A.title)}</span>
                  <span class="wopt-hint" id="wopt-a-hint">${escapeHtml(initial.options.A.hint)}</span>
                  <span class="wopt-costs" id="wopt-a-costs">${costTagsHtml(initial.options.A)}</span>
                </span>
              </button>
              <button id="walk-opt-b" type="button" class="wopt" role="radio" aria-checked="false">
                <span class="wopt-badge wopt-badge-b" aria-hidden="true">B</span>
                <span class="wopt-main">
                  <span class="wopt-title" id="wopt-b-title">${escapeHtml(initial.options.B.title)}</span>
                  <span class="wopt-hint" id="wopt-b-hint">${escapeHtml(initial.options.B.hint)}</span>
                  <span class="wopt-costs" id="wopt-b-costs">${costTagsHtml(initial.options.B)}</span>
                </span>
              </button>
            </div>
            <div class="wpanel-foot">↑ / ↓ 选择 · Enter 确认 · Esc 关闭</div>
          </section>

          <div id="walk-wait" class="woverlay w-hidden" role="dialog" aria-modal="true" aria-labelledby="wwait-title">
            <div class="wwait-card">
              <div id="wwait-kicker" class="wwait-kicker">${escapeHtml(initialWait.kicker)}</div>
              <h2 id="wwait-title" class="wwait-title">${escapeHtml(initialWait.title)}</h2>
              <p id="wwait-sub" class="wwait-sub">${escapeHtml(initialWait.sub)}</p>
              <div id="wwait-bar" class="wwait-bar" aria-hidden="true"><i id="wwait-fill"></i></div>
              <button id="wwait-skip" type="button" class="wbtn wbtn-primary">${escapeHtml(initialWait.button)}</button>
              <div id="wwait-foot" class="wwait-foot">${escapeHtml(initialWait.foot)}</div>
            </div>
          </div>

          <div id="walk-cg" class="wcg w-hidden" role="dialog" aria-modal="true" aria-label="${escapeHtml(initialCg?.ariaLabel ?? '')}">
            <img id="wcg-img" class="wcg-img" alt="" />
            <div id="wcg-fallback" class="wcg-fallback w-hidden">画面暂时没加载出来</div>
            <div id="wcg-placeholder" class="wcg-placeholder w-hidden">
              <div class="wcg-placeholder-badge">占位 CG · 文字占位</div>
              <div id="wcg-placeholder-title" class="wcg-placeholder-title"></div>
              <div class="wcg-placeholder-note">正式画面待美术出图；当前为简化文字占位，流程与计时与正式 CG 一致。</div>
            </div>
            <div class="wcg-shade" aria-hidden="true"></div>
            <div class="wcg-top">
              <span class="wcg-pause" role="status">计数器暂停</span>
              <button id="wcg-skip" type="button" class="wcg-skip-btn">跳过（空格 / Esc / 点击）</button>
            </div>
            <div class="wcg-lines">
              <p id="wcg-line1" class="wcg-line">${escapeHtml(initialCg?.lines[0] ?? '')}</p>
              <p id="wcg-line2" class="wcg-line">${escapeHtml(initialCg?.lines[1] ?? '')}</p>
            </div>
          </div>

          <div id="walk-fade" class="wfade w-hidden" aria-hidden="true"></div>

          <div id="walk-arrive" class="warrive w-hidden" role="dialog" aria-modal="true" aria-labelledby="warrive-title">
            <div class="warrive-card">
              <div class="warrive-badge" aria-hidden="true">✓</div>
              <div class="warrive-kicker">${level.arrival.kicker}</div>
              <h2 id="warrive-title" class="warrive-title">${level.arrival.title}</h2>
              <p class="warrive-text">${level.arrival.text}</p>
              <p id="warrive-route" class="warrive-route">${escapeHtml(initialArrivalRoute)}</p>
              <p id="warrive-stats" class="warrive-stats">${escapeHtml(initialArrivalStats)}</p>
              <p class="warrive-hint">${level.arrival.hint}</p>
              <button id="warrive-next" type="button" class="wbtn wbtn-primary warrive-next">${level.arrival.nextButton}</button>
            </div>
          </div>

          <div id="walk-settle" class="wsettle w-hidden" role="dialog" aria-modal="true" aria-labelledby="wsettle-title">
            <div class="wsettle-card">
              <div class="wsettle-kicker">${level.settlement.kicker}</div>
              <h2 id="wsettle-title" class="wsettle-title">${escapeHtml(initialSettlementTitle)}</h2>
              <p id="wsettle-lead" class="wsettle-lead">${initialSettlementLead}</p>
              <dl class="wsettle-stats" id="wsettle-stats"></dl>
              <div class="wsettle-frictions" id="wsettle-frictions"></div>
              <p class="wsettle-note" id="wsettle-note">${level.settlement.note}</p>
              <div class="wsettle-foot">
                <span class="wsettle-end">${level.settlement.footer}</span>
                <div class="wsettle-actions">${settleActionsHtml}</div>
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
      missionDetail: byId('walk-mission-detail'),
      route: byId('walk-route'),
      briefBtn: byId<HTMLButtonElement>('walk-brief-btn'),
      brief: byId('walk-brief'),
      briefStart: byId<HTMLButtonElement>('wbrief-start'),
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
      panelTitle: byId('wpanel-title'),
      panelSub: byId('wpanel-sub'),
      panelLead: byId('wpanel-lead'),
      panelOpts: byId('wpanel-opts'),
      optA: byId<HTMLButtonElement>('walk-opt-a'),
      optB: byId<HTMLButtonElement>('walk-opt-b'),
      optATitle: byId('wopt-a-title'),
      optAHint: byId('wopt-a-hint'),
      optACosts: byId('wopt-a-costs'),
      optBTitle: byId('wopt-b-title'),
      optBHint: byId('wopt-b-hint'),
      optBCosts: byId('wopt-b-costs'),
      wait: byId('walk-wait'),
      waitKicker: byId('wwait-kicker'),
      waitTitle: byId('wwait-title'),
      waitSub: byId('wwait-sub'),
      waitBar: byId('wwait-bar'),
      waitSkip: byId<HTMLButtonElement>('wwait-skip'),
      waitFoot: byId('wwait-foot'),
      cg: byId('walk-cg'),
      cgImg: byId<HTMLImageElement>('wcg-img'),
      cgFallback: byId('wcg-fallback'),
      cgPlaceholder: byId('wcg-placeholder'),
      cgPlaceholderTitle: byId('wcg-placeholder-title'),
      cgSkip: byId<HTMLButtonElement>('wcg-skip'),
      cgLine1: byId('wcg-line1'),
      cgLine2: byId('wcg-line2'),
      fade: byId('walk-fade'),
      arrive: byId('walk-arrive'),
      arriveRoute: byId('warrive-route'),
      arriveStats: byId('warrive-stats'),
      arriveNext: byId<HTMLButtonElement>('warrive-next'),
      settle: byId('walk-settle'),
      settleTitle: byId('wsettle-title'),
      settleLead: byId('wsettle-lead'),
      settleStats: byId('wsettle-stats'),
      settleFrictions: byId('wsettle-frictions'),
      settleNote: byId('wsettle-note'),
      settleSelectBtn: byId<HTMLButtonElement>('wsettle-select-btn'),
      settleNextBtn: root.querySelector<HTMLButtonElement>('#wsettle-next-btn'),
      settleRestartBtn: root.querySelector<HTMLButtonElement>('#wsettle-restart-btn'),
      announcer: byId('walk-announcer'),
    };
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    window.addEventListener('resize', () => this.scaleUi());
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
    this.el.briefBtn.addEventListener('click', () => this.openBriefing());
    this.el.briefStart.addEventListener('click', () => this.closeBriefing());
    this.el.arriveNext.addEventListener('click', () => this.proceedFromArrival());
    this.el.degradeRetry.addEventListener('click', () => window.location.reload());
    this.el.waitSkip.addEventListener('click', () => this.skipWait());
    this.el.wait.addEventListener('click', () => this.skipWait());
    this.el.cg.addEventListener('click', () => this.skipCg());
    // 防止在到达页用空格/回车进入结算时，同一次按键的抬起/原生点击把玩家直接带出
    const bindSettleAction = (btn: HTMLButtonElement | null, action: () => void): void => {
      btn?.addEventListener('click', () => {
        if (performance.now() - this.settleShownAt < 260) return;
        action();
      });
    };
    const nextLevelId = getLevelMeta(this.level.id)?.nextLevelId;
    bindSettleAction(this.el.settleSelectBtn, () => goToLevelSelect());
    bindSettleAction(this.el.settleNextBtn, () => {
      if (nextLevelId) goToLevel(nextLevelId);
    });
    bindSettleAction(this.el.settleRestartBtn, () => window.location.reload());

    this.el.cgImg.addEventListener('error', () => {
      this.el.cgFallback.classList.remove('w-hidden');
      this.el.cgImg.classList.add('is-broken');
    });
    this.el.cgImg.addEventListener('load', () => {
      this.el.cgFallback.classList.add('w-hidden');
      this.el.cgImg.classList.remove('is-broken');
    });
  }

  private toggleLegend(): void {
    this.legendOpen = !this.legendOpen;
    this.el.legend.hidden = !this.legendOpen;
    this.el.legendToggle.setAttribute('aria-expanded', this.legendOpen ? 'true' : 'false');
    this.el.legendToggle.textContent = this.legendOpen ? '收起图例 ▴' : '展开图例 ▾';
  }

  private scaleUi(): void {
    const stage = this.el?.stage;
    if (!stage) return;
    const scale = stage.clientWidth / VIEW_W;
    const ui = this.root?.querySelector<HTMLElement>('#walk-ui');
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
          const cfg = this.level.degradationLabels;
          if (k === 'walk-bg') return cfg.background;
          if (k.startsWith('hero-')) return cfg.character;
          return cfg.props[k] ?? k;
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
    this.renderHud();
    const initial = this.level.points[this.level.initialPoint];
    this.activePoint = this.level.initialPoint;
    scene.setStepsOpen(false);
    scene.setActiveTarget(this.level.initialPoint, initial.anchor, initial.front);
    const initialGuideId = this.level.world.initialGuideId;
    scene.setGuide(initialGuideId ? (this.level.world.guidePaths[initialGuideId] ?? []) : []);
    for (const id of this.level.pointOrder) {
      scene.setMarker(id, 'hidden', '');
    }
    scene.setMarker(this.level.initialPoint, 'active', initial.activeMarkerLabel);
    this.openInitialBriefing();
  }

  /** 开场任务说明：先讲清“我们是谁、要去哪、这一路做什么”，再开始移动 */
  private openInitialBriefing(): void {
    this.phase = 'briefing';
    this.briefOpen = true;
    this.briefFromPlay = false;
    this.briefOpenedAt = performance.now();
    this.pressed.clear();
    this.el.briefStart.textContent = this.level.briefing.startButton;
    this.el.brief.classList.remove('w-hidden');
    this.syncPromptAndGoal();
    this.el.briefStart.focus({ preventScroll: true });
    this.announce(this.level.briefing.announce);
  }

  /** 游玩中重看任务说明（不丢进度，关闭后从原位置继续） */
  private openBriefing(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'briefing';
    this.briefOpen = true;
    this.briefFromPlay = true;
    this.briefOpenedAt = performance.now();
    this.pressed.clear();
    this.el.briefStart.textContent = this.level.briefing.continueButton;
    this.el.brief.classList.remove('w-hidden');
    this.syncPromptAndGoal();
    this.el.briefStart.focus({ preventScroll: true });
  }

  private closeBriefing(): void {
    if (this.phase !== 'briefing' || !this.briefOpen) return;
    this.briefOpen = false;
    this.el.brief.classList.add('w-hidden');
    this.phase = 'playing';
    this.pressed.clear();
    this.playGuardUntil = performance.now() + 260;
    this.focusStage();
    this.syncPromptAndGoal();
    this.announce(
      this.briefFromPlay ? this.level.briefing.continueAnnounce : this.level.briefing.startAnnounce,
    );
    this.briefFromPlay = false;
  }

  onProximity(proximity: Proximity): void {
    const prev = this.prox;
    this.prox = proximity;
    if (prev.near80 !== proximity.near80 || prev.pointId !== proximity.pointId) {
      this.syncPromptAndGoal();
    }
    if (
      this.phase === 'playing' &&
      this.activePoint &&
      proximity.pointId === this.activePoint &&
      proximity.front56 &&
      !this.openedOnce.has(this.activePoint)
    ) {
      this.autoOpened.add(this.activePoint);
      this.openedOnce.add(this.activePoint);
      this.triggerPoint(this.activePoint);
    }
  }

  // ---------------------------------------------------------------------------
  // 目标触发：按配置决定首次先播 CG 还是直接开面板
  // ---------------------------------------------------------------------------
  private triggerPoint(id: FrictionId): void {
    if (this.phase !== 'playing' || this.activePoint !== id) return;
    if (this.pointPhase[id] !== 'pending') return;
    this.openedOnce.add(id);
    const point = this.level.points[id];
    if (point.cg?.timing === 'prePanel' && !this.cgPlayed.has(id)) {
      this.startPointCg(id, 'prePanel');
    } else {
      this.openPointPanel(id);
    }
  }

  // ---------------------------------------------------------------------------
  // 键盘与焦点
  // ---------------------------------------------------------------------------
  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    const repeat = e.repeat;

    if (this.phase === 'briefing') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        // 防止刚打开任务说明时连按/长按直接跳过
        if (repeat || performance.now() - this.briefOpenedAt < PANEL_INPUT_GUARD_MS) return;
        this.closeBriefing();
        return;
      }
      if (code === 'Escape' && this.briefFromPlay) {
        e.preventDefault();
        this.closeBriefing();
      }
      return;
    }

    if (this.phase === 'panel') {
      const guard = performance.now() - this.panelOpenedAt < PANEL_INPUT_GUARD_MS;
      if (code === 'Escape') {
        e.preventDefault();
        this.closePanel();
        return;
      }
      if (code === 'ArrowUp' || code === 'ArrowDown') {
        e.preventDefault();
        // 忽略长按移动键触发的自动重复，并纳入 320ms 防误触保护
        if (repeat || guard) return;
        this.setOptionIndex(this.optionIndex + (code === 'ArrowDown' ? 1 : -1));
        return;
      }
      if (code === 'Digit1' || code === 'Numpad1') {
        e.preventDefault();
        if (repeat || guard) return;
        this.choose('A');
        return;
      }
      if (code === 'Digit2' || code === 'Numpad2') {
        e.preventDefault();
        if (repeat || guard) return;
        this.choose('B');
        return;
      }
      if (code === 'Tab') {
        e.preventDefault();
        if (repeat || guard) return;
        this.setOptionIndex(this.optionIndex + (e.shiftKey ? -1 : 1));
        return;
      }
      if (code === 'Enter' || code === 'Space') {
        // 统一在 keydown 处理确认并阻止默认行为：避免面板刚打开时被连按/长按回车、空格误选默认项
        e.preventDefault();
        if (repeat || guard) return;
        const active = document.activeElement;
        if (active === this.el.optB) this.choose('B');
        else if (active === this.el.optA) this.choose('A');
        else this.setOptionIndex(0);
        return;
      }
      return;
    }

    if (this.phase === 'wait') {
      if (code === 'Space' || code === 'Enter' || code === 'Escape' || code === 'KeyE') {
        e.preventDefault();
        if (!repeat) this.skipWait();
      }
      return;
    }

    if (this.phase === 'cg') {
      if (code === 'Space' || code === 'Enter' || code === 'Escape' || code === 'KeyE') {
        e.preventDefault();
        if (!repeat) this.skipCg();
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
        // HUD 内的键盘控件（折叠图例 / 重看任务 / 降级重试）：显式触发点击，保证各浏览器 Enter 与空格都生效
        if (
          active === this.el.legendToggle ||
          active === this.el.briefBtn ||
          active === this.el.degradeRetry
        ) {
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
        if (repeat) return;
        if (
          this.activePoint &&
          this.prox.pointId === this.activePoint &&
          this.prox.near80 &&
          performance.now() >= this.playGuardUntil
        ) {
          this.triggerPoint(this.activePoint);
        }
      }
      return;
    }

    if (this.phase === 'arrival') {
      if (code === 'Enter' || code === 'Space') {
        if (document.activeElement === this.el.arriveNext) {
          e.preventDefault();
          if (!repeat) this.proceedFromArrival();
        }
      }
      return;
    }

    if (this.phase === 'settlement') {
      // 焦点陷阱：Tab / Shift+Tab 只在结算页按钮间循环，不落到弹窗外的 BODY
      if (code === 'Tab') {
        const actions = this.el.settle.querySelector<HTMLElement>('.wsettle-actions');
        const buttons = actions
          ? [...actions.querySelectorAll<HTMLButtonElement>('button')].filter((btn) => !btn.hidden)
          : [];
        if (buttons.length > 0) {
          e.preventDefault();
          const current = document.activeElement as HTMLButtonElement | null;
          const index = current ? buttons.indexOf(current) : -1;
          const step = e.shiftKey ? -1 : 1;
          const next =
            index < 0
              ? e.shiftKey
                ? buttons.length - 1
                : 0
              : (index + step + buttons.length) % buttons.length;
          buttons[next].focus({ preventScroll: true });
        }
        return;
      }
      // 只有焦点在结算页按钮上时，空格 / 回车才触发对应动作；忽略长按自动重复
      if (code === 'Enter' || code === 'Space') {
        const active = document.activeElement;
        const buttons = [this.el.settleSelectBtn, this.el.settleNextBtn, this.el.settleRestartBtn];
        if (buttons.some((btn) => btn !== null && btn === active)) {
          e.preventDefault();
          if (!repeat) (active as HTMLButtonElement).click();
        }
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
  // 点位面板（由关卡配置动态填充；选择前显示完整四项代价）
  // ---------------------------------------------------------------------------
  private openPointPanel(id: FrictionId): void {
    if (this.pointPhase[id] !== 'pending') return;
    const def = this.level.points[id];
    this.panelPoint = id;
    this.phase = 'panel';
    this.panelOpenedAt = performance.now();
    this.pressed.clear();
    this.pendingDeltas = [];
    this.el.fade.classList.remove('is-on');
    this.el.panelTitle.textContent = `${id} · ${def.name}`;
    this.el.panelSub.textContent = def.sub;
    this.el.panelLead.textContent = def.lead;
    this.el.panelOpts.setAttribute('aria-label', def.panelOptsAriaLabel ?? `处理${def.name}的两个选择`);
    const a = def.options.A;
    const b = def.options.B;
    this.fillOptionButton(this.el.optA, this.el.optATitle, this.el.optAHint, this.el.optACosts, a);
    this.fillOptionButton(this.el.optB, this.el.optBTitle, this.el.optBHint, this.el.optBCosts, b);
    this.el.panel.classList.remove('w-hidden');
    this.syncPromptAndGoal();
    this.setOptionIndex(0);
    this.announce(
      def.mission.panelAnnounce ??
        `${id} ${def.name}。A ${a.title}：${costAnnounce(a)}。B ${b.title}：${
          b.unavailable ? `暂未开放（${b.unavailable}）` : costAnnounce(b)
        }。`,
    );
  }

  private fillOptionButton(
    btn: HTMLButtonElement,
    titleEl: HTMLElement,
    hintEl: HTMLElement,
    costsEl: HTMLElement,
    opt: FrictionOptionConfig,
  ): void {
    const blocked = Boolean(opt.unavailable);
    titleEl.textContent = opt.title;
    hintEl.textContent = blocked ? `${opt.hint}（${opt.unavailable}）` : opt.hint;
    costsEl.innerHTML = costTagsHtml(opt);
    // 不设置原生 disabled：保留键盘焦点与读屏可达，让用户能停在禁用项上读到原因；选择逻辑在 choose() 中拦截
    btn.classList.toggle('is-unavailable', blocked);
    btn.setAttribute('aria-disabled', blocked ? 'true' : 'false');
    if (blocked) btn.title = opt.unavailable ?? '';
    else btn.removeAttribute('title');
  }

  private closePanel(): void {
    if (this.phase !== 'panel' || !this.panelPoint) return;
    const id = this.panelPoint;
    this.panelPoint = null;
    this.el.panel.classList.add('w-hidden');
    this.el.optA.blur();
    this.el.optB.blur();
    this.phase = 'playing';
    this.focusStage();
    this.syncPromptAndGoal();
    const def = this.level.points[id];
    this.announce(def.mission.closeAnnounce ?? `已关闭面板，${def.name}仍未处理`);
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

  private choose(choice: ChoiceKey): void {
    if (this.phase !== 'panel' || !this.panelPoint) return;
    // 320ms 防误触：Enter/Space、数字键、方向键与鼠标点击共用同一保护
    if (performance.now() - this.panelOpenedAt < PANEL_INPUT_GUARD_MS) return;
    const id = this.panelPoint;
    if (this.pointPhase[id] !== 'pending') return;
    const point = this.level.points[id];
    const opt = point.options[choice];
    if (opt.unavailable) {
      this.announce(opt.unavailable);
      return;
    }
    if (id === this.level.initialPoint) {
      if (this.initialChoice) return;
      this.initialChoice = choice;
    }
    this.panelPoint = null;
    this.el.panel.classList.add('w-hidden');
    this.el.optA.blur();
    this.el.optB.blur();
    if (point.cg?.timing === 'afterWait' && point.cg.triggerChoice === choice) {
      this.startWaitCard(id, choice, 'waitThenCg');
      return;
    }
    if (opt.waitMin > 0) {
      this.startWaitCard(id, choice, 'wait');
      return;
    }
    if (opt.extraClicks > 0) {
      this.startActionCard(id, choice);
      return;
    }
    this.applyAndResolve(id, choice);
  }

  // ---------------------------------------------------------------------------
  // 等待跳切卡 / 额外点击操作卡
  // ---------------------------------------------------------------------------
  private startWaitCard(id: FrictionId, choice: ChoiceKey, kind: 'wait' | 'waitThenCg'): void {
    const opt = this.level.points[id].options[choice];
    const copy = resolveCardCopy(defaultWaitCard(opt), opt.waitCard);
    this.waitCtx = { kind, pointId: id, choice };
    this.waitCardCopy = copy;
    this.phase = 'wait';
    this.pressed.clear();
    this.syncPromptAndGoal();
    this.el.hud.classList.add('is-paused');
    this.el.pauseBadge.classList.remove('w-hidden');
    this.setWaitDom(copy);
    this.el.waitSkip.focus({ preventScroll: true });
    this.announce(copy.announce);
    this.waitTimer = window.setTimeout(() => this.finishWait(), WAIT_MS);
  }

  private startActionCard(id: FrictionId, choice: ChoiceKey): void {
    const opt = this.level.points[id].options[choice];
    const copy = resolveCardCopy(defaultActionCard(opt), opt.actionCard);
    this.waitCtx = { kind: 'action', pointId: id, choice };
    this.waitCardCopy = copy;
    this.phase = 'wait';
    this.pressed.clear();
    this.syncPromptAndGoal();
    this.el.hud.classList.add('is-paused');
    this.el.pauseBadge.classList.remove('w-hidden');
    this.setWaitDom(copy);
    this.el.waitSkip.focus({ preventScroll: true });
    this.announce(copy.announce);
  }

  private setWaitDom(cfg: CardCopy): void {
    this.el.waitKicker.textContent = cfg.kicker;
    this.el.waitTitle.textContent = cfg.title;
    this.el.waitSub.textContent = cfg.sub;
    this.el.waitSkip.textContent = cfg.button;
    this.el.waitFoot.textContent = cfg.foot;
    this.el.waitBar.classList.toggle('w-hidden', !cfg.showBar);
    this.el.wait.classList.remove('w-hidden', 'is-running');
    void this.el.wait.offsetWidth;
    if (cfg.showBar) this.el.wait.classList.add('is-running');
  }

  private skipWait(): void {
    if (this.phase !== 'wait' || !this.waitCtx) return;
    if (this.waitTimer !== null) {
      window.clearTimeout(this.waitTimer);
      this.waitTimer = null;
    }
    this.finishWait();
  }

  private finishWait(): void {
    if (this.phase !== 'wait' || !this.waitCtx) return;
    if (this.waitTimer !== null) {
      window.clearTimeout(this.waitTimer);
      this.waitTimer = null;
    }
    this.el.wait.classList.add('w-hidden');
    this.el.wait.classList.remove('is-running');
    this.el.hud.classList.remove('is-paused');
    this.el.pauseBadge.classList.add('w-hidden');

    const ctx = this.waitCtx;
    this.waitCtx = null;
    this.waitCardCopy = null;

    if (ctx.kind === 'waitThenCg') {
      const opt = this.level.points[ctx.pointId].options[ctx.choice];
      const info = getChosenOptionInfo(this.level, ctx.pointId, ctx.choice);
      this.chosen[ctx.pointId] = { choice: ctx.choice, info };
      this.counters = applyOptionCost(this.counters, opt);
      this.pendingDeltas = opt.deltas ? [...opt.deltas] : buildDeltas(info);
      this.renderHud();
      this.popDeltas(this.pendingDeltas);
      this.startPointCg(ctx.pointId, 'afterWait', ctx.choice);
      return;
    }

    if (ctx.kind === 'action') {
      const opt = this.level.points[ctx.pointId].options[ctx.choice];
      this.extraClicks += opt.extraClicks;
    }
    this.applyAndResolve(ctx.pointId, ctx.choice);
  }

  // ---------------------------------------------------------------------------
  // 入账 + 场景视觉 + 推进到下一目标
  // ---------------------------------------------------------------------------
  private applyAndResolve(id: FrictionId, choice: ChoiceKey): void {
    if (this.pointPhase[id] !== 'pending') return;
    const point = this.level.points[id];
    const opt = point.options[choice];
    const trans = point.transitions[choice];
    const info = getChosenOptionInfo(this.level, id, choice);
    this.chosen[id] = { choice, info };
    this.pointPhase[id] = 'resolved';

    this.counters = applyOptionCost(this.counters, opt);
    const deltas = opt.deltas ? [...opt.deltas] : buildDeltas(info);
    this.pendingDeltas = deltas;
    this.renderHud();
    this.popDeltas(deltas);

    if (opt.stateUpdates) Object.assign(this.visualState, opt.stateUpdates);
    if (trans.skipPoints) {
      for (const skipped of trans.skipPoints) {
        this.pointPhase[skipped] = 'skipped';
        this.skippedPoints.add(skipped);
      }
    }
    if (trans.setsRouteSwitch) this.routeSwitchUsed = true;

    const texts = point.resolvedText[choice];
    if (trans.markOwnResolved !== false) {
      this.scene?.setMarker(id, 'resolved', texts.markerLabel);
    }
    // 先落场景效果（含 openGate），再进入转场/落点：保证 F2 绕行等门控落点在放置角色前已开启
    this.scene?.resolvePointVisual(id, choice, opt.resolvedBy);

    this.runTransition(id, choice, trans, texts.toast);
  }

  private runTransition(
    id: FrictionId,
    _choice: ChoiceKey,
    trans: TransitionConfig,
    fallbackToast: string,
  ): void {
    const toast = trans.toast ?? fallbackToast;
    if (trans.kind === 'advance') {
      if (trans.route) this.route = trans.route;
      if (trans.target) this.advanceTo(trans.target, trans.guideId, toast, trans.appendNextStep !== false);
      return;
    }
    if (trans.kind === 'fade') {
      this.startFadeTransition(id, trans, toast);
      return;
    }
    if (trans.kind === 'finish') {
      this.startFinish(trans, toast);
    }
  }

  /** 推进到下一目标点（恢复可移动、更新路径提示与 HUD 目标） */
  private advanceTo(next: FrictionId, guideId: string | undefined, toast: string, appendNextStep: boolean): void {
    const nextPoint = this.level.points[next];
    this.activePoint = next;
    this.prox = EMPTY_PROXIMITY;
    this.scene?.setActiveTarget(next, nextPoint.anchor, nextPoint.front);
    this.scene?.setGuide(guideId ? (this.level.world.guidePaths[guideId] ?? []) : []);
    this.scene?.setMarker(next, 'active', nextPoint.activeMarkerLabel);
    this.phase = 'playing';
    this.focusStage();
    this.syncPromptAndGoal();
    const toastWithNext = appendNextStep ? `${toast} · 下一步：${nextPoint.travelGoal}` : toast;
    this.showToast(toastWithNext);
    this.announce(
      applyTemplate(this.level.copy.advanceAnnounceTemplate, {
        toast: toastWithNext,
        ...counterVars(this.counters),
      }),
    );
  }

  /** 0.8s 淡出转场：落点与下一目标完全由配置提供（如 F1-B 绕楼、F4-B 站前换路） */
  private startFadeTransition(id: FrictionId, trans: TransitionConfig, toast: string): void {
    this.phase = 'transition';
    this.pressed.clear();
    this.transitionDetail = trans.missionDetail ?? null;
    if (trans.route) this.route = trans.route;
    if (trans.target) this.activePoint = trans.target;
    this.syncPromptAndGoal();
    if (trans.preAnnounce) this.announce(trans.preAnnounce);
    this.el.fade.classList.remove('w-hidden', 'is-on');
    void this.el.fade.offsetWidth;
    this.el.fade.classList.add('is-on');
    const outMs = 400;
    const inMs = 400;
    window.setTimeout(() => {
      if (id === this.level.initialPoint) this.initialResolved = true;
      if (trans.openSteps) this.scene?.setStepsOpen(true);
      if (trans.hideOwnMarker) this.scene?.setMarker(id, 'hidden', '');
      if (trans.landing) {
        this.scene?.placePlayer(trans.landing.x, trans.landing.y, trans.facing ?? 'front', true);
      }
      if (trans.target) {
        const targetPoint = this.level.points[trans.target];
        this.activePoint = trans.target;
        this.prox = EMPTY_PROXIMITY;
        this.scene?.setActiveTarget(trans.target, targetPoint.anchor, targetPoint.front);
        this.scene?.setGuide(trans.guideId ? (this.level.world.guidePaths[trans.guideId] ?? []) : []);
        this.scene?.setMarker(trans.target, 'active', targetPoint.activeMarkerLabel);
      }
      this.el.fade.classList.remove('is-on');
      window.setTimeout(() => {
        this.el.fade.classList.add('w-hidden');
        if (this.phase !== 'transition') return;
        this.phase = 'playing';
        this.transitionDetail = null;
        this.focusStage();
        this.syncPromptAndGoal();
        this.showToast(toast);
        this.announce(
          trans.endAnnounce
            ? applyTemplate(trans.endAnnounce, { toast, ...counterVars(this.counters) })
            : applyTemplate(this.level.copy.advanceAnnounceTemplate, {
                toast,
                ...counterVars(this.counters),
              }),
        );
      }, inMs);
    }, outMs);
  }

  /** 终点处理完成 → 短暂过场后进入到达页 */
  private startFinish(trans: TransitionConfig, toast: string): void {
    this.phase = 'finishing';
    this.pressed.clear();
    this.activePoint = null;
    this.prox = EMPTY_PROXIMITY;
    this.scene?.setActiveTarget(null);
    this.scene?.setGuide([]);
    this.syncPromptAndGoal();
    this.showToast(toast);
    this.announce(trans.announce ?? toast);
    const delay = this.reducedMotion ? 120 : 650;
    const fadeMs = this.reducedMotion ? 120 : 400;
    window.setTimeout(() => {
      if (this.phase !== 'finishing') return;
      this.el.fade.classList.remove('w-hidden', 'is-on');
      void this.el.fade.offsetWidth;
      this.el.fade.classList.add('is-on');
      window.setTimeout(() => {
        if (this.phase !== 'finishing') return;
        this.el.fade.classList.add('w-hidden');
        this.el.fade.classList.remove('is-on');
        this.showArrival();
      }, fadeMs);
    }, delay);
  }

  // ---------------------------------------------------------------------------
  // CG（prePanel：首次开面板前；afterWait：等待卡后）：4–6s、可跳过、计数器暂停
  // ---------------------------------------------------------------------------
  private setupCgDom(cfg: {
    asset: string;
    ariaLabel: string;
    lines: readonly [string, string];
    dialog?: boolean;
    placeholder?: boolean;
  }): void {
    const placeholder = cfg.placeholder === true;
    const safeArea = this.level.scene.cgSafeArea;
    const useSafeArea = safeArea !== undefined && safeArea.top >= 0 && safeArea.bottom >= 0 && safeArea.top + safeArea.bottom < 1;
    this.el.cg.classList.toggle('is-dialog', cfg.dialog === true);
    this.el.cg.classList.toggle('is-placeholder', placeholder);
    this.el.cg.classList.toggle('is-safe-frame', useSafeArea);
    if (useSafeArea && safeArea) {
      this.el.cg.style.setProperty('--wcg-crop-top', `${safeArea.top * 100}%`);
      this.el.cg.style.setProperty('--wcg-crop-bottom', `${safeArea.bottom * 100}%`);
    } else {
      this.el.cg.style.removeProperty('--wcg-crop-top');
      this.el.cg.style.removeProperty('--wcg-crop-bottom');
    }
    this.el.cg.setAttribute('aria-label', placeholder ? `${cfg.ariaLabel}（占位 CG）` : cfg.ariaLabel);
    this.el.cgFallback.classList.add('w-hidden');
    this.el.cgPlaceholder.classList.toggle('w-hidden', !placeholder);
    if (placeholder) {
      // 占位 CG：不请求尚未出库的图片，纯色底 + 文字占位
      this.el.cgImg.classList.remove('is-broken');
      this.el.cgImg.alt = '';
      this.el.cgPlaceholderTitle.textContent = cfg.ariaLabel;
    } else {
      this.el.cgImg.classList.remove('is-broken');
      this.el.cgImg.src = `${ART_BASE}${cfg.asset}`;
      this.el.cgImg.alt = cfg.ariaLabel;
    }
    this.el.cgLine1.textContent = cfg.lines[0];
    this.el.cgLine2.textContent = cfg.lines[1];
    this.el.cgLine1.classList.remove('is-in');
    this.el.cgLine2.classList.remove('is-in');
    this.el.cg.classList.remove('w-hidden');
  }

  private scheduleCgTimers(): void {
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

  private startPointCg(id: FrictionId, mode: 'prePanel' | 'afterWait', choice?: ChoiceKey): void {
    const point = this.level.points[id];
    const cg = point.cg;
    if (!cg) return;
    this.cgPlayed.add(id);
    this.cgCtx = { mode, pointId: id, choice };
    this.phase = 'cg';
    this.pressed.clear();
    this.syncPromptAndGoal();
    this.setupCgDom({
      asset: cg.asset,
      ariaLabel: cg.ariaLabel,
      lines: cg.lines,
      dialog: cg.dialog,
      placeholder: cg.placeholder,
    });
    this.el.cgSkip.focus({ preventScroll: true });
    this.announce(cg.skipAnnounce ?? `${cg.ariaLabel}。可随时按空格、Esc 或点击跳过。`);
    this.scheduleCgTimers();
  }

  private skipCg(): void {
    if (this.phase !== 'cg' || !this.cgCtx) return;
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
    if (this.phase !== 'cg' || !this.cgCtx) return;
    this.clearCgTimers();
    this.el.cg.classList.add('w-hidden');
    this.el.cgLine1.classList.remove('is-in');
    this.el.cgLine2.classList.remove('is-in');
    const ctx = this.cgCtx;
    this.cgCtx = null;

    if (ctx.mode === 'afterWait') {
      const id = ctx.pointId;
      const choice = ctx.choice ?? this.chosen[id]?.choice;
      if (!choice) return;
      const trans = this.level.points[id].transitions[choice];
      this.completeAfterCg(id, trans, trans.toast ?? '');
      return;
    }

    this.openPointPanel(ctx.pointId);
  }

  /** 等待后 CG 结束：按配置落点/路线继续（如 F1-A 从台阶下方进入正门路线） */
  private completeAfterCg(id: FrictionId, trans: TransitionConfig, toast: string): void {
    if (id === this.level.initialPoint) this.initialResolved = true;
    this.pointPhase[id] = 'resolved';
    const chosenChoice = this.chosen[id]?.choice;
    if (chosenChoice) {
      const opt = this.level.points[id].options[chosenChoice];
      // 与 applyAndResolve 同序：先落场景效果（含 openGate），再放置落点
      this.scene?.resolvePointVisual(id, chosenChoice, opt.resolvedBy);
    }
    if (trans.openSteps) this.scene?.setStepsOpen(true);
    if (trans.hideOwnMarker) this.scene?.setMarker(id, 'hidden', '');
    if (trans.route) this.route = trans.route;
    if (trans.landing) {
      this.scene?.placePlayer(trans.landing.x, trans.landing.y, trans.facing ?? 'front', true);
    }
    if (trans.target) {
      const nextPoint = this.level.points[trans.target];
      this.activePoint = trans.target;
      this.prox = EMPTY_PROXIMITY;
      this.scene?.setActiveTarget(trans.target, nextPoint.anchor, nextPoint.front);
      this.scene?.setGuide(trans.guideId ? (this.level.world.guidePaths[trans.guideId] ?? []) : []);
      this.scene?.setMarker(trans.target, 'active', nextPoint.activeMarkerLabel);
    }
    this.phase = 'playing';
    this.focusStage();
    this.renderHud();
    this.syncPromptAndGoal();
    if (this.pendingDeltas.length > 0) {
      this.popDeltas(this.pendingDeltas);
      this.pendingDeltas = [];
    }
    if (toast) this.showToast(toast);
    this.announce(
      trans.endAnnounce
        ? applyTemplate(trans.endAnnounce, { toast, ...counterVars(this.counters) })
        : applyTemplate(this.level.copy.advanceAnnounceTemplate, {
            toast,
            ...counterVars(this.counters),
          }),
    );
  }

  // ---------------------------------------------------------------------------
  // 结算（四项计数器 + 权重前 1–2 主要摩擦点）
  // ---------------------------------------------------------------------------
  private computeSettlement(): {
    list: ChosenOptionInfo[];
    sorted: ChosenOptionInfo[];
    top: ChosenOptionInfo[];
    extraMin: number;
  } {
    const list: ChosenOptionInfo[] = [];
    for (const id of this.level.pointOrder) {
      const rec = this.chosen[id];
      if (rec) list.push(rec.info);
    }
    const sorted = sortByWeight(this.level, list);
    return {
      list,
      sorted,
      top: sorted.slice(0, 2),
      extraMin: list.reduce((sum, c) => sum + c.extraMin, 0),
    };
  }

  /** 到达目的地：先给出明确的“抵达”收束，再由玩家主动查看结算 */
  private showArrival(): void {
    if (this.phase === 'arrival' || this.phase === 'settlement') return;
    this.phase = 'arrival';
    this.pressed.clear();
    this.activePoint = null;
    this.el.fade.classList.add('w-hidden');
    this.el.fade.classList.remove('is-on');
    this.syncPromptAndGoal();
    this.el.panel.classList.add('w-hidden');
    this.el.prompt.classList.add('w-hidden');
    this.el.wait.classList.add('w-hidden');
    this.el.cg.classList.add('w-hidden');

    const ids = this.missionRouteIds() ?? this.level.routes.primary.pointIds;
    const labels = ids.map((id) => this.routeStepLabel(id));
    const arrival = this.level.arrival;
    const vars = counterVars(this.counters);
    this.el.arriveRoute.textContent = `${arrival.routeLinePrefix}${labels.join(' → ')} → ${this.level.routes.destinationLabel}`;
    this.el.arriveStats.textContent = applyTemplate(arrival.statsTemplate, vars);
    this.el.arrive.classList.remove('w-hidden');
    this.el.arriveNext.focus({ preventScroll: true });
    this.announce(
      applyTemplate(arrival.announceTemplate, {
        title: arrival.title,
        labels: labels.join('、'),
      }),
    );
  }

  private proceedFromArrival(): void {
    if (this.phase !== 'arrival') return;
    this.el.arrive.classList.add('w-hidden');
    this.showSettlement();
  }

  private showSettlement(): void {
    if (this.phase === 'settlement') return;
    this.phase = 'settlement';
    this.pressed.clear();
    this.activePoint = null;
    this.syncPromptAndGoal();
    this.el.arrive.classList.add('w-hidden');
    this.el.panel.classList.add('w-hidden');
    this.el.prompt.classList.add('w-hidden');
    this.el.wait.classList.add('w-hidden');
    this.el.cg.classList.add('w-hidden');

    const c = this.counters;
    const { list } = this.computeSettlement();
    const settlement = this.level.settlement;
    const extraTotal = c.timeMin - this.level.baseMinutes;
    const vars = { ...counterVars(c), base: this.level.baseMinutes, extra: extraTotal };

    this.el.settleTitle.textContent = applyTemplate(settlement.titleTemplate, vars);
    this.el.settleLead.innerHTML = applyTemplate(settlement.leadTemplate, vars);

    const stats = settlement.stats.map((stat) => ({
      label: stat.label,
      value: applyTemplate(stat.valueTemplate, vars),
    }));
    this.el.settleStats.innerHTML = stats
      .map(
        (s) => `
          <div class="wstat">
            <dt>${escapeHtml(s.label)}</dt>
            <dd><strong>${escapeHtml(s.value)}</strong></dd>
          </div>`,
      )
      .join('');

    // 摩擦点按实际经过顺序讲述（B 路线为 F1 → F6 → F3 → F5）
    const ordered = (this.missionRouteIds() ?? [])
      .map((id) => list.find((x) => x.pointId === id))
      .filter((x): x is (typeof list)[number] => x !== undefined);
    const storyList = ordered.length > 0 ? ordered : list;
    // 第二关 B 路线故事更长：启用紧凑结算布局，确保 1280×720 / 1024×768 首屏完整显示确认按钮
    const compactSettlement =
      this.level.id === 'level2' && storyList.some((x) => x.pointId === 'F3' || x.pointId === 'F6');
    this.el.settle.classList.toggle('is-compact', compactSettlement);

    const storyRows = storyList
      .map((x) => {
        const point = this.level.points[x.pointId];
        const story = point.settlementStory[x.choice];
        return `
          <li class="wstory-item">
            <span class="wstory-code">${escapeHtml(x.pointId)}</span>
            <div class="wstory-body">
              <strong class="wstory-name">${escapeHtml(point.name)}</strong>
              <span class="wstory-text">${escapeHtml(story)}</span>
            </div>
          </li>`;
      })
      .join('');
    this.el.settleFrictions.innerHTML = `
      <div class="wsettle-subhead">${settlement.storySubhead}</div>
      <ol class="wstory-list">${storyRows}</ol>
      <p class="wsettle-quote">${applyTemplate(settlement.quoteTemplate, vars)}</p>
    `;
    this.el.settleNote.textContent = settlement.note;
    markLevelCleared(this.level.id);
    this.settleShownAt = performance.now();
    this.el.settle.classList.remove('w-hidden');
    (this.el.settleNextBtn ?? this.el.settleSelectBtn).focus({ preventScroll: true });
    this.announce(
      applyTemplate(settlement.announceTemplate, {
        ...vars,
        title: this.level.arrival.title,
        count: storyList.length,
      }),
    );
  }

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

  private pointMarkerViewState(id: FrictionId): MarkerState {
    const ph = this.pointPhase[id];
    if (ph === 'resolved') return 'resolved';
    if (ph === 'pending' && this.activePoint === id) return 'active';
    return 'hidden';
  }

  /** 选项的简要代价文案（基于与结算同源的数据，避免指引与面板口径不一致） */
  private optionBrief(pointId: FrictionId, choice: ChoiceKey): string {
    const opt = this.level.points[pointId].options[choice];
    const info = getChosenOptionInfo(this.level, pointId, choice);
    if (opt.unavailable) return `${info.title}（暂未开放，二期开放）`;
    const parts: string[] = [];
    if (info.detourM > 0) parts.push(`绕路 ${info.detourM} 米`);
    if (info.extraMin > 0) parts.push(`多花 ${info.extraMin} 分钟`);
    if (info.waitMin > 0) {
      parts.push(
        opt.waitRange
          ? `等待约 ${opt.waitRange[0]}–${opt.waitRange[1]} 分钟（本趟按 ${opt.waitMin} 分钟计）`
          : `等待 ${info.waitMin} 分钟`,
      );
    }
    if (info.help > 0) parts.push(`求助 +${info.help}`);
    if (info.extraClicks > 0) parts.push(`额外点击 ${info.extraClicks} 次`);
    return `${info.title}（${parts.join('、')}）`;
  }

  /** 路线步骤条上的点位标签（换路等选项可在配置中覆盖） */
  private routeStepLabel(id: FrictionId): string {
    const rec = this.chosen[id];
    if (rec) {
      const override = this.level.points[id].transitions[rec.choice].routeStepOverride;
      if (override) return override;
    }
    return this.level.points[id].routeStepLabel;
  }

  /** 当前已确定的路线点位；初始点尚未选择前返回 null */
  private missionRouteIds(): readonly FrictionId[] | null {
    const routes = this.level.routes;
    if (this.route === routes.alternate.key) return routes.alternate.pointIds;
    if (this.route === routes.primary.key || this.initialResolved || this.initialChoice !== null) {
      return routes.primary.pointIds;
    }
    return null;
  }

  /** 当前阶段“我们要去哪、要做什么”的详细指引 */
  private missionDetail(): string {
    const pointId = this.activePoint;
    const copy = this.level.copy;
    if (this.phase === 'loading') return copy.loadingDetail;
    if (this.phase === 'briefing') return copy.briefingDetail;
    if (this.phase === 'arrival') return copy.arrivalDetail;
    if (this.phase === 'settlement') return copy.settlementDetail;
    if (this.phase === 'finishing') return copy.finishingDetail;
    if (this.phase === 'wait' && this.waitCtx) {
      const ctx = this.waitCtx;
      const fallback = defaultWaitCard(this.level.points[ctx.pointId].options[ctx.choice]);
      return this.waitCardCopy?.missionDetail ?? fallback.missionDetail;
    }
    if (this.phase === 'cg' && this.cgCtx) {
      const point = this.level.points[this.cgCtx.pointId];
      if (this.cgCtx.mode === 'afterWait') {
        return point.cg?.missionDetail ?? '';
      }
      return `正在观看「${point.name}」的现场 CG：看完或跳过后再打开处理面板。可点击或按空格 / Esc 跳过；期间计数器暂停。`;
    }
    if (this.phase === 'transition') {
      return this.transitionDetail ?? copy.transitionDefaultDetail;
    }
    if (this.phase === 'panel' && this.panelPoint) {
      const id = this.panelPoint;
      const point = this.level.points[id];
      return `请选择处理「${point.name}」的方式：A ${this.optionBrief(id, 'A')}；B ${this.optionBrief(id, 'B')}。${point.mission.panelOutcome}`;
    }
    if (this.phase === 'playing' && pointId) {
      const point = this.level.points[pointId];
      const near = this.prox.pointId === pointId && this.prox.near80;
      if (near) {
        return `${point.mission.near}选项：A ${this.optionBrief(pointId, 'A')}；B ${this.optionBrief(pointId, 'B')}。`;
      }
      if (this.routeSwitchUsed && point.mission.afterSwitchTravel) {
        return point.mission.afterSwitchTravel;
      }
      return point.mission.travel;
    }
    return this.level.points[this.level.initialPoint].mission.travel;
  }

  /** 渲染“任务指引”详情与路线步骤条 */
  private renderMission(): void {
    const detail = this.missionDetail();
    if (this.el.missionDetail.textContent !== detail) this.el.missionDetail.textContent = detail;

    const ids = this.missionRouteIds();
    this.el.briefBtn.disabled = this.phase !== 'playing';

    const parts: string[] = [];
    if (!ids) {
      const initial = this.level.points[this.level.initialPoint];
      parts.push(`<span class="wstep is-current">● ${escapeHtml(initial.routeStepLabel)}</span>`);
      parts.push('<span class="wroute-arrow" aria-hidden="true">→</span>');
      parts.push(`<span class="wroute-hint">${this.level.routes.pendingHintHtml}</span>`);
      this.el.route.setAttribute('aria-label', this.level.routes.pendingAriaLabel);
    } else {
      const labels: string[] = [];
      ids.forEach((id, idx) => {
        let state: MissionStepState = 'todo';
        if (this.pointPhase[id] === 'resolved' || this.pointPhase[id] === 'skipped') state = 'done';
        else if (this.activePoint === id) state = 'current';
        else if (id === this.level.initialPoint && this.initialChoice !== null) state = 'done';
        const label = this.routeStepLabel(id);
        const mark = state === 'done' ? '✓ ' : state === 'current' ? '● ' : '';
        parts.push(`<span class="wstep is-${state}">${escapeHtml(mark + label)}</span>`);
        labels.push(`${label}${state === 'done' ? '（已完成）' : state === 'current' ? '（当前）' : ''}`);
        if (idx < ids.length - 1) parts.push('<span class="wroute-arrow" aria-hidden="true">→</span>');
      });
      parts.push('<span class="wroute-arrow" aria-hidden="true">→</span>');
      let goalState: MissionStepState = 'todo';
      if (this.phase === 'arrival' || this.phase === 'settlement') goalState = 'done';
      else if (this.phase === 'finishing') goalState = 'current';
      const goalMark = goalState === 'done' ? '✓ ' : goalState === 'current' ? '● ' : '';
      const destination = this.level.routes.destinationLabel;
      parts.push(`<span class="wstep is-${goalState}">${escapeHtml(goalMark + destination)}</span>`);
      labels.push(`${destination}${goalState === 'done' ? '（已完成）' : goalState === 'current' ? '（当前）' : ''}`);
      this.el.route.setAttribute('aria-label', `本段路线：${labels.join(' → ')}`);
    }
    const html = parts.join('');
    if (this.el.route.innerHTML !== html) this.el.route.innerHTML = html;
  }

  /** 同步当前目标文字与场景内交互提示（点位通用） */
  private syncPromptAndGoal(): void {
    const playing = this.phase === 'playing';
    const active = this.activePoint;
    const near =
      playing &&
      active !== null &&
      this.prox.pointId === active &&
      this.prox.near80 &&
      this.pointPhase[active] === 'pending';
    const mode: FrictionId | null = near ? active : null;

    if (mode !== this.promptPoint) {
      this.promptPoint = mode;
      if (mode) {
        const verb = this.level.points[mode].promptVerb;
        this.el.prompt.innerHTML = `<kbd>E</kbd> / <kbd>空格</kbd>：${escapeHtml(verb)}`;
      } else {
        this.el.prompt.innerHTML = '';
      }
    }
    this.el.prompt.classList.toggle('w-hidden', mode === null);

    const copy = this.level.copy;
    let goal: string;
    if (this.phase === 'briefing') goal = copy.goalBriefing;
    else if (this.phase === 'settlement') goal = copy.goalSettlement;
    else if (this.phase === 'arrival') goal = copy.goalArrival;
    else if (this.phase === 'finishing' || !active) goal = copy.goalFinishing;
    else {
      const point = this.level.points[active];
      if (this.phase === 'panel' || this.phase === 'wait' || this.phase === 'cg') goal = point.viewGoal;
      else if (this.phase === 'transition') goal = point.travelGoal;
      else goal = near ? point.viewGoal : point.travelGoal;
    }
    if (goal !== this.goalText) {
      this.goalText = goal;
      this.el.goal.textContent = goal;
    }
    this.renderMission();
    // 兜底同步标记显示（状态变化时 setMarker 已在流程中调用）
    void this.pointMarkerViewState;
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
    }, 2600);
  }

  private announce(text: string): void {
    this.el.announcer.textContent = '';
    window.setTimeout(() => {
      this.el.announcer.textContent = text;
    }, 30);
  }

  // ---------------------------------------------------------------------------
  // 每帧：定位“E / 空格：……”提示到当前目标锚点附近
  // ---------------------------------------------------------------------------
  private tick = (): void => {
    requestAnimationFrame(this.tick);
    if (!this.scene) return;
    if (this.promptPoint === null || this.el.prompt.classList.contains('w-hidden')) return;
    const id = this.promptPoint;
    const point = this.level.points[id];
    const sp = this.scene.worldToScreen(point.anchor.x, point.anchor.y);
    const x = Math.min(VIEW_W - 130, Math.max(130, sp.x));
    const y = Math.min(VIEW_H - 64, Math.max(64, sp.y + point.promptOffsetY));
    this.el.prompt.style.left = `${x}px`;
    this.el.prompt.style.top = `${y}px`;
  };
}
