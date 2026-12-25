// 由 docs/art/level2-geometry.json 生成的可粘贴参考配置（r1 背景未通过验收，暂不接入 src）。
import type { Point, WorldConfig } from '../../src/walkable/levels/types';

const pts = (raw: ReadonlyArray<readonly [number, number]>): Point[] => raw.map(([x, y]) => ({ x, y }));

export const LEVEL2_R1_WALK_POLYS = {
  OUT_FRONT: pts([[115, 765], [1215, 1268], [1225, 1345], [70, 795]]),
  OUT_RIGHT: pts([[1185, 1295], [1490, 1142], [1550, 1190], [1228, 1352]]),
  F1_GATE: pts([[350, 865], [720, 1052], [680, 1095], [315, 908]]),
  F3_RAMP: pts([[1475, 1175], [1645, 1088], [1688, 1135], [1515, 1228]]),
  SIDE_INNER: pts([[1285, 875], [1585, 730], [1705, 792], [1390, 948]]),
  F6_CORRIDOR: pts([[1520, 805], [1650, 738], [1730, 772], [1600, 842]]),
  MAIN_A: pts([[665, 792], [865, 692], [968, 744], [768, 848]]),
  MAIN_B: pts([[1145, 892], [1495, 715], [1660, 790], [1310, 968]]),
  F4_RAMP: pts([[1010, 668], [1116, 722], [1328, 602], [1222, 548]]),
  LOBBY: pts([[1290, 438], [1452, 512], [1432, 572], [1302, 510]]),
  MAIN_ENTRY: pts([[1145, 570], [1305, 645], [1255, 685], [1095, 610]]),
  SIDE_ENTRY: pts([[965, 552], [1125, 632], [1085, 672], [925, 592]]),
  CLASS_CORRIDOR: pts([[1828, 678], [1990, 678], [1990, 800], [1828, 800]]),
  F1_INNER_AREA: pts([[675, 782], [865, 878], [815, 915], [635, 822]]),
};
export const LEVEL2_R1_BLOCKERS = {
  F1_GATE_BLOCK: pts([[428, 862], [706, 1004], [690, 1048], [412, 906]]),
  F2_HOARD_BLOCK: pts([[812, 624], [1188, 812], [1172, 854], [796, 666]]),
  F3_BIKES_BLOCK: pts([[1615, 858], [1888, 992], [1825, 1072], [1598, 938]]),
  F6_STAIRS_BLOCK: pts([[1638, 644], [1782, 716], [1722, 752], [1605, 682]]),
  F4_LOBBY_RAIL_BLOCK: pts([[1318, 517], [1450, 580], [1444, 594], [1326, 529]]),
  F4_LOBBY_RAIL_L_BLOCK: pts([[1248, 558], [1318, 517], [1326, 529], [1256, 570]]),
  F4_DOOR_BLOCK: pts([[944, 476], [1048, 426], [1052, 444], [948, 494]]),
  SIDE_DOOR_BLOCK: pts([[1526, 586], [1618, 632], [1608, 648], [1516, 602]]),
  F5_ELEV_BLOCK: pts([[1300, 442], [1440, 505], [1442, 518], [1302, 455]]),
  CORE_WALL_BLOCK: pts([[1462, 372], [1552, 418], [1515, 515], [1432, 468]]),
  CLASS_DOOR_BLOCK: pts([[2008, 648], [2070, 680], [2066, 692], [2004, 660]]),
  GATEHOUSE_BLOCK: pts([[300, 655], [492, 752], [468, 858], [285, 762]]),
  PERIM_FENCE_WEST: pts([[782, 1012], [1238, 1242], [1230, 1258], [774, 1028]]),
  PERIM_FENCE_EAST: pts([[1948, 1008], [2375, 805], [2388, 830], [1960, 1034]]),
  F2_TRENCH_BLOCK: pts([[1182, 842], [1382, 944], [1340, 976], [1168, 872]]),
};
export const LEVEL2_R1_GATED_POLYS = [
  { gate: 'f2DetourOpen' as const, points: pts([[754, 588], [1072, 432], [1094, 462], [776, 618]]) },
  { gate: 'f2DetourOpen' as const, points: pts([[766, 568], [814, 564], [748, 790], [712, 776]]) },
  { gate: 'f2DetourOpen' as const, points: pts([[1015, 472], [1072, 444], [1085, 698], [1035, 670]]) },
];

export const LEVEL2_R1_GUIDE_PATHS: Record<string, Point[]> = {
  GUIDE_TO_F1: [{ x: 210, y: 834 }, { x: 366, y: 908 }],
  GUIDE_TO_F2: [{ x: 685, y: 805 }, { x: 855, y: 745 }],
  GUIDE_TO_F4: [{ x: 855, y: 745 }, { x: 756, y: 753 }, { x: 750, y: 753 }, { x: 747, y: 744 }, { x: 789, y: 594 }, { x: 1008, y: 489 }, { x: 1032, y: 489 }, { x: 1068, y: 621 }, { x: 1086, y: 627 }, { x: 1218, y: 624 }, { x: 1238, y: 602 }],
  GUIDE_TO_F5_FROM_F4: [{ x: 1314, y: 498 }, { x: 1380, y: 504 }],
  GUIDE_TO_F5_FROM_F4B: [{ x: 1314, y: 498 }, { x: 1380, y: 504 }],
};

export const LEVEL2_R1_WORLD: WorldConfig = {
  width: 2560,
  height: 1440,
  spawn: { x: 210, y: 834 },
  platformPoly: LEVEL2_R1_WALK_POLYS.LOBBY,
  stepsPoly: [],
  roadPoly: LEVEL2_R1_WALK_POLYS.MAIN_A,
  sidewalkPoly: LEVEL2_R1_WALK_POLYS.OUT_FRONT,
  extraWalkPolys: [
    LEVEL2_R1_WALK_POLYS.OUT_RIGHT,
    LEVEL2_R1_WALK_POLYS.F1_GATE,
    LEVEL2_R1_WALK_POLYS.F3_RAMP,
    LEVEL2_R1_WALK_POLYS.SIDE_INNER,
    LEVEL2_R1_WALK_POLYS.F6_CORRIDOR,
    LEVEL2_R1_WALK_POLYS.MAIN_B,
    LEVEL2_R1_WALK_POLYS.F4_RAMP,
    LEVEL2_R1_WALK_POLYS.MAIN_ENTRY,
    LEVEL2_R1_WALK_POLYS.SIDE_ENTRY,
    LEVEL2_R1_WALK_POLYS.CLASS_CORRIDOR,
    LEVEL2_R1_WALK_POLYS.F1_INNER_AREA,
  ],
  gatedWalkPolys: LEVEL2_R1_GATED_POLYS.map((g) => ({ gate: g.gate, points: g.points })),
  blockers: Object.values(LEVEL2_R1_BLOCKERS),
  rampBlocker: [],
  triggerRect: { x: 1882, y: 692, w: 96, h: 64 },
  guidePaths: LEVEL2_R1_GUIDE_PATHS,
};

export const LEVEL2_R1_POINTS = {
  F1: { x: 366, y: 908 },
  F2: { x: 855, y: 745 },
  F4: { x: 1238, y: 602 },
  F5: { x: 1380, y: 504 },
  F3: { x: 1540, y: 1182 },
  F6: { x: 1595, y: 795 },
};
export const LEVEL2_R1_FRONT: Record<string, Point> = {
  F1: { x: 0.9473, y: 0.3203 },
  F2: { x: 0.9959, y: -0.0905 },
  F4: { x: -0.9271, y: -0.3747 },
  F5: { x: -0.9923, y: 0.124 },
  F3: { x: 0.6191, y: -0.7853 },
  F6: { x: 0.678, y: -0.7351 },
};
export const LEVEL2_R1_LANDINGS = {
  F1_INNER: { x: 685, y: 805 },
  F2_DETOUR_LANDING: { x: 935, y: 525 },
  F4_LOBBY_LANDING: { x: 1314, y: 498 },
  F5_CLASS_LANDING: { x: 1930, y: 724 },
};
