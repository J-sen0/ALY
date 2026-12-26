# 第二关 Phase 2（B 路线 F3/F6 与 F4-B 换路）复验报告（最终版 @ `94911b6`）

- 日期：2026-12-26（最终定向复验）
- 验证对象：**`feat/level2-phase2` @ `94911b6`**（在 `eb47bcf` 上追加 `fix: 修复第二关 B 路线结算页首屏按钮裁切`，fast-forward，未重写历史）
- 历史基线：`eb47bcf`（F3 净版补丁 v2 接入，P1-1 关闭）← `c3eb002`（Phase 2 首验）
- 本轮测试分支：`test/level2-phase2`（已合入 `94911b6`，本地合并提交 `c162fd3`；**未改任何游戏代码**，仅更新本报告与 `docs/test-evidence/level2-phase2/`）
- 环境：Node `v22.23.4`、Vite `6.4.6`、Chrome `157.0.8103.38`（`/opt/google/chrome/chrome`，Playwright-core `1.52.0`，headless，真实 `keydown/keyup` 键盘事件）、`npm run dev`（`http://localhost:5173`）
- 本轮视口：**1280×720、1024×768、640×360（0.5x）**
- 本轮范围：P2-1 三视口 B 默认结算页首屏/滚动定向复验；A 默认与 F4-B 换路原布局回归；B 默认、A 默认数值复跑与控制台；P1-1/F3 补丁回归沿用 `eb47bcf` 结论并确认代码未回退
- **一句话结论：可发布——新 head `94911b6` 下 P2-1 已关闭：B 默认结算页在 1280×720、1024×768、640×360 三个视口按钮首屏完整可见且卡片无需滚动（`clientHeight = scrollHeight = 616`，overflow 0），A 默认与 F4-B 保持原布局无退化，B 默认 `62′/1460m/19′/1`、A 默认 `75′/1000m/43′/2` 真实键盘复跑一致且控制台 0 报错、0 页面异常、0 失败请求；状态 P0=0、P1=0（P1-1 已于 `eb47bcf` 关闭）、P2-1 已关闭（原 r1 遗留 P2-4/P2-5 仍为非阻塞待接线）。**

## 0. 一句话摘要

`94911b6` 在 `WalkApp.ts` 中按「第二关且结算故事含 F3/F6」给结算页加 `.wsettle.is-compact`，并在 `walkable.css` 收紧约 95px 纵向留白（未改动游戏逻辑与数值）。真实键盘从开场走到结算页实测：B 默认在 1280×720 / 1024×768 / 640×360 下卡片均为 `clientHeight=scrollHeight=616`（**无需滚动**），确认按钮完整位于卡片与舞台内（按钮底距卡片底分别为 15 / 12 / 7.5 CSS px，裁切 0px），三视口读数均为 `62′/1460m/19′/1`、额外点击 1、故事顺序 `F1→F3→F6→F5`；A 默认与 F4-B 未命中紧凑样式（`isCompact=false`，padding `20px 26px 18px`、标题 30px、卡片 740×680，与 `eb47bcf` 原布局一致），读数 `75′/1000m/43′/2` 与 `76′/1660m/31′/1`；5 次运行全部控制台 0 报错、0 页面异常、0 失败请求、0 HTTP≥400；`typecheck`、`build` 通过。F3 净版补丁（P1-1 关闭）相关代码未变，仍为 400×348 正式补丁、请求 200、1x/0.5x 无空白块与接缝亮边、角色层级正确、缺图降级正常。

## 1. 验证项总表

| 验证项 | 结果 | 关键证据 |
|---|---|---|
| 1. **P2-1**：B 默认三视口（1280×720 / 1024×768 / 640×360）按钮首屏完整、卡片无需滚动 | **通过，P2-1 关闭** | [94911b6-settlement-verification.json](test-evidence/level2-phase2/94911b6-settlement-verification.json)、[B 1280 结算](test-evidence/level2-phase2/shots/final-B-1280x720-settlement.jpg)、[B 1024 结算](test-evidence/level2-phase2/shots/final-B-1024x768-settlement.jpg)、[B 640 结算](test-evidence/level2-phase2/shots/final-B-640x360-settlement.jpg) |
| 2. A 默认与 F4-B 换路沿用原布局、无紧凑样式退化 | **通过** | [final-A-1280x720.json](test-evidence/level2-phase2/final-A-1280x720.json)、[final-F4B-1280x720.json](test-evidence/level2-phase2/final-F4B-1280x720.json)、[A 结算](test-evidence/level2-phase2/shots/final-A-1280x720-settlement.jpg)、[F4-B 结算](test-evidence/level2-phase2/shots/final-F4B-1280x720-settlement.jpg) |
| 3. 新 head 数值复跑：B 默认 `62′/1460m/19′/1`、A 默认 `75′/1000m/43′/2`（另 F4-B `76′/1660m/31′/1`） | **通过** | [94911b6-settlement-verification.json](test-evidence/level2-phase2/94911b6-settlement-verification.json)、[route-summary.json](test-evidence/level2-phase2/route-summary.json) |
| 4. 控制台 0 报错、0 页面异常、0 失败请求、0 HTTP≥400 | **通过**（本轮 5 次运行） | 各 `final-*.json` 的 `logs` |
| 5. P1-1（F3 净版补丁 v2）回归：400×348、请求 200、1x/0.5x 无空白块/接缝亮边、角色层级、缺图降级 | **保持关闭**（`eb47bcf` 已验；`94911b6` 未改该区域） | [eb47bcf-verdict.json](test-evidence/level2-phase2/eb47bcf-verdict.json)、[eb47bcf-patch-visual.json](test-evidence/level2-phase2/eb47bcf-patch-visual.json)、[V2 F3](test-evidence/level2-phase2/shots/v2-f3-after-1x.jpg) |
| 6. 构建与类型检查 | `npm run typecheck`、`npm run build` 在 `94911b6` 均 exit 0 | 终端结果（§6.7） |
| 7. 首验历史项（其余组合、第一关五组、等待卡、CG/防误触、r1 P2） | 已验（`c3eb002` / `eb47bcf`），`94911b6` 仅改结算样式与提示 class | 见 §5、§6、§7 |

> 测试口径：Playwright 发送真实键盘事件（WASD/方向键移动、`Enter` 开始、`1/2` 选择、`Space` 跳过等待/CG、`E/Esc` 交互）从开场说明走到 F5 抵达页→结算页；只读取 DEV `window.__walkDebug()` 的位置/阶段/计数器作闭环与断言，不瞬移、不调状态修改接口；结算读数与布局均取自结算页 DOM，并在结算卡片入场动画结束后（等待 380ms）测量，避免动画缩放影响几何判定。

## 2. 本轮定向复验：P2-1 结算页三视口

### 2.1 B 默认（紧凑布局）三视口数据

| 视口 | 命中 `.is-compact` | 卡片样式 | 卡片 clientH / scrollH | 溢出 | 按钮（CSS 坐标） | 按钮相对卡片/舞台 | 读数 / 故事顺序 / 额外点击 | 结论 |
|---|---|---|---|---|---|---|---|---|
| 1280×720 | ✅ true | padding `14px 22px 12px`，标题 28px | 616 / 616 | **0** | `y=613.83, h=42, bottom=655.83` | 完整在卡片内（底距 15px）、在舞台内 | `62′/1460m/19′/1`；F1→F3→F6→F5；1 | **通过** |
| 1024×768 | ✅ true | 同上 | 616 / 616 | **0** | `y=587.06, h=33.6, bottom=620.66`（舞台 0.8 缩放，y 偏移 96） | 完整在卡片内（底距 12px）、在舞台 y=96..672 内 | 同上 | **通过** |
| 640×360（0.5x） | ✅ true | 同上 | 616 / 616 | **0** | `y=306.91, h=21, bottom=327.91`（舞台 0.5 缩放） | 完整在卡片内（底距 7.5px）、在舞台 0..360 内 | 同上 | **通过** |

- 三视口 `scrollable=false`、`cardScrollTop=0`、`clippedByCardBottom=0`、`clippedByViewportBottom=0`，按钮 `activeElement=wsettle-end-btn`（键盘焦点在按钮，回车可直接结束）；卡片入场动画结束后测量，数值稳定。
- 截图为动画结束后的首屏：1280 下卡片纵向居中、按钮完整；1024 下 16:9 舞台居中缩放（上下黑边），卡片与按钮完整；640 下整页 0.5x 缩放，卡片与按钮仍完整可见。
- 证据：[final-B-1280x720.json](test-evidence/level2-phase2/final-B-1280x720.json)、[final-B-1024x768.json](test-evidence/level2-phase2/final-B-1024x768.json)、[final-B-640x360.json](test-evidence/level2-phase2/final-B-640x360.json)、[94911b6-settlement-verification.json](test-evidence/level2-phase2/94911b6-settlement-verification.json)。

### 2.2 A 默认与 F4-B 换路（原布局回归）

| 场景 | 命中 `.is-compact` | 原布局样式 | 卡片 clientH / scrollH | 按钮相对卡片 | 读数 / 故事顺序 | 结论 |
|---|---|---|---|---|---|---|
| A 默认 1280×720 | ❌ false | 容器 padding 20px、卡片 `20px 26px 18px`、标题 30px、卡片 740×680 | 674 / 695（21px 为原布局底部留白溢出，`eb47bcf` 基线相同） | 完整在卡片内（底距 0.06px）、在舞台内 | `75′/1000m/43′/2`；F1→F2→F4→F5；额外点击 0 | **通过（原布局保留）** |
| F4-B 换路 1280×720 | ❌ false | 同上（卡片 740×680） | 674 / 695（同上） | 完整在卡片内（底距 0.06px）、在舞台内 | `76′/1660m/31′/1`；F1→F2→F4→F5；额外点击 0 | **通过（原布局保留）** |

- 紧凑样式只命中 `level === 'level2' && storyList.some(pointId === 'F3' || 'F6')`；A 默认与 F4-B 的 `stories` 为 `F1/F2/F4/F5`，`isCompact=false`，容器/卡片 padding 与标题字号均保持原值，卡片尺寸 740×680 与 `eb47bcf` 基线一致；截图中按钮完整可见、布局未变紧凑。
- 证据：[final-A-1280x720.json](test-evidence/level2-phase2/final-A-1280x720.json)、[final-F4B-1280x720.json](test-evidence/level2-phase2/final-F4B-1280x720.json)、[A 结算截图](test-evidence/level2-phase2/shots/final-A-1280x720-settlement.jpg)、[F4-B 结算截图](test-evidence/level2-phase2/shots/final-F4B-1280x720-settlement.jpg)。

### 2.3 数值与控制台（真实键盘复跑）

| 场景 | 期望 | 实测（结算页） | 额外点击 | 故事顺序 | 控制台 / 页面异常 / 失败请求 / HTTP≥400 |
|---|---|---|---|---|---|
| B 默认（1280 / 1024 / 640 各跑一次） | 62′/1460m/19′/1 | **62′/1460m/19′/1**（3 次一致） | 1 | F1→F3→F6→F5 | **0 / 0 / 0 / 0**（3 次） |
| A 默认（1280） | 75′/1000m/43′/2 | **75′/1000m/43′/2** | 0 | F1→F2→F4→F5 | **0 / 0 / 0 / 0** |
| F4-B 换路（1280） | 76′/1660m/31′/1 | **76′/1660m/31′/1** | 0 | F1→F2→F4→F5 | **0 / 0 / 0 / 0** |

## 3. P1-1 与 F3 净版补丁（`eb47bcf` 已关闭，`94911b6` 未回退）

- `94911b6` 仅改动结算页紧凑样式与 `compactSettlement` class 切换，未改 `public/art/prop-f3-ramp-clear.png`、`level2.ts` 或场景/碰撞逻辑，P1-1 保持关闭：
  - 资产 400×348 RGBA、168,984 B、SHA-256 `213d389c…4027`；F1-B 落点 0 请求，进入 360px 后请求 1 次、**HTTP 200 / image/png**；
  - 清障前显示车堆、不出现补丁；清障后 F3-A 与 F3-B 均显示净版坡道；
  - F3 / F6 两视野在 1x（1280×720）与 0.5x（640×360）下无占位空白块、无接缝亮边（2× 放大边界检查）；
  - 角色走到 `(1704.9,980.4)`（补丁范围内）压在补丁之上（补丁 depth 0.5，角色 depth≈y+0.01）；
  - 拦截补丁请求时降级提示「部分素材加载失败（F3 坡道净版补丁），已切换为简化画面」+重试，清障后回退车堆底图、无空白块，B 默认仍走完 `62/1460/19/1`。
- 证据（`eb47bcf` 补验目录，保持有效）：[eb47bcf-verdict.json](test-evidence/level2-phase2/eb47bcf-verdict.json)、[eb47bcf-patch-visual.json](test-evidence/level2-phase2/eb47bcf-patch-visual.json)、[eb47bcf-fallback.json](test-evidence/level2-phase2/eb47bcf-fallback.json)、[f3-f6-flow.json](test-evidence/level2-phase2/f3-f6-flow.json)；截图：[F3 1x 清障后](test-evidence/level2-phase2/shots/v2-f3-after-1x.jpg)、[F6 1x](test-evidence/level2-phase2/shots/v2-f6-view-1x.jpg)、[F3 0.5x](test-evidence/level2-phase2/shots/v2-f3-after-0.5x.jpg)、[F6 0.5x](test-evidence/level2-phase2/shots/v2-f6-view-0.5x.jpg)、[角色在坡道](test-evidence/level2-phase2/shots/v2-char-on-ramp-1x.jpg)、[降级清障后](test-evidence/level2-phase2/shots/v2-f3-fallback-after.jpg)。
- F3/F6 逻辑在 `eb47bcf` 复核结果保持：清障前封坡不可达（停在 `(1637.5,976.6)`，距 F6 186.5px）、清障后可达、回头不重播不重复计费、F6 处理前不可绕过到 F5、F6→F5 fade 落位 `(1314,498)`（约 811ms）后走通；`94911b6` 未改相关代码。

## 4. 首验历史项（`c3eb002`，本轮未重复）

- 第二关其余组合：F4-B 换路（本轮同时回归 `76/1660/31/1`）、求助组合 1 `72′/1830m/22′/1`、求助组合 2 `52′/0m/43′/4`、B 默认 1024×768（首验）与 A 默认 `75′/1000m/43′/2`。
- 第一关五组：`62/350/47/3`、`41/1500/0/0`、`54/700/32/2`、`41/750/15/2`、`47/600/28/3`。
- 等待卡 `extraMin`：F1-A `+12`、F2-A `+16`、F2-B `+11`、F5-B `+23`、F4-B `+18`、F6-A `+14`；F1-B/F3-B/F6-B 定稿文案与播报逐字一致；F3-A 操作卡 `+6` / 额外点击 1。
- 回归：CG 只播一次、Esc 重开不重播、CG 自动 5096ms、等待卡自动 1499ms、跳过 11ms、计数器暂停、`PANEL_INPUT_GUARD_MS=320` 防误触（2–4ms 早按被拦、repeat 忽略）、F6 道具失败回退第一关 `41/1500/0/0`。
- 明细：[route-summary.json](test-evidence/level2-phase2/route-summary.json)、[regression-results.json](test-evidence/level2-phase2/regression-results.json)、[l2-combo1-help.json](test-evidence/level2-phase2/l2-combo1-help.json)、[l2-combo2-help.json](test-evidence/level2-phase2/l2-combo2-help.json)、[l1-*.json](test-evidence/level2-phase2/)。

## 5. 上一轮 r1 的 5 条 P2 复测（首验结论，`94911b6` 未触及）

| 编号 | 问题 | 结论 | 状态 |
|---|---|---|---|
| P2-1（r1，非本轮 P2-1） | 角色 0.08 后标记环/NPC/标签比例失衡 | 已统一 visualScale≈0.519、labelScale≥0.88，环约 41.5×22.9px、NPC 约 13.5×20.8px、标签最小 12.5px | **已关闭** |
| P2-2（r1） | `cameraPadding.left=480` 左侧突兀空白 | 画布底色 `#FEF4E8` 与背景纸面衔接，无突兀色块 | **已关闭** |
| P2-3（r1） | 文档称 CG「不切掉人物整体」与实测不符 | README / project-state / 注释已改为「保留上身/主障碍，轮椅下轮与底区前景仍部分被裁」 | **已关闭** |
| P2-4（r1） | F2 绕行落点未接线、`placePlayer` 可站失败仅 DEV warn | 仍为 `advance` 无 `landing`，`F2_DETOUR_LANDING` 仅注释；BFS 门控关不可达/开可达 | **仍存在（遗留待接线，非阻塞）** |
| P2-5（r1） | 终点 `triggerRect` / `F5_CLASS_LANDING` 未接线且为孤岛 | `inTriggerRect` 无调用；F5 仍 `finish`；BFS 最近 534.4px 孤岛 | **仍存在（遗留待接线，非阻塞）** |

## 6. 回归项检查

### 6.1 构建与类型

- `94911b6`：`npm run typecheck` exit 0；`npm run build` exit 0（仅既有 chunk >1600kB 提示）。

### 6.2 控制台与网络

- 本轮 5 次运行（B 默认 3 视口 + A 默认 + F4-B）全部 `consoleErrors=0 / pageErrors=0 / requestFailed=0 / httpErrors=0`。
- 首验与 `eb47bcf` 补验的正常路线同样为 0 报错/0 失败请求；主动拦截降级测试的 3 次 `net::ERR_FAILED` 为预期，不计为缺陷。

### 6.3 其他回归（首验/`eb47bcf` 已验，`94911b6` 未改相关代码）

- CG 只播一次与 2560×1440 真实图、F3/F6 CG 新图、安全区 `inset(8% 0px 10%)`；跳过/自动时长/计数器暂停；Esc 关闭重开；320ms 防误触；F5/F6 道具懒加载与 F3 补丁懒加载/缺图降级；P1-1 视觉与层级。证据同目录既有 JSON 与 `shots/`。

## 7. Bug 清单与发布判断（`94911b6`）

- **P0：0 项**
- **P1：0 项**（P1-1 已于 `eb47bcf` 关闭）
- **P2：本轮任务相关 P2-1 已关闭；仅余原 r1 遗留 2 项非阻塞待办**
  - **P2-1（结算页首屏按钮裁切）：已关闭**（`94911b6`）——B 默认 1280×720 / 1024×768 / 640×360 均 `scrollHeight=clientHeight=616`、overflow 0、按钮完整在卡片与舞台内（底距 15 / 12 / 7.5 CSS px），读数为 `62′/1460m/19′/1`；A 默认与 F4-B 未命中紧凑样式、保持原布局无退化。
  - P2-2（原 r1 P2-4）：F2 绕行落点未接线、`placePlayer` 失败仅 DEV warn——**仍存在（非阻塞，未来接线待办）**。
  - P2-3（原 r1 P2-5）：`triggerRect` / `F5_CLASS_LANDING` 未接线孤岛——**仍存在（非阻塞，未来接线待办）**。
- **P3：1 项观察**：沿引导线到 F1/F2 锚点需按 `E` 或再前进一步进入正面扇区才自动弹面板；提示正常，不影响完成。
- 已知待办（不计缺陷）：F3/F6 `sourceIds` 仍 `['待核实']`、来源「部分核实」、无资料来源页；F3 路侧 1–2 辆电动车小道具未绘制；全局无暂停/存档/静音与正式音频；移动端/Safari 真机未验证。

**发布判断：可发布（限本次复验范围）。** 阻塞项 P1-1 已关闭、P2-1 已关闭、P0=0；剩余为原 r1 遗留的未来接线待办与已知非阻塞优化，不影响当前第二关 Phase 2 的两关流程与数值验收。

## 8. 未覆盖 / 已验证边界

- **已验证（`94911b6`）**：桌面 Chrome 157 Headless；真实键盘 B 默认（1280×720、1024×768、640×360）、A 默认（1280×720）、F4-B（1280×720）到结算页；结算布局几何/滚动/按钮可见性（动画结束后测量）；三组数值与故事顺序；控制台/网络；typecheck/build。
- **已验证（`eb47bcf`）**：F3 净版补丁 v2 视觉（1x/0.5x F3/F6 视野、清障前后、2× 放大边界、角色层级、F3-A/F3-B、缺图降级）、F3/F6 专项（封坡/放行/回头/门控/fade）、B/A 默认回归。
- **已验证（`c3eb002` 首验）**：其余第二关组合与 1024×768、第一关五组、等待卡全量文案与入账、CG/暂停/跳过/Esc/防误触、F5/F6 道具回退、r1 5 条 P2。
- **未覆盖**：Safari / WebKit、Firefox、Edge 真机；iOS Safari / Android Chrome 真机、触屏、移动端竖屏/帧率/内存；性能 fps 与长时间挂机；`prefers-reduced-motion` 终验、正式音频；F3 补丁解码失败（非请求失败）分支；对比度终验。
- **测试口径边界**：F1/F2 面板在自动化中于锚点按 `E` 打开；F3/F6 自动触发已实测。结算布局在入场动画结束后（等待 380ms）测量，避免动画缩放干扰。

## 9. 证据清单

全部位于 `docs/test-evidence/level2-phase2/`：

- 本轮 `94911b6`：
  - [94911b6-verdict.json](test-evidence/level2-phase2/94911b6-verdict.json)、[94911b6-settlement-verification.json](test-evidence/level2-phase2/94911b6-settlement-verification.json)、[p2-retest.json](test-evidence/level2-phase2/p2-retest.json)
  - [final-B-1280x720.json](test-evidence/level2-phase2/final-B-1280x720.json)、[final-B-1024x768.json](test-evidence/level2-phase2/final-B-1024x768.json)、[final-B-640x360.json](test-evidence/level2-phase2/final-B-640x360.json)、[final-A-1280x720.json](test-evidence/level2-phase2/final-A-1280x720.json)、[final-F4B-1280x720.json](test-evidence/level2-phase2/final-F4B-1280x720.json)
  - 结算页截图（`shots/`）：`final-B-1280x720-settlement.jpg`、`final-B-1024x768-settlement.jpg`、`final-B-640x360-settlement.jpg`、`final-A-1280x720-settlement.jpg`、`final-F4B-1280x720-settlement.jpg`
- `eb47bcf` 补验证据（保持有效）：[eb47bcf-verdict.json](test-evidence/level2-phase2/eb47bcf-verdict.json)、[eb47bcf-patch-visual.json](test-evidence/level2-phase2/eb47bcf-patch-visual.json)、[eb47bcf-seam-check.json](test-evidence/level2-phase2/eb47bcf-seam-check.json)、[eb47bcf-fallback.json](test-evidence/level2-phase2/eb47bcf-fallback.json)、[eb47bcf-f3b-visual.json](test-evidence/level2-phase2/eb47bcf-f3b-visual.json)、[f3-f6-flow.json](test-evidence/level2-phase2/f3-f6-flow.json) 及 `shots/v2-*.jpg`
- `c3eb002` 首验证据（保留）：`l2-F4B-switch.json`、`l2-combo1-help.json`、`l2-combo2-help.json`、`l2-B-default-1024x768.json`、`l1-*.json`、`regression-results.json`、`p2-misc.json`、`geo-connectivity.json`、`route-summary.json` 及 `shots/` 其余截图
- 仓库改动：仅更新本报告与 `docs/test-evidence/level2-phase2/`；`94911b6` 游戏代码零改动（仅在测试分支合入）。

## 10. 预览地址（新 head `94911b6`）

- **第二关预览（服务保持运行，端口 5173，已按 `94911b6` 重启）**：`http://localhost:5173/?level=2&rev=94911b6`（`http://localhost:5173/?level=2` 等价）
- 第一关对照：`http://localhost:5173/?mode=walkable`

> 试玩提示：B 路线结算页现在首屏完整显示「完成 · 返回标题」，无需滚动；F3 清障后显示正式净版坡道补丁。A 路线与 F4-B 结算页保持原布局。
