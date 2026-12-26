# 第二关穿模修复独立复验报告（`fix/level2-route-blockers` @ `a5322b4`）

- 日期：2026-12-26
- 验证对象：分支 **`fix/level2-route-blockers` @ `a5322b4`**（基于 main `1211611`，未合 main）
- 本轮测试分支：`test/level2-blockers`（从 `a5322b4` 切出；**只读代码，未改任何游戏源码**，仅新增本报告与 `docs/test-evidence/level2-blockers/`；未合 main）
- 环境：Node `v22.23.4`、Vite `6.4.6`、Chrome `157.0.8103.38`（`/opt/google/chrome/chrome`，Playwright-core `1.52.0`，headless，真实 `keydown/keyup` 键盘事件）、`npm run dev`（`http://localhost:5173`）
- 视口：1280×720（1x）、640×360（0.5x）；路线回归主视口 1280×720
- 结论：**通过，可合入——未发现 P0–P3 缺陷（P0=0 / P1=0 / P2=0 / P3=0）**。F2 围挡/锥桶/坑洞、F2→F4 绕行线与墙面、F4 扶手/挡墙/新锚点、F6 三根立柱、F3 车堆与坡道右缘均实测「站不进去、穿不过去」；F1/F2/F3/F4 门控保持；A `75′/1000m/43′/2`、B `62′/1460m/19′/1`（额外点击 1）、F4-B `76′/1660m/31′/1` 真实键盘跑通；8 条引导线逐 2px 共 1091 采样点全部可站；1x/0.5x 截图核对无穿帮；控制台 0 报错、0 页面异常、0 失败请求。

## 1. 修复内容与复验方法

- 代码核对（只读）：`a5322b4` 相对 `1211611` 主要改动 `src/walkable/levels/level2.ts` 与文档：
  - 扩大 `F2_HOARD_BLOCK` 覆盖围挡本体+黄黑警戒带下沿+底脚；新增 `F2_CONE_BLOCKS`（3 只锥桶底座）与 `F2_TRENCH_BLOCK`（坑洞/泥土/木板）；
  - 重写 F2 绕行 `DETOUR_WEST` / `DETOUR_CROSS_WEST` / `DETOUR_CROSS_BACK` 与 `GUIDE_TO_F4`，绕到围挡后方道路再从坡道下口进入；
  - 新增 `F4_RAMP_RAIL_FAR` / `F4_RAMP_RAIL_NEAR`（两侧扶手，保留下口）、保留 `F4_DOOR_BLOCK` / `F4_LOBBY_RAIL_*`；`F4_ANCHOR` 由 `(1238,602)` 内移到 **`(1160,600)`**；
  - 新增 `F6_COLUMN_BLOCKS`（连廊 3 根立柱底座）；扩大 `F3_BIKES_BLOCK` 覆盖整排车堆；收紧 `F3_RAMP_NET` 右缘；重写 `GUIDE_TO_F3_FROM_F1B`、`GUIDE_TO_F6_FROM_F3` 等。
- 复验方法：
  - **真实键盘推挤**：Playwright 发送真实 `keydown/keyup` 走到障碍边缘持续推挤，记录起止坐标、结束点 `canStand`、与障碍中心距离及截图；不瞬移、不改状态。
  - **几何探针/BFS**：用浏览器内动态导入 `level2.ts` / `world.ts` 调 `canStand` 采样视觉障碍点，并在 2px 网格上做门控/可达性 BFS；引导线按段每 **2px** 采样。
  - **回归**：真实键盘从开场说明走到结算页读数；日志采集 `console.error / pageerror / requestfailed / HTTP>=400`。
  - **视觉**：1x 与 0.5x 关键场景截图逐张核对（共 47 张 JPG）。

## 2. 逐条复验结果

### 2.1 F2 橙色施工围挡（含警戒带下沿、底脚、三只锥桶）与坑洞泥土木板区 — **通过**

**几何探针（`canStand` 全部 `false`）**

| 位置 | 采样点（世界坐标） | 可站 |
|---|---|---|
| 围挡本体左侧 | `(820,660)` | false |
| 围挡本体中部 | `(1000,740)` | false |
| 围挡本体右侧 | `(1150,830)` | false |
| 警戒带下沿/底脚 | `(1180,870)` | false |
| 锥桶 1 / 2 / 3 中心 | `(924,746)` / `(998,780)` / `(1043,816)` | false / false / false |
| 坑洞中心 / 左 / 右 | `(1290,900)` / `(1205,860)` / `(1375,920)` | false / false / false |

**真实键盘推挤（均停在 blocker 外、结束点 `canStand=true`）**

| 探针 | 起点 → 终点（按键/时长） | 结果与说明 |
|---|---|---|
| F2 清障前面向围挡/锥桶 1 推挤 | `(850.4,744.5)` → `(899.7,765.3)`（`D` 1.6s） | 停在围挡左端/锥桶 1 外侧，距锥桶 1 中心 30.7px；未进入围挡/锥桶 |
| F2 未解锁向上推挤 | `(899.7,765.3)` → `(844.1,732.5)`（`W` 1.2s） | 被锁闭的绕行连接段挡住，只移动约 12px |
| 绕行后方道路向围挡背面推挤 | `(844.2,600.3)` → `(900.2,639.7)`（`S` 1.5s） | 停在围挡后沿，未穿过围挡 |
| 绕行东段向围挡/锥桶 2-3 推挤 | `(994.8,660.4)` → `(1015.8,694.1)`（`S` 1.8s） | 停在围挡后沿；距锥桶 2 中心 87.7px、锥桶 3 124.9px |
| 坡道下缘向坑洞方向推挤 | `(1098.9,699.1)` → `(1106.1,702.9)`（`S+D` 1.7s） | 停在坡道下缘/扶手边界，距坑洞中心 269.6px；坑洞中心不可站 |
| 坡道下口绕行道路向坑洞方向尝试 | 沿引导线到 `(1045,662)` 后走向 `(1106,702)`，推挤至 `(1106.1,702.9)` | 无法跨入坑洞/泥土木板区；前沿场地在所有状态下均无可站多边形（见观察 O1） |

- 截图：[F2 清障前推围挡](test-evidence/level2-blockers/shots/probe-f2-closed-push-hoard.jpg)、[绕行后方向围挡推挤](test-evidence/level2-blockers/shots/probe-f2-detour-push-hoard-back.jpg)、[绕行东段推挤](test-evidence/level2-blockers/shots/probe-f2-detour-east-push.jpg)、[坑洞方向推挤](test-evidence/level2-blockers/shots/probe-f2-trench-push.jpg)、[1x F2 全景](test-evidence/level2-blockers/shots/view-1x-f2-blocked.jpg)、[0.5x F2 全景](test-evidence/level2-blockers/shots/view-0.5x-f2-blocked.jpg)。
- 数据：[probe-A.json](test-evidence/level2-blockers/probe-A.json)、[probe-trench.json](test-evidence/level2-blockers/probe-trench.json)、[geo-check.json](test-evidence/level2-blockers/geo-check.json)。

### 2.2 F2→F4 引导线与绕行区（不沿锁闭玻璃门/墙基、不跨扶手、不站进立面墙或门）— **通过**

- `GUIDE_TO_F4`（13 个点）逐 2px 采样 **350 点，badCount=0**（`f2DetourOpen` 开启后全部可站）；引导线在 x∈[800,1100] 区间的最低 y 为 **592**（点 `(810,592)`），走围挡后方道路，不贴建筑墙基；随后经 `(1000,662)→(1045,662)→(1105,632)→(1160,600)` 从坡道下口上踏面。
- 墙面/玻璃门/坡道门探针全部不可站：`(850,560)`、`(900,540)`、`(950,520)`、`(1000,500)`、`(1040,480)`、`(970,470)`、F4_DOOR 区 `(1000,460)`、`(1020,445)`、`(960,485)` 均 `false`；扶手中点 `(1112,548)`、`(1188,623)` 及 `(1040,610)`、`(1140,670)` 均 `false`（引导线所有采样点可站，故不可能跨扶手）。
- 真实键盘 A 路线沿新引导线从 `(855,745)` 绕围挡后方→坡道下口→坡道上锚点，全程无卡死、无滑出、无 `walkTo` 警告；[绕行 1x](test-evidence/level2-blockers/shots/view-1x-f2-detour.jpg)、[绕行 0.5x](test-evidence/level2-blockers/shots/view-0.5x-f2-detour.jpg)。
- 数据：[geo-check.json](test-evidence/level2-blockers/geo-check.json)、[wall-probes.json](test-evidence/level2-blockers/wall-probes.json)、[A-default.json](test-evidence/level2-blockers/A-default.json)。

### 2.3 F4 主入口坡道两侧扶手、右侧挡墙、新锚点 `(1160,600)` — **通过**

- **锚点与踏面**：`F4_ANCHOR=(1160,600)`，`canStand(anchor)=true`、下口 `(1045,662)=true`（门控开后）、踏面中段 `(1105,632)=true`；从坡道下口沿引导线真实键盘上行，在 **`(1111.4,625.4)`、`prox={dist:54.83, near80:true, front56:true}`** 自动触发 F4（先 CG 后 panel，未按 E），面板标题「F4 · 教学楼主入口坡道门被锁」；锚点可站且位于坡道踏面（[1x 面板](test-evidence/level2-blockers/shots/view-1x-f4-panel.jpg)、[0.5x 面板](test-evidence/level2-blockers/shots/view-0.5x-f4-panel.jpg)、[1x 坡道](test-evidence/level2-blockers/shots/view-1x-f4-ramp.jpg)、[0.5x 坡道](test-evidence/level2-blockers/shots/view-0.5x-f4-ramp.jpg)）。
- **两侧扶手**：真实键盘从踏面中段 `(1099.4,631.7)` 向左上推挤 1.3s 停在 `(1055.8,621.9)`（`canStand=true`，未进入远侧扶手点）；从 `(1099.8,631.6)` 向右下推挤 1.3s 停在 `(1127.0,663.3)`（`canStand=true`，未进入近侧扶手点）；[远侧推挤](test-evidence/level2-blockers/shots/probe-f4-rail-far.jpg)、[近侧推挤](test-evidence/level2-blockers/shots/probe-f4-rail-near.jpg)。
- **右侧挡墙/栏板**：`(1230,580)`、`(1240,600)`、`(1280,550)` 不可站；`(1250,640)`、`(1270,600)` 图论可站但从 F4 锚点 **不可达**；F4 锚点 BFS 可达区域不包含右侧围栏外、电梯厅落点 `(1314,498)` 与 F5 `(1380,504)`（最近 129.3px / 185px）；真实键盘从锚点尝试走向电梯厅被挡，结束 `(1210.2,569.7)`（距落点 126.1px，`reached=false`）；[locked 推挤](test-evidence/level2-blockers/shots/probe-f4-locked-lobby-blocked.jpg)、[门/墙推挤](test-evidence/level2-blockers/shots/probe-f4-door-wall-push.jpg)。
- **下口保留**：坡道下口 `(1045,662)` 在 `f2DetourOpen` 后开放（关闭时 `false`），A 路线与探针均可从下口正常进入并走完引导线；门/墙/扶手不可站数据见 [probe-A.json](test-evidence/level2-blockers/probe-A.json)、[f4-reach.json](test-evidence/level2-blockers/f4-reach.json)、[geo-check.json](test-evidence/level2-blockers/geo-check.json)。

### 2.4 F6 连廊三根立柱底座；F3 车堆整排（清障前）；坡道右缘不越出铺装面 — **通过**

**F6 三根立柱**

| 立柱 | 中心 `canStand` | 真实键盘推挤 | 结束点距柱心 | 截图 |
|---|---|---|---|---|
| 左 1 `(1444,829)` | false | 走到 `(1449.1,807.7)` 后 `S` 1.2s → `(1450.2,809.5)` | 20.5px | [column1](test-evidence/level2-blockers/shots/probe-f6-column1.jpg) |
| 左 2 `(1526,859)` | false | 走到 `(1520.1,837.9)` 后 `S` 1.2s → `(1520.2,839.5)` | 20.3px | [column2](test-evidence/level2-blockers/shots/probe-f6-column2.jpg) |
| 右 1 `(1790,709)` | false | 走到 `(1692.8,772.5)` 后 `W+D` 1.4s → `(1701.3,772.9)` | 109.3px（柱在可行走走廊外，另由 blocker 封住） | [column3](test-evidence/level2-blockers/shots/probe-f6-column3.jpg) |

- 三处结束点均 `canStand=true`，未穿入柱基；F6 连廊/引导线仍可正常通行（B 默认路线走通）；[1x 连廊](test-evidence/level2-blockers/shots/view-1x-f6-corridor.jpg)、[0.5x 连廊](test-evidence/level2-blockers/shots/view-0.5x-f6-corridor.jpg)。

**F3 车堆与坡道右缘**

- 清障前车堆采样 `(1750,900)`、`(1700,950)`、`(1850,950)`、`(1650,1040)`、`(1720,1060)` 全部 `canStand=false`；真实键盘从锚点 `(1544.6,1181.1)` 向坡道 `W+D` 推挤 1.7s 停在 **`(1668.2,1085.3)`**（车堆下缘外侧，`canStand=true`），继续 `walkTo(1700,980)` 失败并回到 `(1648.3,1085.1)`；清障前 BFS F3→F6 不可达（最近 243.1px）；[清障前 F3](test-evidence/level2-blockers/shots/probe-f3-bikes-before.jpg)、[推车堆被挡](test-evidence/level2-blockers/shots/probe-f3-bikes-push.jpg)、[1x 车堆](test-evidence/level2-blockers/shots/view-1x-f3-bikes.jpg)、[0.5x 车堆](test-evidence/level2-blockers/shots/view-0.5x-f3-bikes.jpg)。
- 清障后 F3 锚点/坡道内点 `(1705,980)`、`(1680,1030)`、`(1735,950)` 可站，`GUIDE_TO_F6_FROM_F3` 310 点全可站；真实键盘推右侧：从 `(1705.3,979.9)` 向右下推 1.6s 停在 **`(1735.4,1012.3)`**（`canStand=true`，未越出铺装）；坡道右缘外侧点 `(1780,1030)`、`(1820,980)`、`(1840,930)` 全部 `canStand=false`。
- 坡道上段 `(1760,850)`（属 `SIDE_RAMP_LANDING` 铺装平台）向右推 1.4s 停在 `(1893.0,860.4)`，仍在铺装平台内、未进入墙体/虚空；[右缘推挤](test-evidence/level2-blockers/shots/probe-f3-ramp-right-edge.jpg)、[上段右推](test-evidence/level2-blockers/shots/probe-f3-ramp-upper-edge.jpg)、[1x 坡道中段](test-evidence/level2-blockers/shots/view-1x-f3-ramp-mid.jpg)、[0.5x 坡道](test-evidence/level2-blockers/shots/view-0.5x-f3-ramp.jpg)。
- 数据：[probe-B.json](test-evidence/level2-blockers/probe-B.json)、[geo-check.json](test-evidence/level2-blockers/geo-check.json)。

### 2.5 门控：F1/F2/F3/F4 未解锁时对应通路仍拦死 — **通过**

| 门控 | 几何/BFS 结果 | 真实键盘探针 | 解锁后 |
|---|---|---|---|
| F1 | 未解锁时出生点→F2 BFS 不可达（最近 338.5px，仅到 `(726,1058)`）；`spawn→F1` 可达 | F1 锚点 `(360.3,908.2)` 按 `D` 1.5s 停在 `(402.4,907.3)`；F1 闸门 blocker 自 x≈428 起，`crossedGate=false`（[F1 闸门](test-evidence/level2-blockers/shots/probe-f1-gate-blocked.jpg)） | F1 通过转场进入内侧（非行走穿门），A 路线跑通 |
| F2 | 未解锁（`f2DetourOpen` 关）F2→F4 BFS 不可达（最近 306.6px）；开门后可达 | 未解锁从 F2 锚点按 `W` 1.2s 仅到 `(844.1,732.5)` 被连接段挡住 | F2-A/B 解决后门开，A/B 路线均经绕行后方走通 |
| F3 | 清障前 F3→F6 BFS 不可达（最近 243.1px）；`rampOpen=true` 后可达成 | 清障前推挤卡在 `(1668.2,1085.3)`，`walkTo(1700,980)` 失败 | F3-A/B 清障后 BFS/真实键盘均走通至 F6 |
| F4 | 即使 `f2DetourOpen` 打开，F4→电梯厅落点/F5 BFS 不可达（最近 129.3/185px）；`lobby→F5` 可达 | 从坡道尝试走向 `(1314,498)` 被挡，停在 `(1210.2,569.7)`（距 126.1px）；门/扶手不可站 | F4-A/B 通过 fade 落位 `(1314,498)`；F4-B 路线 `76/1660/31/1` 通过 |

- 数据：[geo-check.json](test-evidence/level2-blockers/geo-check.json)、[probe-A.json](test-evidence/level2-blockers/probe-A.json)、[probe-B.json](test-evidence/level2-blockers/probe-B.json)、[f4-reach.json](test-evidence/level2-blockers/f4-reach.json)。

## 3. 回归结果

### 3.1 真实键盘路线（结算页 DOM 读数）

| 场景 | 组合 | 期望 | 实测 | 额外点击 | 故事顺序 | 控制台/页面异常/失败请求/HTTP≥400 | 结果 |
|---|---|---|---|---|---|---|---|
| A 默认 | F1-A / F2-A / F4-A / F5-A | 75′/1000m/43′/2 | **75′/1000m/43′/2** | 0 | F1→F2→F4→F5 | 0 / 0 / 0 / 0 | **通过** |
| B 默认 | F1-B / F3-A / F6-A / F5-B | 62′/1460m/19′/1 | **62′/1460m/19′/1** | **1** | F1→F3→F6→F5 | 0 / 0 / 0 / 0 | **通过** |
| F4-B 换路 | F1-A / F2-A / F4-B / F5-A | 76′/1660m/31′/1 | **76′/1660m/31′/1** | 0 | F1→F2→F4→F5（F3/F6 跳过） | 0 / 0 / 0 / 0 | **通过** |

- 三组均无超时、无卡死、无 warning；证据：[A-default.json](test-evidence/level2-blockers/A-default.json)、[B-default.json](test-evidence/level2-blockers/B-default.json)、[F4B-switch.json](test-evidence/level2-blockers/F4B-switch.json)、[route-summary.json](test-evidence/level2-blockers/route-summary.json)、[A 结算](test-evidence/level2-blockers/shots/A-default-settlement.jpg)、[B 结算](test-evidence/level2-blockers/shots/B-default-settlement.jpg)、[F4-B 结算](test-evidence/level2-blockers/shots/F4B-switch-settlement.jpg)。

### 3.2 8 条引导线逐 2px 连通

| 引导线 | 点数 | 2px 采样数 | 不可站点数 | 状态 | 结果 |
|---|---|---|---|---|---|
| `GUIDE_TO_F1` | 2 | 88 | 0 | 无门控/ramp 关 | **通过** |
| `GUIDE_TO_F2` | 2 | 92 | 0 | 无门控/ramp 关 | **通过** |
| `GUIDE_TO_F3_FROM_F1B` | 6 | 146 | 0 | 无门控/ramp 关 | **通过** |
| `GUIDE_TO_F4` | 13 | 350 | 0 | `f2DetourOpen` 开 | **通过** |
| `GUIDE_TO_F5_FROM_F4` | 2 | 35 | 0 | 无门控 | **通过** |
| `GUIDE_TO_F5_FROM_F4B` | 2 | 35 | 0 | 无门控 | **通过** |
| `GUIDE_TO_F6_FROM_F3` | 8 | 310 | 0 | `rampOpen=true` | **通过** |
| `GUIDE_TO_F5_FROM_F6` | 2 | 35 | 0 | `rampOpen=true` | **通过** |
| **合计** | — | **1091** | **0** | — | **通过** |

- 采样从每段起点到终点含端点、步长 2px，逐点调用 `canStand`；数据：[geo-check.json](test-evidence/level2-blockers/geo-check.json)。

### 3.3 1x / 0.5x 截图

- 1x（1280×720）：`shots/view-1x-f2-blocked.jpg`、`view-1x-f2-detour.jpg`、`view-1x-f4-panel.jpg`、`view-1x-f4-ramp.jpg`、`view-1x-f3-bikes.jpg`、`view-1x-f3-ramp.jpg`、`view-1x-f3-ramp-mid.jpg`、`view-1x-f6-corridor.jpg`，以及 `probe-*.jpg` 推挤图。
- 0.5x（640×360）：`shots/view-0.5x-f2-blocked.jpg`、`view-0.5x-f2-detour.jpg`、`view-0.5x-f4-panel.jpg`、`view-0.5x-f4-ramp.jpg`、`view-0.5x-f3-bikes.jpg`、`view-0.5x-f3-ramp.jpg`、`view-0.5x-f3-ramp-mid.jpg`、`view-0.5x-f6-corridor.jpg`。
- 1x/0.5x 四个阶段（F2 围挡、F4 坡道、F3 车堆/清障后、F6 连廊）均核对：障碍物完整可见，角色被挡在 blocker 外，无穿模/悬空/站进墙体；0.5x 下布局与 UI 正常，无遮挡错位。
- 视觉与 F4 自动触发数据：[views-and-f4-auto.json](test-evidence/level2-blockers/views-and-f4-auto.json)。

### 3.4 构建与错误日志

- `npm run typecheck` exit 0；`npm run build` exit 0（仅既有 chunk 体积提示）。
- 全部运行（3 条路线 + A/B 探针 + 1x/0.5x 视图 + 坑洞探针）`consoleErrors=0 / pageErrors=0 / requestFailed=0 / httpErrors=0`。

## 4. Bug 清单（P0–P3）

| 级别 | 数量 | 说明 |
|---|---|---|
| P0 | 0 | — |
| P1 | 0 | — |
| P2 | 0 | — |
| P3 | 0 | — |

**非缺陷观察（不改代码，供知悉）**

- O1：F2 围挡前/南侧放锥桶 2/3 与坑洞的场地在所有状态下都没有可走多边形（玩家本来就不能站到那里），与 blocker 形成双保险；因此相关项以 `canStand=false` 探针 + 从最近可达点的真实键盘推挤（停在围挡/坡道边缘）共同验证。
- O2：F4 自动弹面板需要从坡道下口沿引导线进入正面扇区；本轮沿引导线上行在 `(1111.4,625.4)`、`dist=54.83 / front56=true` 自动触发 CG→panel。若从锚点侧下方（非正面扇区）贴到锚点，需要按 `E`（沿用既有交互规则，非本次修复缺陷）。
- O3：F3 坡道上段右侧 `SIDE_RAMP_LANDING` 为铺装平台（可走到 x≈1893、y≈860 后被边界/墙挡住），视觉为地砖铺装，不是越出铺装面或站进墙体。

## 5. 未覆盖 / 边界

- **未覆盖**：Safari / WebKit、Firefox、Edge 真机；iOS/Android 真机与触屏；性能 fps / 内存 / 长时间挂机；正式音频；对比度终验。
- **说明**：本轮只读代码并运行游戏，未修改 `fix/level2-route-blockers`；测试分支 `test/level2-blockers` 基于 `a5322b4`，未合 main。F2 清障前后、F4-B fade 等既有流程随 A/B/F4-B 回归覆盖；本轮未重复验证第一关。

## 6. 证据清单

全部位于 `docs/test-evidence/level2-blockers/`：

- 汇总/数据：[route-summary.json](test-evidence/level2-blockers/route-summary.json)、[A-default.json](test-evidence/level2-blockers/A-default.json)、[B-default.json](test-evidence/level2-blockers/B-default.json)、[F4B-switch.json](test-evidence/level2-blockers/F4B-switch.json)、[geo-check.json](test-evidence/level2-blockers/geo-check.json)、[probe-A.json](test-evidence/level2-blockers/probe-A.json)、[probe-B.json](test-evidence/level2-blockers/probe-B.json)、[probe-trench.json](test-evidence/level2-blockers/probe-trench.json)、[f4-reach.json](test-evidence/level2-blockers/f4-reach.json)、[wall-probes.json](test-evidence/level2-blockers/wall-probes.json)、[views-and-f4-auto.json](test-evidence/level2-blockers/views-and-f4-auto.json)
- 截图（`shots/`，47 张 JPG）：3 条路线结算/到达、`probe-*.jpg` 真实键盘推挤位置、`view-1x-*.jpg` 与 `view-0.5x-*.jpg` 对照视图。

## 7. 第二关预览地址

- **预览（服务保持运行，端口 5173，当前代码 `a5322b4`）**：`http://localhost:5173/?level=2&rev=a5322b4`（`http://localhost:5173/?level=2` 等价）
- 第一关对照：`http://localhost:5173/?mode=walkable`
