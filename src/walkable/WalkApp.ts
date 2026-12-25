// 「可操控等距切片」DOM 控制层：
// HUD、F1–F6 面板、等待跳切卡、CG（F1 等待后 E 风格；F2–F6 首次开面板前）、
// 换路/绕楼转场、结算权重与主要摩擦点、键盘可达与焦点管理。
import Phaser from 'phaser';
import { WalkScene } from './WalkScene';
import type { MarkerState, WalkHost, WalkSceneApi } from './types';
import {
  EMPTY_PROXIMITY,
  F1_ANCHOR,
  F1_FRONT,
  F4B_LANDING,
  F5_ANCHOR,
  F5_FRONT,
  GUIDE_TO_F2,
  GUIDE_TO_F3,
  GUIDE_TO_F4,
  GUIDE_TO_F5_FROM_F3,
  GUIDE_TO_F5_FROM_F4,
  GUIDE_TO_F5_FROM_F4B,
  GUIDE_TO_F6,
  SIDE_EXIT,
  STEP_BOTTOM,
  VIEW_H,
  VIEW_W,
  type ChoiceKey,
  type FrictionId,
  type Point,
  type Proximity,
} from './world';
import {
  FRICTION_DEFS,
  POINT_GEO,
  POINT_NAMES,
  POINT_ORDER,
  getChosenOptionInfo,
  sortByWeight,
  type ChosenOptionInfo,
  type FrictionOption,
} from './frictions';
import {
  BASE_MINUTES,
  applyF1Choice,
  createInitialCounters,
  formatHud,
  hudAriaLabel,
  type Counters,
} from './state';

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
// F1-A 使用单元门 CG（与三级台阶独白一致），不再使用 style-e 电梯图；F4 继续使用地铁电梯 CG
const F1_CG_ASSET = 'cg-f2-unit-door.jpg';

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

/** 点位提示相对锚点的纵向偏移（避开标签与角色） */
const PROMPT_OFFSET_Y: Record<FrictionId, number> = {
  F1: 64,
  F2: 98,
  F3: 98,
  F4: 98,
  F5: 98,
  F6: 98,
};

const VIEW_GOAL: Record<FrictionId, string> = {
  F1: '查看台阶',
  F2: '查看路缘',
  F3: '查看坡道',
  F4: '查看直梯',
  F5: '查看升降平台',
  F6: '查看天桥',
};

const TRAVEL_GOAL: Record<FrictionId, string> = {
  F1: '前往单元门台阶',
  F2: '前往小区正门',
  F3: '前往 B 口坡道',
  F4: '前往 A 口直梯',
  F5: '前往站厅升降平台',
  F6: '前往侧门天桥',
};

const ACTIVE_MARKER_LABEL: Record<FrictionId, string> = {
  F1: 'F1 · 台阶',
  F2: 'F2 · 正门路缘',
  F3: 'F3 · 单车堵坡道',
  F4: 'F4 · A 口直梯停运',
  F5: 'F5 · 升降平台停运',
  F6: 'F6 · 侧门天桥',
};

type MissionStepState = 'done' | 'current' | 'todo';

const ROUTE_POINTS_A: readonly FrictionId[] = ['F1', 'F2', 'F4', 'F5'];
const ROUTE_POINTS_B: readonly FrictionId[] = ['F1', 'F6', 'F3', 'F5'];

const ROUTE_STEP_LABEL: Record<FrictionId, string> = {
  F1: 'F1 台阶',
  F2: 'F2 正门路缘',
  F3: 'F3 B口坡道',
  F4: 'F4 A口直梯',
  F5: 'F5 升降平台',
  F6: 'F6 侧门天桥',
};

/** 未靠近目标点时：说明我们要去哪里、接下来要做什么 */
const MISSION_TRAVEL: Record<FrictionId, string> = {
  F1: '你坐轮椅从单元门口出发，要去地铁站站台。先跟着橙黄虚线和箭头走到单元门台阶前；靠近后会自动弹出处理选项，也可按 E / 空格打开。',
  F2: '沿橙黄虚线和箭头穿过门前地砖，走到小区正门的缘石坡道。靠近路缘会自动弹出处理选项；处理完后继续沿指引前往地铁 A 口直梯。',
  F4: '继续沿橙黄虚线和箭头走到地铁 A 口的直梯亭。直梯正在停运：可以按呼叫按钮等工作人员，或直接换去 B 口进站。',
  F5: '沿橙黄虚线和箭头走到站厅里的升降平台前。升降平台停运：可以等工作人员启动备用平台，或走到站台另一端；处理完就到达站台。',
  F6: '你选了绕楼，从侧门通道接回小区路。沿橙黄虚线和箭头前往侧门天桥：前面只有台阶没有坡道，处理完还要经过 B 口坡道 F3，再去站厅升降平台 F5。',
  F3: '沿橙黄虚线和箭头顺着小区路前往地铁 B 口，处理被共享单车堵住的坡道口。清开单车后继续前往站厅升降平台 F5。',
};

/** 已靠近当前目标点时：提示打开面板 */
const MISSION_NEAR: Record<FrictionId, string> = {
  F1: '你坐轮椅从单元门口出发，要去地铁站站台。现在已到单元门台阶前：按 E / 空格 / Enter 打开选择面板。',
  F2: '已到小区正门缘石前：按 E / 空格打开选择面板。',
  F3: '已到 B 口坡道口，坡道和盲道被共享单车堵住：按 E / 空格打开选择面板。',
  F4: '已到 A 口直梯亭前，直梯贴着停运带：按 E / 空格打开选择面板。',
  F5: '已到站厅升降平台前，平台停运：按 E / 空格打开选择面板。',
  F6: '已到侧门天桥前，只有台阶没有坡道：按 E / 空格打开选择面板。',
};

/** 选项面板打开时：说明两种选择之后会怎样 */
const MISSION_PANEL_OUTCOME: Record<FrictionId, string> = {
  F1: '选 A 会先播放等待跳切卡和单元门 CG，再从台阶下方继续；选 B 会淡出转到楼侧通道，之后走侧门路线 F6 → F3 → F5。',
  F2: '选 A 继续走正门路线去 A 口直梯；选 B 请路人协助，路缘仍保持没有坡口。',
  F3: '两种选择都会清开坡道与盲道，之后前往站厅升降平台 F5。',
  F4: '选 A 留在 A 口等工作人员；选 B 换去 B 口直接进站厅，不经过也不补算 F3，之后前往 F5 升降平台。',
  F5: '两种选择都会下到站台，随后显示本段结算。',
  F6: '选 A 绕斑马线时天桥保持原样；选 B 由路人协助抬过天桥。之后前往 B 口坡道 F3。',
};

/** 结算页的“这一路卡在哪”：每个已处理摩擦点用一句话讲清障碍与轮椅使用者的实际代价 */
const SETTLEMENT_STORY: Record<`${FrictionId}-${ChoiceKey}`, string> = {
  'F1-A': '单元门有 3 级台阶且没有坡道：等物业送临时坡道 12 分钟，求助 1 次。',
  'F1-B': '单元门有 3 级台阶且没有坡道：只能绕楼走无障碍入口，多走 600 米、多花 10 分钟。',
  'F2-A': '小区正门路缘没有坡口：绕到下一个路口，多走 350 米、多花 6 分钟。',
  'F2-B': '小区正门路缘没有坡口：请路人抬轮下路缘，等 3 分钟、求助 1 次；路缘还是原样。',
  'F3-A': 'B 口坡道和盲道被共享单车堵死：自己挪车花 4 分钟，额外点击 1 次。',
  'F3-B': 'B 口坡道和盲道被共享单车堵死：请保安/店员挪车，等 3 分钟、求助 1 次。',
  'F4-A': 'A 口直梯停运：等工作人员开侧门，等 15 分钟、求助 1 次；直梯仍停运。',
  'F4-B': 'A 口直梯停运：站前换去 B 口，多走 350 米、多花 7 分钟（不经过 F3）。',
  'F5-A': '站厅升降平台停运：等工作人员启动备用平台，等 20 分钟、求助 1 次。',
  'F5-B': '站厅升降平台停运：走到站台另一端，多走 400 米、多花 10 分钟。',
  'F6-A': '侧门天桥只有台阶、没有坡道：绕地面斑马线，多走 500 米、多花 8 分钟。',
  'F6-B': '侧门天桥只有台阶、没有坡道：请路人抬过天桥，等 5 分钟、求助 1 次；天桥还是原样。',
};

interface ChosenRecord {
  choice: ChoiceKey;
  info: ChosenOptionInfo;
}

interface WaitCtx {
  kind: 'f1Wait' | 'wait' | 'action';
  pointId: FrictionId;
  choice: ChoiceKey;
}

interface CgCtx {
  mode: 'f1' | 'prePanel';
  pointId: FrictionId;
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

/** 选项代价标签（选择前显示完整四项代价；F3-A 额外显示额外点击） */
function costTagsHtml(opt: FrictionOption): string {
  const tags: Array<{ text: string; warn: boolean }> = [
    { text: `行程 +${opt.extraMin + opt.waitMin}′`, warn: false },
    { text: `绕路 +${opt.detourM}m`, warn: false },
    { text: `等待 ${opt.waitMin}′`, warn: opt.waitMin > 0 },
    { text: opt.help > 0 ? `求助 +${opt.help}` : '求助 0', warn: opt.help > 0 },
  ];
  if (opt.extraClicks > 0) tags.push({ text: `额外点击 ${opt.extraClicks} 次`, warn: false });
  return tags
    .map((t) => `<span class="wcost${t.warn ? ' wcost-warn' : ''}">${escapeHtml(t.text)}</span>`)
    .join('');
}

export class WalkApp implements WalkHost {
  private root!: HTMLElement;
  private phase: Phase = 'loading';
  private reducedMotion = false;

  private scene: WalkSceneApi | null = null;
  private sceneReady = false;

  private counters: Counters = createInitialCounters();
  private chosen: Partial<Record<FrictionId, ChosenRecord>> = {};
  private pointPhase: Record<FrictionId, PointPhase> = {
    F1: 'pending',
    F2: 'pending',
    F3: 'pending',
    F4: 'pending',
    F5: 'pending',
    F6: 'pending',
  };
  private activePoint: FrictionId | null = 'F1';
  private route: 'A' | 'B' | null = null;
  private f4SwitchedToB = false;
  private f3Skipped = false;
  private extraClicks = 0;

  // 视觉状态字段（与设计单一致）
  private curbState: 'missing' = 'missing';
  private bikesState: 'blocked' | 'cleared' = 'blocked';
  private bikesMovedBy: 'self' | 'staff' | null = null;
  private aElevatorState: 'out_of_service' = 'out_of_service';
  private platformLiftState: 'out_of_service' = 'out_of_service';
  private bridgeState: 'stairs_only' = 'stairs_only';

  private f1Choice: ChoiceKey | null = null;
  private f1Resolved = false;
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
      (window as unknown as { __walkDebug?: () => unknown }).__walkDebug = () => {
        const settlement = this.computeSettlement();
        const chosenObj: Record<string, unknown> = {};
        for (const id of POINT_ORDER) {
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
        return {
          phase: this.phase,
          counters: { ...this.counters },
          extraMin: settlement.extraMin,
          activePoint: this.activePoint,
          route: this.route,
          f1Choice: this.f1Choice,
          f1Resolved: this.f1Resolved,
          f1AutoOpened: this.autoOpened.has('F1'),
          pointPhase: { ...this.pointPhase },
          chosen: chosenObj,
          f4SwitchedToB: this.f4SwitchedToB,
          f3Skipped: this.f3Skipped,
          extraClicks: this.extraClicks,
          weights: Object.fromEntries(settlement.sorted.map((c) => [c.pointId, c.weight])),
          topFrictionIds: settlement.top.map((c) => c.pointId),
          visual: {
            curbState: this.curbState,
            bikesState: this.bikesState,
            bikesMovedBy: this.bikesMovedBy,
            aElevatorState: this.aElevatorState,
            platformLiftState: this.platformLiftState,
            bridgeState: this.bridgeState,
          },
          cgPlayed: [...this.cgPlayed],
          player: this.scene?.getPlayerPosition() ?? null,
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
              <div id="walk-mission" class="wmission" aria-label="当前任务指引">
                <div class="wmission-head">
                  <span class="wmission-kicker">任务指引</span>
                  <span class="wmission-dest">最终目的地：地铁站台</span>
                  <button id="walk-brief-btn" type="button" class="wmission-btn">重看任务</button>
                </div>
                <p id="walk-mission-detail" class="wmission-detail">你坐轮椅从单元门口出发，要去地铁站站台。跟着橙黄虚线和箭头走到单元门台阶前；靠近后会自动弹出处理选项，也可按 E / 空格打开。</p>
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
              <div id="walk-load-title" class="wloading-title">正在加载场景…</div>
              <div id="walk-load-bar" class="wloading-bar" role="progressbar" aria-label="场景加载进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                <i id="walk-load-fill"></i>
              </div>
              <div id="walk-load-pct" class="wloading-pct">0%</div>
            </div>
          </div>

          <div id="walk-brief" class="wbrief w-hidden" role="dialog" aria-modal="true" aria-labelledby="wbrief-title">
            <div class="wbrief-card">
              <div class="wbrief-kicker">《一平方米》第一关 · 数字原型</div>
              <h2 id="wbrief-title" class="wbrief-title">从家到地铁站</h2>
              <p class="wbrief-lead">你坐轮椅，独自出门去地铁站。这段路从<b>单元门口</b>开始，到<b>地铁站站台</b>结束。</p>
              <div class="wbrief-grid">
                <section class="wbrief-box">
                  <h3>你的任务</h3>
                  <ol>
                    <li>跟着橙黄虚线、头顶方向箭头和左上角「任务指引」，走到沿途的摩擦点。</li>
                    <li>每个摩擦点有 A / B 两个办法：靠近会自动弹出面板，也可以按 E / 空格打开。</li>
                    <li>一路处理完 4 个摩擦点，最后到达地铁站台，本段就完成了。</li>
                  </ol>
                </section>
                <section class="wbrief-box">
                  <h3>这一路会怎么走</h3>
                  <ul>
                    <li><b>F1 单元门台阶</b>：先决定怎么下台阶。<br/>A 正门路线：F2 正门路缘 → F4 A口直梯 → F5 升降平台；<br/>B 绕楼路线：F6 侧门天桥 → F3 B口坡道 → F5 升降平台。</li>
                    <li>处理完 <b>F5 站厅升降平台</b>后，你就到达地铁站台，会看到「到达目的地」并查看本趟结算。</li>
                  </ul>
                </section>
              </div>
              <div class="wbrief-note">
                <b>没有失败、没有倒计时。</b>每个选择只会改变四件事：行程时间、绕路里程、等待时间、求助次数。
              </div>
              <div class="wbrief-keys" aria-label="操作提示">
                <span><kbd>WASD</kbd> / <kbd>方向键</kbd> 移动</span>
                <span><kbd>E</kbd> / <kbd>空格</kbd> 交互</span>
                <span><kbd>↑</kbd> / <kbd>↓</kbd> + <kbd>Enter</kbd> 选择</span>
                <span><kbd>Esc</kbd> 关闭面板</span>
              </div>
              <button id="wbrief-start" type="button" class="wbtn wbtn-primary wbrief-start">开始出发 · 去地铁站</button>
            </div>
          </div>

          <section id="walk-panel" class="wpanel w-hidden" role="dialog" aria-modal="true" aria-labelledby="wpanel-title" aria-describedby="wpanel-sub">
            <div class="wpanel-head">
              <h2 id="wpanel-title" class="wpanel-title">F1 · 单元门台阶</h2>
              <p id="wpanel-sub" class="wpanel-sub">3 级台阶，无坡道</p>
            </div>
            <p id="wpanel-lead" class="wpanel-lead">台阶就在门口。你可以：</p>
            <div id="wpanel-opts" class="wpanel-opts" role="radiogroup" aria-label="处理台阶的两个选择">
              <button id="walk-opt-a" type="button" class="wopt" role="radio" aria-checked="false">
                <span class="wopt-badge" aria-hidden="true">A</span>
                <span class="wopt-main">
                  <span class="wopt-title" id="wopt-a-title">等物业送临时坡道</span>
                  <span class="wopt-hint" id="wopt-a-hint">物业送来临时坡道后，从台阶下去</span>
                  <span class="wopt-costs" id="wopt-a-costs"><span class="wcost wcost-warn">等待 12 分钟</span><span class="wcost wcost-warn">求助 +1</span></span>
                </span>
              </button>
              <button id="walk-opt-b" type="button" class="wopt" role="radio" aria-checked="false">
                <span class="wopt-badge wopt-badge-b" aria-hidden="true">B</span>
                <span class="wopt-main">
                  <span class="wopt-title" id="wopt-b-title">绕楼后无障碍入口</span>
                  <span class="wopt-hint" id="wopt-b-hint">走楼侧通道，接回小区路，不求助</span>
                  <span class="wopt-costs" id="wopt-b-costs"><span class="wcost">+600m</span><span class="wcost">+10 分钟</span></span>
                </span>
              </button>
            </div>
            <div class="wpanel-foot">↑ / ↓ 选择 · Enter 确认 · Esc 关闭</div>
          </section>

          <div id="walk-wait" class="woverlay w-hidden" role="dialog" aria-modal="true" aria-labelledby="wwait-title">
            <div class="wwait-card">
              <div id="wwait-kicker" class="wwait-kicker">时间跳切 · 不用真的等</div>
              <h2 id="wwait-title" class="wwait-title">等待 12 分钟</h2>
              <p id="wwait-sub" class="wwait-sub">时间 +12 分钟 / 求助 +1</p>
              <div id="wwait-bar" class="wwait-bar" aria-hidden="true"><i id="wwait-fill"></i></div>
              <button id="wwait-skip" type="button" class="wbtn wbtn-primary">跳过（空格 / 点击）</button>
              <div id="wwait-foot" class="wwait-foot">约 1.5 秒后自动继续 · 期间计数器暂停</div>
            </div>
          </div>

          <div id="walk-cg" class="wcg w-hidden" role="dialog" aria-modal="true" aria-label="在单元门口等待物业">
            <img id="wcg-img" class="wcg-img" alt="" />
            <div id="wcg-fallback" class="wcg-fallback w-hidden">画面暂时没加载出来</div>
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

          <div id="walk-arrive" class="warrive w-hidden" role="dialog" aria-modal="true" aria-labelledby="warrive-title">
            <div class="warrive-card">
              <div class="warrive-badge" aria-hidden="true">✓</div>
              <div class="warrive-kicker">抵达目的地</div>
              <h2 id="warrive-title" class="warrive-title">地铁站台</h2>
              <p class="warrive-text">升降平台把你送到了站台。从家门口的单元门到地铁站台，这一趟走完了。</p>
              <p id="warrive-route" class="warrive-route">本次路线：F1 台阶 → 站台</p>
              <p id="warrive-stats" class="warrive-stats">行程 9 分钟 · 绕路 0 米 · 等待 0 分钟 · 求助 0 次</p>
              <p class="warrive-hint">接下来看看这一趟多花了多少时间、卡在了哪里。</p>
              <button id="warrive-next" type="button" class="wbtn wbtn-primary warrive-next">查看本趟结算</button>
            </div>
          </div>

          <div id="walk-settle" class="wsettle w-hidden" role="dialog" aria-modal="true" aria-labelledby="wsettle-title">
            <div class="wsettle-card">
              <div class="wsettle-kicker">任务完成 · 这一趟走完了</div>
              <h2 id="wsettle-title" class="wsettle-title">这一趟，你用了 62 分钟</h2>
              <p id="wsettle-lead" class="wsettle-lead">如果一路无障碍，这段路只要 9 分钟；这一趟，你多花了 53 分钟。</p>
              <dl class="wsettle-stats" id="wsettle-stats"></dl>
              <div class="wsettle-frictions" id="wsettle-frictions"></div>
              <p class="wsettle-note" id="wsettle-note">站台之后的路，这里还没做到。</p>
              <div class="wsettle-foot">
                <span class="wsettle-end">这一段走完了 · 谢谢你走这一段</span>
                <button id="wsettle-end-btn" type="button" class="wbtn wbtn-primary">完成 · 返回标题</button>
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
      settleEndBtn: byId<HTMLButtonElement>('wsettle-end-btn'),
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
    this.el.settleEndBtn.addEventListener('click', () => {
      // 防止在到达页用空格/回车进入结算时，同一次按键的抬起/原生点击把玩家直接带出
      if (performance.now() - this.settleShownAt < 260) return;
      this.exitToTitle();
    });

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
          if (k === 'walk-bg') return '背景';
          if (k.startsWith('hero-')) return '角色';
          if (k === 'prop-f5-lift') return '升降平台';
          if (k === 'prop-f6-overpass') return '天桥台阶';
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
    this.renderHud();
    // 初始目标 F1（沿用现有流程与文案）
    this.activePoint = 'F1';
    scene.setStepsOpen(false);
    scene.setActiveTarget('F1', F1_ANCHOR, F1_FRONT);
    scene.setGuide([]);
    scene.setMarker('F1', 'active', ACTIVE_MARKER_LABEL.F1);
    for (const id of ['F2', 'F3', 'F4', 'F5', 'F6'] as const) {
      scene.setMarker(id, 'hidden', '');
    }
    this.openInitialBriefing();
  }

  /** 开场任务说明：先讲清“我们是谁、要去哪、这一路做什么”，再开始移动 */
  private openInitialBriefing(): void {
    this.phase = 'briefing';
    this.briefOpen = true;
    this.briefFromPlay = false;
    this.briefOpenedAt = performance.now();
    this.pressed.clear();
    this.el.briefStart.textContent = '开始出发 · 去地铁站';
    this.el.brief.classList.remove('w-hidden');
    this.syncPromptAndGoal();
    this.el.briefStart.focus({ preventScroll: true });
    this.announce('任务说明：你坐轮椅从单元门口出发，要去地铁站站台。看完后按 Enter 或空格开始出发。');
  }

  /** 游玩中重看任务说明（不丢进度，关闭后从原位置继续） */
  private openBriefing(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'briefing';
    this.briefOpen = true;
    this.briefFromPlay = true;
    this.briefOpenedAt = performance.now();
    this.pressed.clear();
    this.el.briefStart.textContent = '继续这一段';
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
      this.briefFromPlay
        ? '继续这一段。跟着橙黄虚线、箭头和左上角任务指引前进。'
        : '出发。跟着橙黄虚线、箭头和左上角任务指引，先走到单元门台阶前。',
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
  // 目标触发：F1 直接开面板；F2–F6 首次先播 CG 再开面板
  // ---------------------------------------------------------------------------
  private triggerPoint(id: FrictionId): void {
    if (this.phase !== 'playing' || this.activePoint !== id) return;
    if (this.pointPhase[id] !== 'pending') return;
    this.openedOnce.add(id);
    if (id === 'F1') {
      this.openPanelF1();
      return;
    }
    if (!this.cgPlayed.has(id)) {
      this.startPrePanelCg(id);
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
        // 忽略长按移动键触发的自动重复，避免自动弹出面板后选项被快速来回切换
        if (repeat) return;
        this.setOptionIndex(this.optionIndex + (code === 'ArrowDown' ? 1 : -1));
        return;
      }
      if (code === 'Digit1' || code === 'Numpad1') {
        e.preventDefault();
        if (repeat) return;
        this.choose('A');
        return;
      }
      if (code === 'Digit2' || code === 'Numpad2') {
        e.preventDefault();
        if (repeat) return;
        this.choose('B');
        return;
      }
      if (code === 'Tab') {
        e.preventDefault();
        if (repeat) return;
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
      // 只有焦点在「结束试玩」按钮上时，空格 / 回车才退出；忽略长按自动重复，避免跳过等待/结算过场后直接被带出
      if (code === 'Enter' || code === 'Space') {
        if (document.activeElement === this.el.settleEndBtn) {
          e.preventDefault();
          if (!repeat) this.exitToTitle();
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
  // F1 面板（保留原有文案与流程）
  // ---------------------------------------------------------------------------
  private openPanelF1(): void {
    if (this.phase !== 'playing' || this.f1Resolved) return;
    this.panelPoint = 'F1';
    this.phase = 'panel';
    this.panelOpenedAt = performance.now();
    this.pressed.clear();
    this.pendingDeltas = [];
    this.el.fade.classList.remove('is-on');
    this.el.panel.classList.remove('w-hidden');
    this.syncPromptAndGoal();
    this.setOptionIndex(0);
    this.announce(
      'F1 单元门台阶，三级台阶无坡道。A 等物业送临时坡道：等待 12 分钟，求助 1 次。B 绕楼后无障碍入口：加 600 米，加 10 分钟。',
    );
  }

  // ---------------------------------------------------------------------------
  // F2–F6 面板（动态填充；选择前显示完整四项代价）
  // ---------------------------------------------------------------------------
  private openPointPanel(id: Exclude<FrictionId, 'F1'>): void {
    if (this.pointPhase[id] !== 'pending') return;
    const def = FRICTION_DEFS[id];
    this.panelPoint = id;
    this.phase = 'panel';
    this.panelOpenedAt = performance.now();
    this.pressed.clear();
    this.pendingDeltas = [];
    this.el.panelTitle.textContent = `${id} · ${def.name}`;
    this.el.panelSub.textContent = def.sub;
    this.el.panelLead.textContent = def.lead;
    this.el.panelOpts.setAttribute('aria-label', `处理${def.name}的两个选择`);
    const a = def.options.A;
    const b = def.options.B;
    this.el.optATitle.textContent = a.title;
    this.el.optAHint.textContent = a.hint;
    this.el.optACosts.innerHTML = costTagsHtml(a);
    this.el.optBTitle.textContent = b.title;
    this.el.optBHint.textContent = b.hint;
    this.el.optBCosts.innerHTML = costTagsHtml(b);
    this.el.fade.classList.remove('is-on');
    this.el.panel.classList.remove('w-hidden');
    this.syncPromptAndGoal();
    this.setOptionIndex(0);
    this.announce(`${id} ${def.name}。A ${a.title}：${costAnnounce(a)}。B ${b.title}：${costAnnounce(b)}。`);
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
    this.announce(id === 'F1' ? '已关闭面板，台阶仍未解决' : `已关闭面板，${POINT_NAMES[id]}仍未处理`);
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
    const id = this.panelPoint;
    if (id === 'F1') {
      if (this.f1Choice) return;
      this.f1Choice = choice;
      this.panelPoint = null;
      this.el.panel.classList.add('w-hidden');
      this.el.optA.blur();
      this.el.optB.blur();
      if (choice === 'A') this.startF1Wait();
      else this.startF1Detour();
      return;
    }
    if (this.pointPhase[id] !== 'pending') return;
    this.panelPoint = null;
    this.el.panel.classList.add('w-hidden');
    this.el.optA.blur();
    this.el.optB.blur();
    const opt = FRICTION_DEFS[id].options[choice];
    if (opt.waitMin > 0) {
      this.startPointWaitCard(id, choice);
    } else if (opt.extraClicks > 0) {
      this.startActionCard(id, choice);
    } else {
      this.applyAndResolve(id, choice);
    }
  }

  // ---------------------------------------------------------------------------
  // F1-A：等待 12′ 跳切卡 → 入账 → E 风格 CG → 台阶下方继续（A 路线 → F2）
  // ---------------------------------------------------------------------------
  private startF1Wait(): void {
    this.waitCtx = { kind: 'f1Wait', pointId: 'F1', choice: 'A' };
    this.phase = 'wait';
    this.pressed.clear();
    this.syncPromptAndGoal();
    this.el.hud.classList.add('is-paused');
    this.el.pauseBadge.classList.remove('w-hidden');
    this.setWaitDom({
      kicker: '时间跳切 · 不用真的等',
      title: '等待 12 分钟',
      sub: '时间 +12 分钟 / 求助 +1',
      button: '跳过（空格 / 点击）',
      foot: '约 1.5 秒后自动继续 · 期间计数器暂停',
      showBar: true,
    });
    this.el.waitSkip.focus({ preventScroll: true });
    this.announce('等待 12 分钟，时间加 12 分钟，求助加 1 次。可以按空格跳过。');
    this.waitTimer = window.setTimeout(() => this.finishWait(), WAIT_MS);
  }

  private startCgF1(): void {
    this.cgPlayed.add('F1');
    this.cgCtx = { mode: 'f1', pointId: 'F1' };
    this.phase = 'cg';
    this.pressed.clear();
    this.syncPromptAndGoal();
    this.setupCgDom({
      asset: F1_CG_ASSET,
      ariaLabel: '单元门口的三级台阶与窄坡道',
      lines: [
        '“门就在眼前。三级台阶，十二分钟，等一块临时坡道。”',
        '“不是轮椅过不去，是这里还没有坡道。”',
      ],
      dialog: true,
    });
    this.el.cgSkip.focus({ preventScroll: true });
    this.announce('在台阶前等待物业。可随时按空格、Esc 或点击跳过。');
    this.scheduleCgTimers();
  }

  // ---------------------------------------------------------------------------
  // F1-B：入账 → 0.8s 淡出转场到楼侧出口 → B 路线（侧门 → F6）
  // ---------------------------------------------------------------------------
  private startF1Detour(): void {
    this.phase = 'transition';
    this.pressed.clear();
    this.route = 'B';
    this.chosen.F1 = { choice: 'B', info: getChosenOptionInfo('F1', 'B') };
    this.counters = applyF1Choice(this.counters, 'B');
    this.renderHud();
    this.popDeltas(['绕路 +600m', '行程 +10′']);
    this.activePoint = 'F6';
    this.syncPromptAndGoal();
    this.announce('绕楼后无障碍入口：绕路 600 米，行程加 10 分钟。');
    this.el.fade.classList.remove('w-hidden', 'is-on');
    void this.el.fade.offsetWidth;
    this.el.fade.classList.add('is-on');

    const outMs = 400;
    const inMs = 400;
    window.setTimeout(() => {
      this.f1Resolved = true;
      this.pointPhase.F1 = 'resolved';
      this.scene?.setStepsOpen(true);
      this.scene?.setMarker('F1', 'hidden', '');
      this.scene?.placePlayer(SIDE_EXIT.x, SIDE_EXIT.y, 'right', true);
      // 进入 B 路线：目标 F6
      this.activePoint = 'F6';
      this.prox = EMPTY_PROXIMITY;
      this.scene?.setActiveTarget('F6', POINT_GEO.F6.anchor, POINT_GEO.F6.front);
      this.scene?.setGuide(GUIDE_TO_F6);
      this.scene?.setMarker('F6', 'active', ACTIVE_MARKER_LABEL.F6);
      this.el.fade.classList.remove('is-on');
      window.setTimeout(() => {
        this.el.fade.classList.add('w-hidden');
        if (this.phase !== 'transition') return;
        this.phase = 'playing';
        this.focusStage();
        this.syncPromptAndGoal();
        this.showToast('从楼侧通道出来 · 目标：侧门天桥');
        this.announce('已从楼侧通道出来，接回小区路。行程 19 分钟，绕路 600 米，等待 0 分钟，求助 0 次。');
      }, inMs);
    }, outMs);
  }

  // ---------------------------------------------------------------------------
  // F2–F6：等待跳切卡 / 额外点击操作卡
  // ---------------------------------------------------------------------------
  private startPointWaitCard(id: Exclude<FrictionId, 'F1'>, choice: ChoiceKey): void {
    const opt = FRICTION_DEFS[id].options[choice];
    this.waitCtx = { kind: 'wait', pointId: id, choice };
    this.phase = 'wait';
    this.pressed.clear();
    this.syncPromptAndGoal();
    this.el.hud.classList.add('is-paused');
    this.el.pauseBadge.classList.remove('w-hidden');
    this.setWaitDom({
      kicker: '时间跳切 · 不用真的等',
      title: `等待 ${opt.waitMin} 分钟`,
      sub: `行程 +${opt.waitMin} 分钟${opt.help > 0 ? ' / 求助 +1' : ''} · ${opt.title}`,
      button: '跳过（空格 / 点击）',
      foot: '约 1.5 秒后自动继续 · 期间计数器暂停',
      showBar: true,
    });
    this.el.waitSkip.focus({ preventScroll: true });
    this.announce(
      `等待 ${opt.waitMin} 分钟，行程加 ${opt.waitMin} 分钟${opt.help > 0 ? '，求助加 1 次' : ''}。可以按空格跳过。`,
    );
    this.waitTimer = window.setTimeout(() => this.finishWait(), WAIT_MS);
  }

  private startActionCard(id: Exclude<FrictionId, 'F1'>, choice: ChoiceKey): void {
    const opt = FRICTION_DEFS[id].options[choice];
    this.waitCtx = { kind: 'action', pointId: id, choice };
    this.phase = 'wait';
    this.pressed.clear();
    this.syncPromptAndGoal();
    this.el.hud.classList.add('is-paused');
    this.el.pauseBadge.classList.remove('w-hidden');
    this.setWaitDom({
      kicker: '清障操作 · 额外点击不计权重',
      title: opt.title,
      sub: `额外点击 ${opt.extraClicks} 次 · 行程 +${opt.extraMin} 分钟`,
      button: `挪开单车（空格 / 点击 · 额外点击 +${opt.extraClicks}）`,
      foot: `需要额外点击 ${opt.extraClicks} 次 · 期间计数器暂停`,
      showBar: false,
    });
    this.el.waitSkip.focus({ preventScroll: true });
    this.announce(`自己挪开占道单车，需要额外点击一次，行程加 ${opt.extraMin} 分钟。按空格或点击执行。`);
  }

  private setWaitDom(cfg: {
    kicker: string;
    title: string;
    sub: string;
    button: string;
    foot: string;
    showBar: boolean;
  }): void {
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

    if (ctx.kind === 'f1Wait') {
      // F1-A 沿用现有顺序：等待卡后入账，再播 E 风格 CG
      this.chosen.F1 = { choice: 'A', info: getChosenOptionInfo('F1', 'A') };
      this.counters = applyF1Choice(this.counters, 'A');
      this.pendingDeltas = ['等待 +12′', '求助 +1'];
      this.renderHud();
      this.popDeltas(this.pendingDeltas);
      this.startCgF1();
      return;
    }

    if (ctx.kind === 'action') {
      const opt = FRICTION_DEFS[ctx.pointId as Exclude<FrictionId, 'F1'>].options[ctx.choice];
      this.extraClicks += opt.extraClicks;
    }
    this.applyAndResolve(ctx.pointId as Exclude<FrictionId, 'F1'>, ctx.choice);
  }

  // ---------------------------------------------------------------------------
  // 入账 + 场景视觉 + 推进到下一目标
  // ---------------------------------------------------------------------------
  private applyAndResolve(id: Exclude<FrictionId, 'F1'>, choice: ChoiceKey): void {
    if (this.pointPhase[id] !== 'pending') return;
    const def = FRICTION_DEFS[id];
    const opt = def.options[choice];
    const info = getChosenOptionInfo(id, choice);
    this.chosen[id] = { choice, info };
    this.pointPhase[id] = 'resolved';

    const timeDelta = info.extraMin + info.waitMin;
    this.counters = {
      timeMin: this.counters.timeMin + timeDelta,
      detourM: this.counters.detourM + info.detourM,
      waitMin: this.counters.waitMin + info.waitMin,
      helpCount: this.counters.helpCount + info.help,
    };
    const deltas: string[] = [];
    if (timeDelta > 0) deltas.push(`行程 +${timeDelta}′`);
    if (info.detourM > 0) deltas.push(`绕路 +${info.detourM}m`);
    if (info.waitMin > 0) deltas.push(`等待 +${info.waitMin}′`);
    if (info.help > 0) deltas.push(`求助 +${info.help}`);
    if (info.extraClicks > 0) deltas.push(`额外点击 +${info.extraClicks}`);
    this.pendingDeltas = deltas;
    this.renderHud();
    this.popDeltas(deltas);

    // 场景视觉状态与状态字段（与设计单一致）
    let markerLabel = '';
    let toast = '';
    if (id === 'F2') {
      // curbState 始终为 missing，仅 resolvedBy 变化；不把路缘伪装成修好
      markerLabel = choice === 'A' ? 'F2 · 已绕下一个路口 · 路缘原样' : 'F2 · 路人协助 · 路缘原样';
      toast = choice === 'A' ? '已绕到下一个路口 · 路缘保持原样' : '路人帮忙抬轮下路缘 · 路缘仍未改造';
    } else if (id === 'F3') {
      this.bikesState = 'cleared';
      this.bikesMovedBy = opt.resolvedBy === 'staff' ? 'staff' : 'self';
      markerLabel = choice === 'A' ? 'F3 · 自己挪开 · 坡道清出' : 'F3 · 保安店员挪开 · 坡道清出';
      toast = choice === 'A' ? '自己挪开了占道单车 · 坡道与盲道露出' : '保安 / 店员挪走了单车 · 坡道与盲道露出';
    } else if (id === 'F4') {
      // aElevatorState 始终为 out_of_service
      if (choice === 'B') {
        this.f4SwitchedToB = true;
        this.f3Skipped = true;
        this.pointPhase.F3 = 'skipped';
        markerLabel = 'F4 · 已换 B 口 · 直梯仍停运';
        toast = '已换到 B 口，直接进站厅 · 不补算 F3';
      } else {
        markerLabel = 'F4 · 侧门已开 · 直梯仍停运';
        toast = '工作人员打开侧门通道 · 直梯仍停运';
      }
    } else if (id === 'F5') {
      // platformLiftState 始终为 out_of_service
      markerLabel = choice === 'A' ? 'F5 · 备用平台已启动' : 'F5 · 已从另一端下站台';
      toast = choice === 'A' ? '工作人员启动备用升降平台 · 已下到站台' : '沿站台端部绕行 · 从另一端下到站台';
    } else if (id === 'F6') {
      // bridgeState 始终为 stairs_only
      markerLabel = choice === 'A' ? 'F6 · 已绕斑马线 · 天桥原样' : 'F6 · 路人抬过桥 · 天桥原样';
      toast = choice === 'A' ? '绕地面斑马线前往 B 口 · 天桥保持原样' : '路人帮忙抬过天桥 · 天桥保持原样';
    }

    this.scene?.setMarker(id, 'resolved', markerLabel);
    this.scene?.resolvePointVisual(id, choice, opt.resolvedBy);

    // 推进逻辑（回头/已处理点不重复计费；F4-B 跳过 F3，不补算）
    if (id === 'F2') {
      this.advanceTo('F4', GUIDE_TO_F4, toast);
    } else if (id === 'F6') {
      this.advanceTo('F3', GUIDE_TO_F3, toast);
    } else if (id === 'F3') {
      this.advanceTo('F5', GUIDE_TO_F5_FROM_F3, toast);
    } else if (id === 'F4') {
      if (choice === 'B') {
        this.startF4BSwitch(toast);
      } else {
        this.advanceTo('F5', GUIDE_TO_F5_FROM_F4, toast);
      }
    } else if (id === 'F5') {
      this.startPlatformFinish(choice, toast);
    }
  }

  /** 推进到下一目标点（恢复可移动、更新路径提示与 HUD 目标） */
  private advanceTo(next: Exclude<FrictionId, 'F1'>, guide: readonly Point[], toast: string): void {
    this.activePoint = next;
    this.prox = EMPTY_PROXIMITY;
    this.scene?.setActiveTarget(next, POINT_GEO[next].anchor, POINT_GEO[next].front);
    this.scene?.setGuide(guide);
    this.scene?.setMarker(next, 'active', ACTIVE_MARKER_LABEL[next]);
    this.phase = 'playing';
    this.focusStage();
    this.syncPromptAndGoal();
    const toastWithNext = `${toast} · 下一步：${TRAVEL_GOAL[next]}`;
    this.showToast(toastWithNext);
    const c = this.counters;
    this.announce(
      `${toastWithNext}。当前行程 ${c.timeMin} 分钟，绕路 ${c.detourM} 米，等待 ${c.waitMin} 分钟，求助 ${c.helpCount} 次。`,
    );
  }

  /** F4-B 站前换路：0.8s 淡出转场到 B 口/站厅入口，直接进入 F5；不经过也不补算 F3 */
  private startF4BSwitch(toast: string): void {
    this.phase = 'transition';
    this.pressed.clear();
    this.activePoint = 'F5';
    this.syncPromptAndGoal();
    this.el.fade.classList.remove('w-hidden', 'is-on');
    void this.el.fade.offsetWidth;
    this.el.fade.classList.add('is-on');
    const outMs = 400;
    const inMs = 400;
    window.setTimeout(() => {
      this.scene?.placePlayer(F4B_LANDING.x, F4B_LANDING.y, 'right', true);
      this.prox = EMPTY_PROXIMITY;
      this.scene?.setActiveTarget('F5', F5_ANCHOR, F5_FRONT);
      this.scene?.setGuide(GUIDE_TO_F5_FROM_F4B);
      this.scene?.setMarker('F5', 'active', ACTIVE_MARKER_LABEL.F5);
      this.el.fade.classList.remove('is-on');
      window.setTimeout(() => {
        this.el.fade.classList.add('w-hidden');
        if (this.phase !== 'transition') return;
        this.phase = 'playing';
        this.focusStage();
        this.syncPromptAndGoal();
        this.showToast(toast);
        const c = this.counters;
        this.announce(
          `${toast}。当前行程 ${c.timeMin} 分钟，绕路 ${c.detourM} 米，等待 ${c.waitMin} 分钟，求助 ${c.helpCount} 次。`,
        );
      }, inMs);
    }, outMs);
  }

  /** F5 解决 → 到达站台 → 短暂过场后结算 */
  private startPlatformFinish(choice: ChoiceKey, toast: string): void {
    this.phase = 'finishing';
    this.pressed.clear();
    this.activePoint = null;
    this.prox = EMPTY_PROXIMITY;
    this.scene?.setActiveTarget(null);
    this.scene?.setGuide([]);
    this.syncPromptAndGoal();
    this.showToast(toast);
    this.announce(choice === 'A' ? '工作人员启动备用升降平台，已下到站台。' : '沿站台端部绕行，从另一端下到站台。');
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
  // CG（F1 等待后 / F2–F6 首次开面板前）：4–6s、可跳过、计数器暂停
  // ---------------------------------------------------------------------------
  private setupCgDom(cfg: {
    asset: string;
    ariaLabel: string;
    lines: readonly [string, string];
    dialog?: boolean;
  }): void {
    this.el.cg.classList.toggle('is-dialog', cfg.dialog === true);
    this.el.cg.setAttribute('aria-label', cfg.ariaLabel);
    this.el.cgImg.classList.remove('is-broken');
    this.el.cgFallback.classList.add('w-hidden');
    this.el.cgImg.src = `${ART_BASE}${cfg.asset}`;
    this.el.cgImg.alt = cfg.ariaLabel;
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

  private startPrePanelCg(id: Exclude<FrictionId, 'F1'>): void {
    const def = FRICTION_DEFS[id];
    this.cgPlayed.add(id);
    this.cgCtx = { mode: 'prePanel', pointId: id };
    this.phase = 'cg';
    this.pressed.clear();
    this.syncPromptAndGoal();
    this.setupCgDom({
      asset: def.cgAsset,
      ariaLabel: def.cgAriaLabel,
      lines: def.cgLines,
      dialog: false,
    });
    this.el.cgSkip.focus({ preventScroll: true });
    this.announce(`${def.cgAriaLabel}。可随时按空格、Esc 或点击跳过。`);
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

    if (ctx.mode === 'f1') {
      // F1-A：CG 结束后台阶可通行，进入 A 路线 → F2
      this.f1Resolved = true;
      this.pointPhase.F1 = 'resolved';
      this.scene?.setStepsOpen(true);
      this.scene?.setMarker('F1', 'hidden', '');
      this.scene?.placePlayer(STEP_BOTTOM.x, STEP_BOTTOM.y, 'front', true);
      this.route = 'A';
      this.activePoint = 'F2';
      this.prox = EMPTY_PROXIMITY;
      this.scene?.setActiveTarget('F2', POINT_GEO.F2.anchor, POINT_GEO.F2.front);
      this.scene?.setGuide(GUIDE_TO_F2);
      this.scene?.setMarker('F2', 'active', ACTIVE_MARKER_LABEL.F2);
      this.phase = 'playing';
      this.focusStage();
      this.renderHud();
      this.syncPromptAndGoal();
      if (this.pendingDeltas.length > 0) {
        this.popDeltas(this.pendingDeltas);
        this.pendingDeltas = [];
      }
      this.showToast('已从台阶下方继续 · 目标：小区正门路缘');
      this.announce('等待结束，已从台阶下方继续。行程 21 分钟，绕路 0 米，等待 12 分钟，求助 1 次。');
      return;
    }

    // F2–F6：CG 关闭/跳过后再显示选项面板
    this.openPointPanel(ctx.pointId as Exclude<FrictionId, 'F1'>);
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
    for (const id of POINT_ORDER) {
      const rec = this.chosen[id];
      if (rec) list.push(rec.info);
    }
    const sorted = sortByWeight(list);
    return {
      list,
      sorted,
      top: sorted.slice(0, 2),
      extraMin: list.reduce((sum, c) => sum + c.extraMin, 0),
    };
  }

  /** 到达目的地：先给出明确的“抵达地铁站台”收束，再由玩家主动查看结算 */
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

    const ids = this.missionRouteIds() ?? ROUTE_POINTS_A;
    const labels = ids.map((id) => (id === 'F4' && this.f4SwitchedToB ? 'F4 换 B 口' : ROUTE_STEP_LABEL[id]));
    const c = this.counters;
    this.el.arriveRoute.textContent = `本次路线：${labels.join(' → ')} → 站台`;
    this.el.arriveStats.textContent = `行程 ${c.timeMin} 分钟 · 绕路 ${c.detourM} 米 · 等待 ${c.waitMin} 分钟 · 求助 ${c.helpCount} 次`;
    this.el.arrive.classList.remove('w-hidden');
    this.el.arriveNext.focus({ preventScroll: true });
    this.announce(
      `已到达目的地：地铁站台。本次路线：${labels.join('、')}。按 Enter 或空格查看本趟结算。`,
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
    const extraTotal = c.timeMin - BASE_MINUTES;

    this.el.settleTitle.textContent = `这一趟，你用了 ${c.timeMin} 分钟`;
    this.el.settleLead.innerHTML = `如果一路无障碍，这段路只要 ${BASE_MINUTES} 分钟；这一趟，你多花了 <strong>${extraTotal} 分钟</strong>。`;

    const stats: Array<{ label: string; value: string }> = [
      { label: '行程时间', value: `${c.timeMin} 分钟` },
      { label: '绕路里程', value: `${c.detourM} 米` },
      { label: '等待时间', value: `${c.waitMin} 分钟` },
      { label: '求助次数', value: `${c.helpCount} 次` },
    ];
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

    const storyRows = storyList
      .map((x) => {
        const story = SETTLEMENT_STORY[`${x.pointId}-${x.choice}`];
        return `
          <li class="wstory-item">
            <span class="wstory-code">${escapeHtml(x.pointId)}</span>
            <div class="wstory-body">
              <strong class="wstory-name">${escapeHtml(POINT_NAMES[x.pointId])}</strong>
              <span class="wstory-text">${escapeHtml(story)}</span>
            </div>
          </li>`;
      })
      .join('');
    this.el.settleFrictions.innerHTML = `
      <div class="wsettle-subhead">这一路，卡在哪</div>
      <ol class="wstory-list">${storyRows}</ol>
      <p class="wsettle-quote">不是轮椅走得慢，是这一路上的台阶、坡口、坡道和停运设备，把同一段路拉长了 ${extraTotal} 分钟。<br/>对轮椅使用者来说，这不是偶然，而是每天出门都要面对的一段路。</p>
    `;
    this.el.settleNote.textContent = '站台之后的路，这里还没做到。';
    this.settleShownAt = performance.now();
    this.el.settle.classList.remove('w-hidden');
    this.el.settleEndBtn.focus({ preventScroll: true });
    this.announce(
      `任务完成，已到达地铁站台。这一趟用了 ${c.timeMin} 分钟，比无障碍直达多花 ${extraTotal} 分钟，绕路 ${c.detourM} 米，等待 ${c.waitMin} 分钟，求助 ${c.helpCount} 次，共经过 ${storyList.length} 个摩擦点。`,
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

  private pointMarkerViewState(id: FrictionId): MarkerState {
    const ph = this.pointPhase[id];
    if (ph === 'resolved') return 'resolved';
    if (ph === 'pending' && this.activePoint === id) return 'active';
    return 'hidden';
  }

  /** 选项的简要代价文案（基于与结算同源的数据，避免指引与面板口径不一致） */
  private optionBrief(pointId: FrictionId, choice: ChoiceKey): string {
    const info = getChosenOptionInfo(pointId, choice);
    const parts: string[] = [];
    if (info.detourM > 0) parts.push(`绕路 ${info.detourM} 米`);
    if (info.extraMin > 0) parts.push(`多花 ${info.extraMin} 分钟`);
    if (info.waitMin > 0) parts.push(`等待 ${info.waitMin} 分钟`);
    if (info.help > 0) parts.push(`求助 +${info.help}`);
    if (info.extraClicks > 0) parts.push(`额外点击 ${info.extraClicks} 次`);
    return `${info.title}（${parts.join('、')}）`;
  }

  /** 当前已确定的路线点位；F1 尚未选择前返回 null */
  private missionRouteIds(): readonly FrictionId[] | null {
    if (this.route === 'B') return ROUTE_POINTS_B;
    if (this.f1Resolved || this.f1Choice !== null) return ROUTE_POINTS_A;
    return null;
  }

  /** 当前阶段“我们要去哪、要做什么”的详细指引 */
  private missionDetail(): string {
    const pointId = this.activePoint;
    if (this.phase === 'loading') return '正在加载场景…';
    if (this.phase === 'briefing') {
      return '先看清楚这趟任务：你坐轮椅从单元门口出发，要去地铁站站台。点击「开始出发」或按 Enter / 空格，开始这一段路。';
    }
    if (this.phase === 'arrival') {
      return '已到达最终目的地：地铁站台。这一段走完了；点击「查看本趟结算」或按 Enter / 空格，看看这一趟多花了多少时间、卡在了哪里。';
    }
    if (this.phase === 'settlement') {
      return '任务完成：你已到达地铁站台。这一页记录了这一趟多花的时间，以及一路上让你停下来、绕路或求助的地方。';
    }
    if (this.phase === 'finishing') {
      return '升降平台已处理好，正在下到站台……马上到达最终目的地「地铁站台」。';
    }
    if (this.phase === 'wait' && this.waitCtx) {
      const ctx = this.waitCtx;
      if (ctx.kind === 'f1Wait') {
        return '正在等物业送临时坡道：等待 12 分钟、求助 +1。等待卡结束后会播放单元门 CG，再从台阶下方继续前往小区正门。可点击或按空格 / Esc 跳过；期间计数器暂停。';
      }
      const info = getChosenOptionInfo(ctx.pointId, ctx.choice);
      if (ctx.kind === 'action') {
        return '正在挪开占道单车：按空格或点击完成额外点击，随后坡道清出，继续前往站厅升降平台。期间计数器暂停。';
      }
      return `正在等待「${info.title}」：等待 ${info.waitMin} 分钟${info.help > 0 ? '、求助 +1' : ''}。等待卡结束后会把代价计入计数器并继续下一步；可点击或按空格 / Esc 跳过，期间计数器暂停。`;
    }
    if (this.phase === 'cg' && this.cgCtx) {
      if (this.cgCtx.mode === 'f1') {
        return '正在播放单元门 CG：看完或跳过后，会从台阶下方继续，前往小区正门路缘 F2。可点击或按空格 / Esc 跳过；期间计数器暂停。';
      }
      const id = this.cgCtx.pointId;
      return `正在观看「${POINT_NAMES[id]}」的现场 CG：看完或跳过后再打开处理面板。可点击或按空格 / Esc 跳过；期间计数器暂停。`;
    }
    if (this.phase === 'transition') {
      if (this.activePoint === 'F6') {
        return '正在绕楼前往侧门通道：行程已 +10 分钟、绕路 +600 米。接回小区路后，从侧门天桥 F6 继续，之后去 B 口坡道 F3 与站厅升降平台 F5。';
      }
      if (this.activePoint === 'F5' && this.chosen.F4?.choice === 'B') {
        return '正在站前换到 B 口：绕路 +350 米、行程 +7 分钟，直接进入站厅，不经过也不补算 F3。接下来前往站厅升降平台 F5。';
      }
      return '正在转场…';
    }
    if (this.phase === 'panel' && this.panelPoint) {
      const id = this.panelPoint;
      return `请选择处理「${POINT_NAMES[id]}」的方式：A ${this.optionBrief(id, 'A')}；B ${this.optionBrief(id, 'B')}。${MISSION_PANEL_OUTCOME[id]}`;
    }
    if (this.phase === 'playing' && pointId) {
      const near = this.prox.pointId === pointId && this.prox.near80;
      if (near) {
        return `${MISSION_NEAR[pointId]}选项：A ${this.optionBrief(pointId, 'A')}；B ${this.optionBrief(pointId, 'B')}。`;
      }
      if (pointId === 'F5' && this.f4SwitchedToB) {
        return '已换到 B 口直接进入站厅，不经过也不补算 F3。沿橙黄虚线和箭头走到站厅另一侧的升降平台前：A 等工作人员启动备用平台，B 走到站台另一端；处理后下到站台。';
      }
      return MISSION_TRAVEL[pointId];
    }
    return MISSION_TRAVEL.F1;
  }

  /** 渲染“任务指引”详情与路线步骤条 */
  private renderMission(): void {
    const detail = this.missionDetail();
    if (this.el.missionDetail.textContent !== detail) this.el.missionDetail.textContent = detail;

    const ids = this.missionRouteIds();
    this.el.briefBtn.disabled = this.phase !== 'playing';

    const parts: string[] = [];
    if (!ids) {
      parts.push(`<span class="wstep is-current">● ${escapeHtml(ROUTE_STEP_LABEL.F1)}</span>`);
      parts.push('<span class="wroute-arrow" aria-hidden="true">→</span>');
      parts.push(
        '<span class="wroute-hint">处理 F1 后确定路线：A 正门（F2 正门路缘 → F4 A口直梯 → F5 升降平台）或 B 绕楼（F6 侧门天桥 → F3 B口坡道 → F5 升降平台），终点站台</span>',
      );
      this.el.route.setAttribute('aria-label', '本段路线：先处理 F1 单元门台阶，之后按选择走 A 正门或 B 绕楼路线到站台');
    } else {
      const labels: string[] = [];
      ids.forEach((id, idx) => {
        let state: MissionStepState = 'todo';
        if (this.pointPhase[id] === 'resolved' || this.pointPhase[id] === 'skipped') state = 'done';
        else if (this.activePoint === id) state = 'current';
        else if (id === 'F1' && this.f1Choice !== null) state = 'done';
        const label = id === 'F4' && this.f4SwitchedToB ? 'F4 换 B 口' : ROUTE_STEP_LABEL[id];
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
      parts.push(`<span class="wstep is-${goalState}">${goalMark}站台</span>`);
      labels.push(`站台${goalState === 'done' ? '（已完成）' : goalState === 'current' ? '（当前）' : ''}`);
      this.el.route.setAttribute('aria-label', `本段路线：${labels.join(' → ')}`);
    }
    const html = parts.join('');
    if (this.el.route.innerHTML !== html) this.el.route.innerHTML = html;
  }

  /** 同步当前目标文字与场景内交互提示（F1–F6 通用） */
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
        const verb = mode === 'F1' ? '查看台阶' : FRICTION_DEFS[mode].promptVerb;
        this.el.prompt.innerHTML = `<kbd>E</kbd> / <kbd>空格</kbd>：${escapeHtml(verb)}`;
      } else {
        this.el.prompt.innerHTML = '';
      }
    }
    this.el.prompt.classList.toggle('w-hidden', mode === null);

    let goal: string;
    if (this.phase === 'briefing') goal = '准备出发 · 去地铁站台';
    else if (this.phase === 'settlement') goal = '任务完成 · 已到达地铁站台';
    else if (this.phase === 'arrival') goal = '已到达地铁站台';
    else if (this.phase === 'finishing' || !active) goal = '进入站台';
    else if (this.phase === 'panel' || this.phase === 'wait' || this.phase === 'cg') goal = VIEW_GOAL[active];
    else if (this.phase === 'transition') goal = TRAVEL_GOAL[active];
    else goal = near ? VIEW_GOAL[active] : TRAVEL_GOAL[active];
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
    const sp = this.scene.worldToScreen(POINT_GEO[id].anchor.x, POINT_GEO[id].anchor.y);
    const x = Math.min(VIEW_W - 130, Math.max(130, sp.x));
    const y = Math.min(VIEW_H - 64, Math.max(64, sp.y + PROMPT_OFFSET_Y[id]));
    this.el.prompt.style.left = `${x}px`;
    this.el.prompt.style.top = `${y}px`;
  };
}

function costAnnounce(opt: FrictionOption): string {
  const parts: string[] = [];
  const timeDelta = opt.extraMin + opt.waitMin;
  parts.push(`行程加 ${timeDelta} 分钟`);
  if (opt.detourM > 0) parts.push(`绕路 ${opt.detourM} 米`);
  if (opt.waitMin > 0) parts.push(`等待 ${opt.waitMin} 分钟`);
  if (opt.help > 0) parts.push(`求助 ${opt.help} 次`);
  if (opt.extraClicks > 0) parts.push(`额外点击 ${opt.extraClicks} 次`);
  return parts.join('，');
}
