// 《一平方米》第一关「家 → 地铁站」关卡数据
// 数值口径：v1.2（基础行程 9 分钟；每个摩擦点两个选项；代价在选择前可见）

export type FrictionId = 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F6';

export type ChoiceKind = 'help' | 'detour' | 'self' | 'switch';

export interface Choice {
  /** 引擎内稳定标识 */
  key: string;
  /** 选项主文案 */
  label: string;
  /** 选项补充说明 */
  hint: string;
  kind: ChoiceKind;
  /** 计入「行程时间」的附加分钟数 */
  timeMin: number;
  /** 计入「等待时间」的分钟数（>0 时弹出等待跳切卡） */
  waitMin: number;
  /** 计入「绕路里程」的米数 */
  detourM: number;
  /** 计入「求助次数」的次数（0 或 1） */
  help: number;
  /** 是否为站前换路（F4-B）：直接进站厅/站台，跳过 F5、F6 */
  switchToB: boolean;
  /** 额外提示（如换路说明） */
  note?: string;
}

export interface AdviceTemplate {
  /** 现状 */
  status: string;
  /** 建议：按所选方案模板化 */
  suggestionByChoice: Record<string, string>;
  /** 责任方 */
  owner: string;
  /** 出处编号（对应 SOURCES） */
  sourceId: string;
}

export interface MapPlacement {
  x: number;
  y: number;
  /** 地图标签相对标记点的偏移 */
  labelDx: number;
  labelDy: number;
}

export interface FrictionPoint {
  id: FrictionId;
  shortName: string;
  title: string;
  location: string;
  narrative: string;
  choices: [Choice, Choice];
  map: MapPlacement;
  advice: AdviceTemplate;
}

export const BASE_MINUTES = 9;

export const POINT_ORDER: readonly FrictionId[] = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6'];

export const SKIPPED_BY_SWITCH_B: readonly FrictionId[] = ['F5', 'F6'];

const points: Record<FrictionId, FrictionPoint> = {
  F1: {
    id: 'F1',
    shortName: '单元门口',
    title: '无障碍坡道被违停车辆挡住',
    location: '小区单元门口',
    narrative: '刚出单元门，一辆私家车横在无障碍坡道上，轮椅过不去。',
    choices: [
      {
        key: 'property',
        label: '等物业来挪车',
        hint: '联系物业，请车主把车挪走',
        kind: 'help',
        timeMin: 12,
        waitMin: 12,
        detourM: 0,
        help: 1,
        switchToB: false,
      },
      {
        key: 'around',
        label: '绕楼走侧门',
        hint: '从楼后绕到侧门再出去',
        kind: 'detour',
        timeMin: 10,
        waitMin: 0,
        detourM: 600,
        help: 0,
        switchToB: false,
      },
    ],
    map: { x: 166, y: 308, labelDx: 0, labelDy: 30 },
    advice: {
      status:
        '小区单元门外的无障碍坡道被违停车辆占用，轮椅使用者刚出门就被挡住，只能等物业挪车或绕楼走侧门。',
      suggestionByChoice: {
        property:
          '物业应建立无障碍坡道禁停巡查与限时挪车响应（建议不超过 10 分钟），在坡道前加装硬质隔离桩与醒目标识。',
        around:
          '清理并改造楼侧门通道，增设连续坡道与照明，避免居民因正门受阻被迫绕行约 600 米。',
      },
      owner: '小区物业 / 业委会',
      sourceId: 'S1',
    },
  },
  F2: {
    id: 'F2',
    shortName: '施工围挡',
    title: '人行道被施工围挡截断',
    location: '人行道施工段',
    narrative: '人行道被整排施工围挡封死，路缘石高出一截，轮椅下不去。',
    choices: [
      {
        key: 'nextCrossing',
        label: '绕到下个路口',
        hint: '沿围挡走到下个路口再绕回来',
        kind: 'detour',
        timeMin: 6,
        waitMin: 0,
        detourM: 350,
        help: 0,
        switchToB: false,
      },
      {
        key: 'passerby',
        label: '请路人抬轮过坎',
        hint: '向路人求助，帮忙把轮椅抬过路缘',
        kind: 'help',
        timeMin: 3,
        waitMin: 3,
        detourM: 0,
        help: 1,
        switchToB: false,
      },
    ],
    map: { x: 288, y: 308, labelDx: 0, labelDy: 30 },
    advice: {
      status:
        '人行道被整排施工围挡截断，路缘石高差让轮椅无法直接通过，只能绕行下个路口或请路人抬行。',
      suggestionByChoice: {
        nextCrossing:
          '市政施工应保留连续临时无障碍通道；确需封闭时，应在围挡前设置清晰绕行指引并尽量缩短绕行距离。',
        passerby:
          '围挡断口处应设置临时坡道与呼叫协助点，不能把通行责任转嫁给随机路人。',
      },
      owner: '市政道路养护 / 施工单位',
      sourceId: 'S2',
    },
  },
  F3: {
    id: 'F3',
    shortName: '通道单车',
    title: '通道被共享单车堵住',
    location: '地铁方向通道',
    narrative: '通往地铁方向的通道停满共享单车，只剩一条窄缝，轮椅过不去。',
    choices: [
      {
        key: 'self',
        label: '自己挪车',
        hint: '下车亲手把挡路的单车一辆辆挪开',
        kind: 'self',
        timeMin: 4,
        waitMin: 0,
        detourM: 0,
        help: 0,
        switchToB: false,
      },
      {
        key: 'guard',
        label: '请保安帮忙',
        hint: '等巡逻保安过来清理通道',
        kind: 'help',
        timeMin: 3,
        waitMin: 3,
        detourM: 0,
        help: 1,
        switchToB: false,
      },
    ],
    map: { x: 416, y: 308, labelDx: 0, labelDy: 30 },
    advice: {
      status:
        '通往地铁方向的通道被共享单车大量占用，只剩一条窄缝，轮椅难以通过，只能自己挪车或等保安。',
      suggestionByChoice: {
        self: '在通道两侧划定共享单车禁停区、加密清运频次，并设置物理隔离防止车辆挤占通道。',
        guard: '物业与安保应建立通道清障巡查与快速响应机制，接到求助后尽快到场清理。',
      },
      owner: '小区物业 / 共享单车运营方',
      sourceId: 'S3',
    },
  },
  F4: {
    id: 'F4',
    shortName: '站前 A 口',
    title: '地铁 A 口无障碍通道未开',
    location: '站前广场 · 换路点',
    narrative: '站前广场的 A 口无障碍铁门锁着，值班人员不在入口。这里可以改走 B 口。',
    choices: [
      {
        key: 'staff',
        label: '等工作人员开门',
        hint: '留在 A 口等值班人员到场',
        kind: 'help',
        timeMin: 15,
        waitMin: 15,
        detourM: 0,
        help: 1,
        switchToB: false,
      },
      {
        key: 'switchB',
        label: '换 B 口进站',
        hint: '沿原路回头过 F3，换到 B 口直接进站',
        kind: 'switch',
        timeMin: 7,
        waitMin: 0,
        detourM: 350,
        help: 0,
        switchToB: true,
        note: 'F4-B 站前换路：直接进站厅/站台，跳过 F5、F6；途经已处理的 F3 不重复计费。',
      },
    ],
    map: { x: 560, y: 308, labelDx: 0, labelDy: 30 },
    advice: {
      status:
        '地铁 A 口无障碍通道未按需开放，值班人员不在入口，轮椅使用者只能等待开门或临时改走 B 口。',
      suggestionByChoice: {
        staff:
          '地铁运营方应公示 A 口无障碍通道开放时段与值班电话，设置一键呼叫装置并明确到岗时限。',
        switchB:
          'B 口虽能直达站厅/站台，但站前换路需多走约 350 米；建议在 A 口到 B 口之间补齐连续无障碍指引与接驳。',
      },
      owner: '地铁运营方',
      sourceId: 'S4',
    },
  },
  F5: {
    id: 'F5',
    shortName: '直梯停用',
    title: '站前直梯停用，无人值守',
    location: 'A 口通道直梯',
    narrative: 'A 口通向天桥的直梯停用，钥匙由值班人员保管；另一端的坡道可以绕过去。',
    choices: [
      {
        key: 'staff',
        label: '等工作人员送钥匙',
        hint: '在直梯口等工作人员到场开机',
        kind: 'help',
        timeMin: 20,
        waitMin: 20,
        detourM: 0,
        help: 1,
        switchToB: false,
      },
      {
        key: 'otherEnd',
        label: '走到另一端坡道',
        hint: '沿通道走到另一端的无障碍坡道',
        kind: 'detour',
        timeMin: 10,
        waitMin: 0,
        detourM: 400,
        help: 0,
        switchToB: false,
      },
    ],
    map: { x: 650, y: 246, labelDx: 0, labelDy: -36 },
    advice: {
      status:
        'A 口通往天桥的直梯停用且无人值守，轮椅使用者只能等工作人员送钥匙，或走到另一端找坡道。',
      suggestionByChoice: {
        staff:
          '建立无障碍直梯定期维保与故障公示制度，值班人员响应时限建议不超过 5 分钟，故障时提供替代路线图。',
        otherEnd: '在通道中段补充无障碍替代路线指引与休息点，并缩短两端坡道之间的绕行距离。',
      },
      owner: '地铁运营方 / 站前设施管理方',
      sourceId: 'S5',
    },
  },
  F6: {
    id: 'F6',
    shortName: '过街天桥',
    title: '进站天桥只有台阶，没有坡道',
    location: '进站前天桥',
    narrative: '通往站厅的天桥只有台阶，轮椅上不去，只能绕斑马线或请路人帮忙抬过去。',
    choices: [
      {
        key: 'zebra',
        label: '绕斑马线过街',
        hint: '折回路口走斑马线再绕回站厅',
        kind: 'detour',
        timeMin: 8,
        waitMin: 0,
        detourM: 500,
        help: 0,
        switchToB: false,
      },
      {
        key: 'liftBridge',
        label: '请路人抬过天桥',
        hint: '在桥下等路人帮忙把轮椅抬过去',
        kind: 'help',
        timeMin: 5,
        waitMin: 5,
        detourM: 0,
        help: 1,
        switchToB: false,
      },
    ],
    map: { x: 722, y: 196, labelDx: 4, labelDy: 31 },
    advice: {
      status:
        '进站天桥只有台阶、没有坡道，轮椅无法自行通过，只能在桥下等路人抬行或绕行斑马线。',
      suggestionByChoice: {
        zebra: '在天桥两端增设连续坡道或无障碍直梯，避免轮椅使用者绕行约 500 米斑马线。',
        liftBridge:
          '天桥改造前应设置无障碍呼叫按钮与固定志愿协助岗，减少对随机路人帮忙的依赖。',
      },
      owner: '市政交通 / 城建部门',
      sourceId: 'S6',
    },
  },
};

export const POINTS: Readonly<Record<FrictionId, FrictionPoint>> = points;

export function getPoint(id: FrictionId): FrictionPoint {
  return points[id];
}

export function getChoice(id: FrictionId, choiceKey: string): Choice | undefined {
  return points[id].choices.find((choice) => choice.key === choiceKey);
}

/** 地图关键坐标（同时供 Phaser 场景与移动路径使用） */
export const MAP_LAYOUT = {
  home: { x: 84, y: 308 },
  stationAEntrance: { x: 808, y: 244 },
  stationBEntrance: { x: 808, y: 164 },
  stationCenter: { x: 872, y: 232 },
  /** F4-B 换路路径：沿原路回头，恰好经过已处理的 F3 */
  bCorner: { x: 352, y: 308 },
  bNorthWest: { x: 352, y: 150 },
  bNorthEast: { x: 744, y: 150 },
} as const;

export interface Vec2 {
  x: number;
  y: number;
}

export function pointPos(id: FrictionId): Vec2 {
  const { x, y } = points[id].map;
  return { x, y };
}

/** 角色标记停靠在摩擦点左侧，避免遮住点位编号与状态 */
export function standPos(id: FrictionId): Vec2 {
  const { x, y } = points[id].map;
  return { x: x - 28, y };
}

/** 共享路线（家 → F4） */
export function sharedRoutePoints(): Vec2[] {
  return [MAP_LAYOUT.home, pointPos('F1'), pointPos('F2'), pointPos('F3'), pointPos('F4')];
}

/** A 路线（F4 → F5 → F6 → 站厅/站台） */
export function routeAPoints(): Vec2[] {
  return [
    pointPos('F4'),
    pointPos('F5'),
    pointPos('F6'),
    MAP_LAYOUT.stationAEntrance,
    MAP_LAYOUT.stationCenter,
  ];
}

/** B 路线（F4 → 回头经 F3 → 北侧街道 → B 口 → 站厅/站台） */
export function routeBPoints(): Vec2[] {
  return [
    pointPos('F4'),
    pointPos('F3'),
    MAP_LAYOUT.bCorner,
    MAP_LAYOUT.bNorthWest,
    MAP_LAYOUT.bNorthEast,
    MAP_LAYOUT.stationBEntrance,
    MAP_LAYOUT.stationCenter,
  ];
}

export interface SourceEntry {
  id: string;
  pointId: FrictionId;
  title: string;
  detail: string;
  type: string;
}

/** 资料来源页（静态列表）：F1–F6 出处编号与标题 */
export const SOURCES: readonly SourceEntry[] = [
  {
    id: 'S1',
    pointId: 'F1',
    title: '《中华人民共和国无障碍环境建设法》（2023）',
    detail: '居住区无障碍设施建设与通行便利相关要求——对应 F1「单元门口」',
    type: '法律法规',
  },
  {
    id: 'S2',
    pointId: 'F2',
    title: '《建筑与市政工程无障碍通用规范》GB 55019-2021',
    detail: '城市道路人行道及施工期间无障碍通行要求——对应 F2「施工围挡」',
    type: '国家标准',
  },
  {
    id: 'S3',
    pointId: 'F3',
    title: '《无障碍设计规范》GB 50763-2012',
    detail: '人行通道、盲道及无障碍通道净宽与障碍物控制要求——对应 F3「通道单车」',
    type: '国家标准',
  },
  {
    id: 'S4',
    pointId: 'F4',
    title: '《地铁设计规范》GB 50157-2013',
    detail: '地铁车站无障碍出入口与无障碍电梯设置要求——对应 F4「站前 A 口」',
    type: '国家标准',
  },
  {
    id: 'S5',
    pointId: 'F5',
    title: '《中华人民共和国无障碍环境建设法》（2023）',
    detail: '公共交通场所无障碍设施维护与工作人员服务要求——对应 F5「直梯停用」',
    type: '法律法规',
  },
  {
    id: 'S6',
    pointId: 'F6',
    title: '联合国《残疾人权利公约》第九条（无障碍）',
    detail: '确保残疾人可无障碍使用交通与公共设施——对应 F6「过街天桥」',
    type: '国际公约',
  },
];

export const SOURCES_NOTE =
  '原型阶段说明：以上为公开法律法规与规范的条目级出处锚点，具体条款与页码由制作人在正式 GDD 中补全；本页不引用未经核实的统计数据。';

export function getSource(id: string): SourceEntry {
  const found = SOURCES.find((source) => source.id === id);
  if (!found) throw new Error(`未知出处编号：${id}`);
  return found;
}
