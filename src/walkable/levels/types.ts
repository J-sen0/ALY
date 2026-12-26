// 关卡配置类型：所有关卡内容（世界几何、摩擦点、路线、文案、资源）都通过这份结构注入，
// WalkApp / WalkScene / frictions / state 只消费配置，不再内置某一关的内容。

export interface Point {
  x: number;
  y: number;
}

export type ChoiceKey = 'A' | 'B';
export type FrictionId = 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F6';
export type Facing = 'front' | 'back' | 'left' | 'right';
export type RouteKey = 'A' | 'B';

// ---------------------------------------------------------------------------
// 摩擦点与选项
// ---------------------------------------------------------------------------

export interface OptionCost {
  /** 步行 / 绕行额外分钟（不含等待） */
  extraMin: number;
  waitMin: number;
  detourM: number;
  help: number;
  extraClicks: number;
}

export interface CostTag {
  text: string;
  warn: boolean;
}

/** 等待跳切卡 / 额外点击操作卡的文案（未覆盖字段由引擎按选项代价生成） */
export interface CardCopy {
  kicker: string;
  title: string;
  sub: string;
  button: string;
  foot: string;
  showBar: boolean;
  announce: string;
  missionDetail: string;
}

export interface FrictionOptionConfig extends OptionCost {
  key: ChoiceKey;
  title: string;
  hint: string;
  resolvedBy: string;
  /** 等待分钟的现实区间 [min, max]；计数器/权重只用 waitMin 基线，UI 展示「区间 + 按基线计」 */
  waitRange?: readonly [number, number];
  /** 该选项在当前关卡阶段暂未开放时的说明（非空时面板标为暂未开放并朗读原因） */
  unavailable?: string;
  /** 选择前代价标签的完全覆盖（如 F1 沿用原切片的短标签） */
  costLabels?: readonly CostTag[];
  /** 入账浮字的完全覆盖（默认由代价生成） */
  deltas?: readonly string[];
  waitCard?: Partial<CardCopy>;
  actionCard?: Partial<CardCopy>;
  /** 选项落定后写入的调试/状态字段（如 F3 清障状态） */
  stateUpdates?: Record<string, unknown>;
}

export interface CgConfig {
  asset: string;
  placeholder: boolean;
  ariaLabel: string;
  lines: readonly [string, string];
  /** 底部对话框独白模式（F1-A 单元门 CG） */
  dialog: boolean;
  /** prePanel：首次打开面板前播；afterWait：等待卡后播 */
  timing: 'prePanel' | 'afterWait';
  /** afterWait 时触发 CG 的选项 */
  triggerChoice?: ChoiceKey;
  /** CG 跳过键的播报（默认由 ariaLabel 生成） */
  skipAnnounce?: string;
  /** CG 播放期间的任务指引文案（afterWait 使用） */
  missionDetail?: string;
}

export type ResolveEffect =
  | {
      kind: 'dashedPolyline';
      points: readonly Point[];
      color: number;
      alpha: number;
      width: number;
      dash: number;
      gap: number;
    }
  | {
      kind: 'rotatedRects';
      rects: readonly {
        cx: number;
        cy: number;
        w: number;
        h: number;
        angle: number;
        color: number;
        alpha: number;
      }[];
    }
  | { kind: 'npc'; label: string; x: number; y: number; color: number }
  | { kind: 'setRampOpen' }
  | { kind: 'openGate'; gate: string }
  | { kind: 'setPropVisible'; propId: string; visible: boolean }
  | { kind: 'resolveProp'; propId: string };

export interface TransitionConfig {
  /** advance：立即切到下一目标；fade：0.8s 淡出转场；finish：结束到到达页；afterCg：CG 结束后继续 */
  kind: 'advance' | 'fade' | 'finish' | 'afterCg';
  target?: FrictionId;
  guideId?: string;
  route?: RouteKey;
  landing?: Point;
  facing?: Facing;
  openSteps?: boolean;
  hideOwnMarker?: boolean;
  /** fade 开始时是否先把本点标记为已解决（默认 true） */
  markOwnResolved?: boolean;
  skipPoints?: readonly FrictionId[];
  setsRouteSwitch?: boolean;
  /** 路线步骤条上的替代标签（如「F4 换 B 口」） */
  routeStepOverride?: string;
  toast?: string;
  /** advance 模式是否追加「 · 下一步：…」（默认 true） */
  appendNextStep?: boolean;
  missionDetail?: string;
  preAnnounce?: string;
  endAnnounce?: string;
  /** finish 模式的播报 */
  announce?: string;
}

export interface FrictionPointConfig {
  id: FrictionId;
  name: string;
  sub: string;
  lead: string;
  promptVerb: string;
  goalLabel: string;
  viewGoal: string;
  travelGoal: string;
  activeMarkerLabel: string;
  routeStepLabel: string;
  promptOffsetY: number;
  anchor: Point;
  front: Point;
  markerLabelOffset: Point;
  panelOptsAriaLabel?: string;
  sourceIds: readonly string[];
  options: Record<ChoiceKey, FrictionOptionConfig>;
  cg?: CgConfig;
  mission: {
    travel: string;
    near: string;
    panelOutcome: string;
    afterSwitchTravel?: string;
    panelAnnounce?: string;
    closeAnnounce?: string;
  };
  settlementStory: Record<ChoiceKey, string>;
  resolvedText: Record<ChoiceKey, { markerLabel: string; toast: string }>;
  resolveEffects: Record<ChoiceKey, readonly ResolveEffect[]>;
  transitions: Record<ChoiceKey, TransitionConfig>;
}

// ---------------------------------------------------------------------------
// 世界几何
// ---------------------------------------------------------------------------

export interface TriggerRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GatedWalkPolyConfig {
  /** 与 resolveEffects 的 openGate.gate 对应；未打开时不可走 */
  gate: string;
  points: readonly Point[];
}

export interface CameraPadding {
  left?: number;
  right?: number;
  top?: number;
  bottom?: number;
}

export interface WorldConfig {
  width: number;
  height: number;
  spawn: Point;
  /** 可选：镜头可越出世界的边距（用于给左侧 HUD 留出安全区，避免角色出生/走近左侧时被遮挡） */
  cameraPadding?: CameraPadding;
  platformPoly: readonly Point[];
  stepsPoly: readonly Point[];
  roadPoly: readonly Point[];
  sidewalkPoly: readonly Point[];
  /** 可选：额外恒可走多边形（与上面四个基础多边形取并集） */
  extraWalkPolys?: readonly (readonly Point[])[];
  /** 可选：由 resolveEffects openGate 打开的门控可行走多边形 */
  gatedWalkPolys?: readonly GatedWalkPolyConfig[];
  blockers: readonly (readonly Point[])[];
  rampBlocker: readonly Point[];
  /** 终点触发框：当前两关均未由引擎消费（保留给二期「走到终点触发」）；本期第二关 F5 用 finish 过场进入到达页 */
  triggerRect: TriggerRect;
  /** 引导路径按 key 引用（transitions.guideId） */
  guidePaths: Record<string, readonly Point[]>;
  /** 可选：开场即显示的引导路径 key（如第二关出生点 → F1） */
  initialGuideId?: string;
}

// ---------------------------------------------------------------------------
// 路线与文案
// ---------------------------------------------------------------------------

export interface RouteConfig {
  key: RouteKey;
  pointIds: readonly FrictionId[];
}

export interface RoutesConfig {
  primary: RouteConfig;
  alternate: RouteConfig;
  destinationLabel: string;
  pendingHintHtml: string;
  pendingAriaLabel: string;
}

export interface BriefingConfig {
  kicker: string;
  title: string;
  leadHtml: string;
  tasksTitle: string;
  tasks: readonly string[];
  routeTitle: string;
  routeBullets: readonly string[];
  noteHtml: string;
  missionDetail: string;
  startButton: string;
  continueButton: string;
  announce: string;
  startAnnounce: string;
  continueAnnounce: string;
}

export interface ArrivalConfig {
  kicker: string;
  title: string;
  text: string;
  hint: string;
  nextButton: string;
  routeLinePrefix: string;
  statsTemplate: string;
  announceTemplate: string;
}

export interface SettlementStatConfig {
  label: string;
  valueTemplate: string;
}

export interface SettlementConfig {
  kicker: string;
  titleTemplate: string;
  leadTemplate: string;
  stats: readonly SettlementStatConfig[];
  storySubhead: string;
  quoteTemplate: string;
  note: string;
  footer: string;
  endButton: string;
  announceTemplate: string;
}

export interface LevelCopy {
  finalDestination: string;
  loadingDetail: string;
  briefingDetail: string;
  arrivalDetail: string;
  settlementDetail: string;
  finishingDetail: string;
  goalBriefing: string;
  goalArrival: string;
  goalSettlement: string;
  goalFinishing: string;
  transitionDefaultDetail: string;
  advanceAnnounceTemplate: string;
}

// ---------------------------------------------------------------------------
// 场景视觉与资源
// ---------------------------------------------------------------------------

export interface Paint {
  color: number;
  alpha: number;
}

export interface StrokePaint {
  color: number;
  width: number;
  alpha?: number;
}

export type SceneShape =
  | { kind: 'polygon'; points: readonly Point[]; fill?: Paint; stroke?: StrokePaint }
  | { kind: 'ellipse'; x: number; y: number; width: number; height: number; fill?: Paint; stroke?: StrokePaint }
  | { kind: 'circle'; cx: number; cy: number; r: number; fill?: Paint; stroke?: StrokePaint }
  | { kind: 'rect'; x: number; y: number; width: number; height: number; fill?: Paint; stroke?: StrokePaint }
  | {
      kind: 'roundedRect';
      x: number;
      y: number;
      width: number;
      height: number;
      radius: number;
      fill?: Paint;
      stroke?: StrokePaint;
    }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; color: number; width: number; alpha?: number }
  | {
      kind: 'arc';
      cx: number;
      cy: number;
      r: number;
      start: number;
      end: number;
      color: number;
      width: number;
      alpha?: number;
    };

export interface SceneLabelConfig {
  text: string;
  x: number;
  y: number;
  fontSize: string;
  fontStyle?: string;
  color: string;
  backgroundColor?: string;
  paddingX?: number;
  paddingY?: number;
}

export interface LazyImageConfig {
  /** Phaser 纹理 key，同时用于降级提示映射 */
  key: string;
  file: string;
  srcW: number;
  srcH: number;
  anchorX: number;
  anchorY: number;
  scale: number;
  /** 玩家进入该半径内才按需加载 */
  radius: number;
  /** 未处理态矢量叠加（道具局部坐标） */
  overlayShapes: readonly SceneShape[];
  /** 成图尚未入库：不请求图片，直接显示 fallback 矢量占位；出图后删除/置 false 即可接入真实资源 */
  placeholder?: boolean;
}

export interface ScenePropConfig {
  id: string;
  x: number;
  y: number;
  depth: number;
  visible?: boolean;
  shapes?: readonly SceneShape[];
  /** 多图层矢量（每层单独 alpha，如两辆停放单车） */
  layers?: readonly { shapes: readonly SceneShape[]; alpha?: number }[];
  label?: SceneLabelConfig;
  pulse?: {
    alphaFrom: number;
    alphaTo: number;
    scaleFrom: number;
    scaleTo: number;
    duration: number;
    yoyo: boolean;
    repeat: number;
    ease: string;
  };
  lazyImage?: LazyImageConfig;
}

export interface OccluderConfig {
  key: string;
  baseY: number;
  poly: readonly Point[];
}

export interface FallbackBgConfig {
  background: string;
  polygons: readonly { points: readonly Point[]; fill: string; stroke?: string; width?: number }[];
  texts: readonly { text: string; x: number; y: number; size: number; weight: string; color: string }[];
}

/** CG 上下安全区裁切比例（0–1）：裁掉顶部/底部后以深色带承载跳过条与独白，不拉伸画面 */
export interface CgSafeArea {
  top: number;
  bottom: number;
}

export interface SceneConfig {
  backgroundAsset: string;
  /** 可选：画布底色（默认 #FAF5E3）；用于镜头安全区留边时与背景图边缘纸色对齐，避免出现突兀空白 */
  backgroundColor?: string;
  /** 美术成图尚未入库时的简化矢量占位：跳过背景图加载，直接用 fallbackBackground 绘制且不报降级 */
  backgroundPlaceholder?: boolean;
  fallbackBackground: FallbackBgConfig;
  occluders: readonly OccluderConfig[];
  props: readonly ScenePropConfig[];
  /** 可选：角色精灵缩放（默认 0.154 ≈ 152px 高）；脚底 24×16 碰撞盒不随视觉缩放变化 */
  characterScale?: number;
  /** 可选：CG 上下安全区裁切（按比例裁掉并以深色带承载 UI，不拉伸） */
  cgSafeArea?: CgSafeArea;
}

/** 兼容旧调试字段命名（仅开发环境 __walkDebug 使用） */
export interface DebugCompatConfig {
  initialChoiceKey: string;
  initialResolvedKey: string;
  initialAutoOpenedKey: string;
  routeSwitchedKey: string;
  skippedKey: string;
}

export interface DegradationLabels {
  background: string;
  character: string;
  props: Record<string, string>;
}

export interface LevelConfig {
  id: string;
  /** 浏览器标签标题与 meta description（按关卡切换） */
  documentTitle: string;
  metaDescription: string;
  baseMinutes: number;
  world: WorldConfig;
  initialPoint: FrictionId;
  pointOrder: readonly FrictionId[];
  routes: RoutesConfig;
  /** 本关已接入的摩擦点；由 pointOrder 声明实际顺序（首期可只包含部分点位） */
  points: Record<string, FrictionPointConfig>;
  briefing: BriefingConfig;
  arrival: ArrivalConfig;
  settlement: SettlementConfig;
  copy: LevelCopy;
  scene: SceneConfig;
  initialVisualState: Record<string, unknown>;
  degradationLabels: DegradationLabels;
  debugCompat: DebugCompatConfig;
}
