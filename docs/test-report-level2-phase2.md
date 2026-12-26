# 第二关 Phase 2（B 路线 F3/F6 与 F4-B 换路）复验报告

- 日期：2026-12-26（含新 head `eb47bcf` 补验）
- 验证对象：**`feat/level2-phase2` @ `eb47bcf`**（在 `c3eb002` 基础上追加提交 `feat: 接入 F3 净版补丁 v2 并关闭占位`，未重写历史）
- 前次首验基线：`c3eb002`（本报告保留首验的数值/等待卡/回归/r1 P2 结论，并明确标注是否在 `eb47bcf` 重跑）
- 本轮测试分支：`test/level2-phase2`（已合入 `eb47bcf`，本地合并提交 `e587019`；**未改任何游戏代码**，仅更新本报告与 `docs/test-evidence/level2-phase2/`）
- 环境：Node `v22.23.4`、Vite `6.4.6`、Chrome `157.0.8103.38`（`/opt/google/chrome/chrome`，Playwright-core `1.52.0`，headless，真实 `keydown/keyup` 键盘事件）、`npm run dev`（`http://localhost:5173`）
- 视口：1280×720（1x）、640×360（0.5x，第二轮补验 F3 补丁）、1024×768（首验 P2-1 记录）
- 本轮补验范围：P1-1（F3 净版补丁 v2 在 F3/F6 的 1x/0.5x 视觉、清障前后、请求/资源、接缝亮边、角色层级、缺图降级）、B 默认与 A 默认回归（含故事顺序与控制台）、F3/F6 专项复核、P2-1 保持记录
- **一句话结论：P1-1 已关闭——新 head `eb47bcf` 下 F3 清障后显示 400×348 正式补丁（请求 200），F3 与 F6 两个视野的 1x/0.5x 均无占位空白块与接缝亮边，清障前不出现、角色在补丁之上、缺图降级正常；B 默认 `62′/1460m/19′/1`、A 默认 `75′/1000m/43′/2` 回归通过且控制台 0 报错，结论：可发布（限本次复验范围；P2-1 结算页按钮裁切仍记录为非阻塞，待前端修复后复验）。**

## 0. 一句话摘要

新 head `eb47bcf` 删除了 `prop-f3-ramp-clear` 的矢量 `shapes` 与 `placeholder: true`，改为按半径 360 懒加载 400×348 的 `prop-f3-ramp-clear.png`（SHA-256 `213d389c…4027`）。独立复验确认：F1-B 落点阶段 0 请求，接近 F3（进入 360px）后请求 1 次、**HTTP 200 / image/png / 168984B**；清障前车堆正常且补丁不显示，清障后（F3-A 与 F3-B）显示净版坡道，F3 视角与走到 F6 后的视角在 1x 与 0.5x 下均无空白块、无规则亮边/硬接缝；角色走到 `(1704.9,980.4)`（补丁范围内）时清晰压在坡道补丁之上；拦截图片请求时降级提示「部分素材加载失败（F3 坡道净版补丁），已切换为简化画面」正常出现、清障后回退车堆底图且 B 默认仍走通 `62/1460/19/1`。新 head 重跑 B 默认与 A 默认：读数、故事顺序、额外点击全部一致，控制台 0 报错、0 页面异常、0 失败请求、0 HTTP≥400；`typecheck`/`build` 通过。P2-1（B 默认结算页首屏按钮被裁约 18px）在 `eb47bcf` 仍复现，保持 P2 记录、不阻塞发布，待前端修复后复验。

## 1. 验证项总表

| 验证项 | 结果 | 关键证据 |
|---|---|---|
| 1. **P1-1 补丁接入**：`prop-f3-ramp-clear.png` 400×348、请求 200、清障前不出现/清障后显示、F3/F6 视角 1x/0.5x 无空白块与接缝亮边 | **通过，P1-1 关闭** | [eb47bcf-patch-visual.json](test-evidence/level2-phase2/eb47bcf-patch-visual.json)、[F3 1x 清障后](test-evidence/level2-phase2/shots/v2-f3-after-1x.jpg)、[F6 1x](test-evidence/level2-phase2/shots/v2-f6-view-1x.jpg)、[F3 0.5x](test-evidence/level2-phase2/shots/v2-f3-after-0.5x.jpg)、[F6 0.5x](test-evidence/level2-phase2/shots/v2-f6-view-0.5x.jpg) |
| 2. 补丁层级：角色走上坡道压在补丁之上 | **通过** | [角色在坡道 1x](test-evidence/level2-phase2/shots/v2-char-on-ramp-1x.jpg)、[角色在坡道 0.5x](test-evidence/level2-phase2/shots/v2-char-on-ramp-0.5x.jpg)、[eb47bcf-patch-visual.json](test-evidence/level2-phase2/eb47bcf-patch-visual.json) |
| 3. F3 缺图降级路径 | **通过** | [eb47bcf-fallback.json](test-evidence/level2-phase2/eb47bcf-fallback.json)、[降级清障后](test-evidence/level2-phase2/shots/v2-f3-fallback-after.jpg) |
| 4. 新 head 回归：B 默认 `62′/1460m/19′/1`、A 默认 `75′/1000m/43′/2`、故事顺序、控制台 | **通过** | [l2-B-default.json](test-evidence/level2-phase2/l2-B-default.json)、[l2-A-default.json](test-evidence/level2-phase2/l2-A-default.json)、[route-summary.json](test-evidence/level2-phase2/route-summary.json) |
| 5. 新 head F3/F6 专项：封坡/放行/回头不重播/fade 落位 | **通过** | [f3-f6-flow.json](test-evidence/level2-phase2/f3-f6-flow.json)、[f6-fade-landing-f5.jpg](test-evidence/level2-phase2/shots/f6-fade-landing-f5.jpg) |
| 6. 首验（c3eb002）其余数值闭合、等待卡与定稿文案、CG/跳过/暂停/Esc/防误触、r1 5 条 P2 | **通过**（`eb47bcf` 仅改 F3 补丁配置/资产/文档，B/A 回归已复核） | 见 §2、§5、§6、§7 |
| 7. P2-1（B 路线结算页首屏按钮被裁） | **仍存在，保持 P2 记录（非阻塞，前端修复中）** | [p2-retest.json](test-evidence/level2-phase2/p2-retest.json)、[B 默认结算](test-evidence/level2-phase2/shots/l2-B-default-settlement.jpg) |
| 8. 构建与类型 | `npm run typecheck`、`npm run build` 在 `eb47bcf` 均 exit 0 | §6.7 |

> 测试口径：Playwright 发送真实键盘事件驱动移动/选择/跳过，只读取 DEV `window.__walkDebug()` 的位置/阶段/计数器做闭环与断言，无瞬移、无状态修改；结算读数取自结算页 DOM。补丁视觉通过清障前后同位置截图、1x/0.5x 视口截图与 2× 放大边界图独立核对。

## 2. 数值闭合（真实键盘到结算页）

### 2.1 新 head `eb47bcf` 重跑（本轮补验）

| 场景 | 组合 | 期望 | 实测（结算页） | 额外点击 | 故事顺序 | 权重前 2 | 控制台/请求 | 结果 |
|---|---|---|---|---|---|---|---|---|
| **B 默认** | F1-B / F3-A / F6-A / F5-B | 62′/1460m/19′/1 | **62′/1460m/19′/1** | **1** | **F1→F3→F6→F5** | F5 37.4、F6 25.2 | 0 / 0 | **通过** |
| **A 默认** | F1-A / F2-A / F4-A / F5-A | 75′/1000m/43′/2 | **75′/1000m/43′/2** | 0 | F1→F2→F4→F5 | F2 27.0、F5 24.0 | 0 / 0 | **通过** |
| 附：F3/F6 专项组合 #1 | F1-B / F3-A / F6-A / F5-A | 61′/740m/34′/2 | **61′/740m/34′/2** | 1 | F1→F3→F6→F5 | — | 0 / 0 | **通过** |

- B 默认到达页：`本次路线：F1 校门 → F3 侧门坡道 → F6 侧门连廊 → F5 教学楼电梯 → 教室门口`；结算标题「这一趟，你用了 62 分钟」、导语「多花了 54 分钟」；视觉 `bikesState=cleared`、`bikesMovedBy=self`、`corridorState=stairs_only`。
- A 默认：F3/F6 未经过，`bikesState=blocked`；结算四卡 `75/1000/43/2`，故事顺序 `F1→F2→F4→F5`。
- 两组均无「权重/排名」UI 残留；`consoleErrors=0 / pageErrors=0 / requestFailed=0 / httpErrors=0`；证据：[l2-B-default.json](test-evidence/level2-phase2/l2-B-default.json)、[l2-A-default.json](test-evidence/level2-phase2/l2-A-default.json)、[B 默认结算](test-evidence/level2-phase2/shots/l2-B-default-settlement.jpg)、[A 默认结算](test-evidence/level2-phase2/shots/l2-A-default-settlement.jpg)。

### 2.2 首验基线 `c3eb002` 的其余闭合（`eb47bcf` 未改数值/文案，未重跑）

| 场景 | 组合 | 期望 | 实测（首验） | 额外点击 | 故事顺序 | 结果 |
|---|---|---|---|---|---|---|
| F4-B 换路 | F1-A / F2-A / F4-B / F5-A | 76′/1660m/31′/1 | **76′/1660m/31′/1** | 0 | F1→F2→F4→F5（F3/F6 skipped） | 通过 |
| 求助组合 1 | F1-A / F2-B / F4-B / F5-B | 72′/1830m/22′/1 | **72′/1830m/22′/1** | 0 | F1→F2→F4→F5 | 通过 |
| 求助组合 2 | F1-B / F3-B / F6-B / F5-A | 52′/0m/43′/4 | **52′/0m/43′/4** | 0 | F1→F3→F6→F5 | 通过 |
| B 默认 1024×768 | F1-B / F3-A / F6-A / F5-B | 62′/1460m/19′/1 | **62′/1460m/19′/1** | 1 | F1→F3→F6→F5 | 通过 |
| 第一关 A 默认 | F1-A/F2-A/F4-A/F5-A | 62′/350m/47′/3 | **62/350/47/3** | 0 | F1→F2→F4→F5 | 通过 |
| 第一关 B 默认 | F1-B/F6-A/F3-A/F5-B | 41′/1500m/0′/0 | **41/1500/0/0** | 1 | F1→F6→F3→F5 | 通过 |
| 第一关 F4-B | F1-A/F2-A/F4-B/F5-A | 54′/700m/32′/2 | **54/700/32/2** | 0 | F1→F2→F4→F5（F3 跳过） | 通过 |
| 第一关组合 1 | F1-A/F2-B/F4-B/F5-B | 41′/750m/15′/2 | **41/750/15/2** | 0 | F1→F2→F4→F5 | 通过 |
| 第一关组合 2 | F1-B/F6-B/F3-B/F5-A | 47′/600m/28′/3 | **47/600/28/3** | 0 | F1→F6→F3→F5 | 通过 |

- 完整明细：[route-summary.json](test-evidence/level2-phase2/route-summary.json)（`head` 字段区分 `eb47bcf` 与 `c3eb002`）、首验各路线 JSON 同目录。

## 3. P1-1 补验：F3 净版补丁 v2 与清障后视觉

### 3.1 资产与加载（`feat/level2-phase2` @ `eb47bcf`）

- `public/art/prop-f3-ramp-clear.png`：**400×348、RGBA（直通 alpha，四边 28px 羽化已烘焙）、168,984 B、SHA-256 `213d389c5aa78862f621633860b7c6e8f28efee44012ba97cbbaef98a4304027`**。
- `src/walkable/levels/level2.ts`：删除 `prop-f3-ramp-clear` 的矢量 `shapes`，移除 `lazyImage.placeholder: true`；保留位置 `(1760,954)`、中心锚点 `(200,174)` ↔ 左上角 `(1560,780)`、`depth=0.5`、`scale=1`、懒加载半径 `360`；初始 `visible:false`，仅 F3-A/B 的 `setPropVisible` 在清障时显示；失败保持 `view.failed` 隐藏回退车堆。
- 真实键盘 B 路线实测请求：
  - F1-B 落点 `(1400,1230)`（距补丁中心约 455.6px，>360）：`prop-f3-ramp-clear` **0 请求**；
  - 接近 F3 进入 360px 内后：请求 **1 次**，`HTTP 200 / image/png / 168984 B`（1x 与 0.5x 各复跑一致，整段流程不再重复请求）；
  - 清障前虽然图片已预载，但道具容器保持隐藏，屏幕仍是车堆原图；清障后同一位置（F3 锚点）截图才显示净版坡道。
- 证据：[eb47bcf-patch-visual.json](test-evidence/level2-phase2/eb47bcf-patch-visual.json)。

### 3.2 清障前后与 1x / 0.5x 视野对照

| 视野 / 缩放 | 清障前（车堆、补丁不出现） | 清障后（正式净版补丁） | 结论 |
|---|---|---|---|
| F3，1280×720（1x） | [v2-f3-before-1x.jpg](test-evidence/level2-phase2/shots/v2-f3-before-1x.jpg)：车堆完整、无补丁 | [v2-f3-after-1x.jpg](test-evidence/level2-phase2/shots/v2-f3-after-1x.jpg)：坡道地砖/盲道/扶手/侧墙连续，无空白块、无规则亮边 | **通过** |
| F3，640×360（0.5x） | [v2-f3-before-0.5x.jpg](test-evidence/level2-phase2/shots/v2-f3-before-0.5x.jpg)：车堆完整、无补丁 | [v2-f3-after-0.5x.jpg](test-evidence/level2-phase2/shots/v2-f3-after-0.5x.jpg)：同 1x，无空白块/接缝亮边 | **通过** |
| F6 视角，1280×720（1x） | （F3 清障前物理上不可达 F6；清障前已在 F3 确认车堆） | [v2-f6-view-1x.jpg](test-evidence/level2-phase2/shots/v2-f6-view-1x.jpg)：补丁作为坡道上行段自然衔接，原大面积空白补丁消失，无亮边 | **通过** |
| F6 视角，640×360（0.5x） | 同上 | [v2-f6-view-0.5x.jpg](test-evidence/level2-phase2/shots/v2-f6-view-0.5x.jpg)：无空白块/接缝亮边 | **通过** |

- 边界放大检查（2× 最近邻）：[F3 1x 边界](test-evidence/level2-phase2/shots/v2-crop-f3-after-1x.jpg)、[F3 0.5x 边界](test-evidence/level2-phase2/shots/v2-crop-f3-after-0.5x.jpg)、[F6 1x 边界](test-evidence/level2-phase2/shots/v2-crop-f6-1x.jpg)。扶手/地砖/墙体在接缝处连续，未见规则亮线、半透明亮边或残留空白块。
- 辅助像素检查：[eb47bcf-seam-check.json](test-evidence/level2-phase2/eb47bcf-seam-check.json) 记录补丁四边内外 luma 差（中位数约 3–9；高 p95 来自跨边界的栏杆/阴影真实结构，不是连续亮边）——仅作辅助，结论以 1x/0.5x 与 2× 放大图人工核对为准。
- F3-B 清障同样显示正式补丁：`bikesMovedBy=staff`、请求 200、无降级提示（[v2-f3-after-f3b-1x.jpg](test-evidence/level2-phase2/shots/v2-f3-after-f3b-1x.jpg)、[eb47bcf-f3b-visual.json](test-evidence/level2-phase2/eb47bcf-f3b-visual.json)）。

### 3.3 补丁层级：角色走上坡道不被遮挡

- 清障后真实键盘走到 `(1704.9,980.4)`（位于补丁世界范围 `x=1560..1960, y=780..1128` 内部）截图：角色完整显示在坡道补丁之上，未被补丁或栏杆遮挡（[1x](test-evidence/level2-phase2/shots/v2-char-on-ramp-1x.jpg)、[0.5x](test-evidence/level2-phase2/shots/v2-char-on-ramp-0.5x.jpg)）。
- 层级口径一致：补丁 `depth=0.5`，角色 `depth = y + 0.01`（此处约 980.4）；之后走到 F6 锚点 `(1600.3,795.3)` 也压在补丁/场景之上（[F6 1x](test-evidence/level2-phase2/shots/v2-f6-view-1x.jpg)）。证据：[eb47bcf-patch-visual.json](test-evidence/level2-phase2/eb47bcf-patch-visual.json)。

### 3.4 缺图降级路径（仍正常）

- 拦截 `**/prop-f3-ramp-clear.png`（`route.abort('failed')`）后重走 B 默认：
  - F1-B 落点阶段（距补丁 >360px）降级条尚未出现（`hidden=true`）；
  - 进入 F3 半径请求被拦截（3 次 `net::ERR_FAILED`，Phaser 加载重试），`#walk-degrade` 显示 **「部分素材加载失败（F3 坡道净版补丁），已切换为简化画面」**，「重试」按钮可见；
  - 清障前/清障后截图均显示车堆底图，清障后**没有空白块/占位**（道具 `failed` 保持隐藏，`setPropVisible(true)` 不会把失败道具重新显示）；
  - 继续走完 F6-A→F5-B，仍到达结算 **62′/1460m/19′/1**、额外点击 1、故事顺序 `F1→F3→F6→F5`；降级提示保持到结算；`pageErrors=0 / httpErrors=0`，仅 3 次主动拦截导致的 `net::ERR_FAILED`（预期）。
- 证据：[eb47bcf-fallback.json](test-evidence/level2-phase2/eb47bcf-fallback.json)、[降级清障前](test-evidence/level2-phase2/shots/v2-f3-fallback-before.jpg)、[降级清障后](test-evidence/level2-phase2/shots/v2-f3-fallback-after.jpg)、[降级结算](test-evidence/level2-phase2/shots/v2-f3-fallback-settlement.jpg)。

### 3.5 P1-1 定性

**P1-1 已关闭。** `eb47bcf` 已用正式净版补丁替换矢量占位：请求 200、清障前车堆/清障后净版坡道正确，F3 与 F6 两视野在 1x/0.5x 下均无占位空白块与接缝亮边，角色走上坡道压在补丁之上，缺图降级提示与回退均正常。首验中「纯色圆角占位明显穿帮」的阻塞项消除。

## 4. F3 清障逻辑与 F6 门控 / fade（`eb47bcf` 复核）

- **F3 清障前封坡**：真实键盘沿 F6 引导方向尝试，停在 `(1637.5,976.6)` 一带，距 F6 锚点 186.5px，无法通过坡口；清障后沿引导线可走到 F6（B 默认及专项均通过）；BFS 复核清障前不可达 / 清障后可达（[geo-connectivity.json](test-evidence/level2-phase2/geo-connectivity.json)）。
- **F3 回头不重播不重复计费**：清障后从锚点走到 `(1610,1148)` 再走回 F3 锚点静置 1.1s：`phase=playing`、面板/CG 隐藏、计数器保持 `25/180/10/1`、`cgPlayed=['F1','F3']`、`pointPhase.F3=resolved`；面板 `Esc` 后重开不重播 CG。证据：[f3-f6-flow.json](test-evidence/level2-phase2/f3-f6-flow.json)、[回头画面](test-evidence/level2-phase2/shots/f3-backtrack.jpg)。
- **F6 门控**：F6 处理前 `Esc` 关闭面板后尝试穿过台阶/侧门，全部被拦，最终停在 `(1413.4,770.4)`（距 F5 268.5px），`activePoint` 仍为 F6；BFS F6→F5 不可达（最近 253.1px），台阶/侧门 blocker 中心不可站（[F6 封路画面](test-evidence/level2-phase2/shots/f6-gated-before-resolve.jpg)、[geo-connectivity.json](test-evidence/level2-phase2/geo-connectivity.json)）。
- **F6→F5 fade 落位**：F6-A 等待卡后 fade 实测 **811ms** 恢复 `playing`，落位精确 `(1314,498)`（`F4_LOBBY_LANDING`），`canStand=true`、`activePoint=F5`；`corridorState` 仍 `stairs_only`、F6 台阶/侧门仍不可站；继续真实键盘走到 F5 并完成（[fade 落位画面](test-evidence/level2-phase2/shots/f6-fade-landing-f5.jpg)）。
- 本专项附跑组合 `F1-B/F3-A/F6-A/F5-A`：`61′/740m/34′/2`、额外点击 1，与规格闭合表 #1 一致；控制台 0 报错。

## 5. 等待卡与定稿文案（首验 c3eb002 已验；`eb47bcf` B/A 回归复核一致）

| 选项 | 卡面行程文案 | 实际 timeMin 增量 | 结果 |
|---|---|---|---|
| F1-A（默认卡） | `行程 +12 分钟（含额外步行 10 分钟）`（等待约 1–3′，按 2′ 计） | +12 | 通过 |
| F2-A（默认卡） | `行程 +16 分钟（含额外步行 12 分钟）`（等待约 2–6′，按 4′ 计） | +16 | 通过 |
| F2-B（默认卡） | `行程 +11 分钟（含额外步行 1 分钟） / 求助 +1`（等待约 7–15′，按 10′ 计） | +11 | 通过 |
| F5-B（默认卡） | `行程 +23 分钟（含额外步行 16 分钟）`（等待约 5–10′，按 7′ 计） | +23 | 通过 |
| F4-B（默认卡） | `行程 +18 分钟（含额外步行 15 分钟）`（等待约 2–4′，按 3′ 计） | +18 | 通过 |
| F6-A（默认卡） | `行程 +14 分钟（含额外步行 12 分钟）`（等待约 1–4′，按 2′ 计） | +14 | 通过 |
| F1-B（定稿覆盖） | `等待保安约 7–15 分钟（本趟按 10 分钟计）` / `本趟按 10 分钟计（门槛慢行 1 分钟）/ 求助 +1 · 请保安开侧门`；播报含「行程加 11 分钟」 | +11 | 通过 |
| F3-B（定稿覆盖） | `等待保安 / 楼管约 3–7 分钟（本趟按 5 分钟计）` / `本趟按 5 分钟计 / 求助 +1 · 请保安 / 楼管挪车` | +5 | 通过 |
| F6-B（定稿覆盖） | `等待同学帮忙约 4–8 分钟（本趟按 6 分钟计）` / `本趟按 6 分钟计 / 求助 +1 · 请同学抬过连廊` | +6 | 通过 |
| F3-A（操作卡，无进度条） | `额外点击 1 次 · 行程 +6 分钟 / 折返 180 米`，`额外点击 +1` | +6（额外点击 +1） | 通过 |

- F1-B / F3-B / F6-B 的 `kicker / title / sub / button / foot / showBar / announce / missionDetail` 均与规格 6.4 / 6.6 逐字一致；`eb47bcf` 的 B 默认与 F3/F6 专项重跑再次命中相同卡片与入账；A 默认重跑 F1-A/F2-A/F4-A/F5-A 等待卡与入账一致。
- 证据：[l2-B-default.json](test-evidence/level2-phase2/l2-B-default.json)、[l2-A-default.json](test-evidence/level2-phase2/l2-A-default.json)、[l2-combo1-help.json](test-evidence/level2-phase2/l2-combo1-help.json)、[l2-combo2-help.json](test-evidence/level2-phase2/l2-combo2-help.json)；截图：[F1-A 等待卡](test-evidence/level2-phase2/shots/reg-wait-F1A.jpg)、[F6-A](test-evidence/level2-phase2/shots/l2-B-default-wait-F6.jpg)、[F5-B](test-evidence/level2-phase2/shots/l2-B-default-wait-F5.jpg)、[F3-A 操作卡](test-evidence/level2-phase2/shots/l2-B-default-action-F3.jpg)。

## 6. 回归项检查

### 6.1 CG 只播一次与资产

- 第二关访问到的 CG（F1/F2/F3/F4/F5/F6）均为 2560×1440 真实图，F3/F6 新 CG 正常加载，`imgClip = inset(8% 0px 10%)`、`.wcg.is-safe-frame` 生效（`eb47bcf` 侧重跑 B/A 时复核：[l2-B-default.json](test-evidence/level2-phase2/l2-B-default.json)、[l2-A-default.json](test-evidence/level2-phase2/l2-A-default.json)）。
- F1/F3 均实测「CG → 面板 → Esc 关闭 → E 重开」不重播 CG、`cgPlayed` 仍只 1 条；F3 清障后走远再回锚点不触发 CG/面板；`eb47bcf` 的 F3/F6 专项复核一致。

### 6.2 跳过、自动时长与计数器暂停

- 首验实测：F1 CG 自动 **5096ms**（4–6s），采样 700ms 计数器不变、`.wcg-pause` 可见；F1-A 等待卡自动 **1499ms**（1.2–1.8s），采样 650ms 计数器不变、HUD `.is-paused` 与暂停徽标可见；F2 CG 按 `Space` **11ms** 切面板。证据：[regression-results.json](test-evidence/level2-phase2/regression-results.json)。
- `eb47bcf` 的 F3-A 操作卡与各等待卡仍暂停计数器、按空格正常入账（B/A 默认与专项 JSON）。

### 6.3 Esc 关闭后重开

- F1 / F3 / F6 面板 `Esc` 关闭后静置 0.75–1.5s 不自动重开，按 `E` 重开不重播 CG；`eb47bcf` 的 F3/F6 专项再次通过（[f3-f6-flow.json](test-evidence/level2-phase2/f3-f6-flow.json)）。

### 6.4 `PANEL_INPUT_GUARD_MS` 防误触

- 面板出现后 2–4ms 立即按 `Digit1` 被 320ms 保护拦截（仍 `panel`、`f1Choice=null`），过 380ms 后正常选择；`repeat:true` 事件被忽略；代码核对 `e.repeat` 过滤未变。证据：[regression-results.json](test-evidence/level2-phase2/regression-results.json)。

### 6.5 懒加载失败回退

- 首验拦截第一关 `prop-f6-overpass-stairs.png`：显示「部分素材加载失败（天桥台阶），已切换为简化画面」，回退矢量并可走完第一关 B 默认 `41/1500/0/0`；本轮新 head 补验拦截 `prop-f3-ramp-clear.png`：显示「部分素材加载失败（F3 坡道净版补丁），已切换为简化画面」+重试，清障后回退车堆底图、无空白块，仍走完第二关 B 默认 `62/1460/19/1`（详见 §3.4，[eb47bcf-fallback.json](test-evidence/level2-phase2/eb47bcf-fallback.json)）。
- 正常路线：F3 补丁在 360px 懒加载、请求 200；F5/F6 道具 300px 懒加载；均无降级误报。

### 6.6 控制台、请求与网络

- `eb47bcf` 正常路线运行（B 默认、A 默认、F3/F6 专项、1x/0.5x 补丁验证、F3-B 验证）全部 `consoleErrors=0 / pageErrors=0 / requestFailed=0 / httpErrors=0`；补丁请求为 200。
- 首验 c3eb002 的其余正常路线同为 0 报错/0 失败请求。
- 主动拦截降级测试中的 3 次 `net::ERR_FAILED` 为预期，不计为正常路径缺陷。

### 6.7 构建与类型

- `eb47bcf`：`npm run typecheck` exit 0；`npm run build` exit 0（仅既有 chunk >1600kB 提示）。

## 7. 上一轮 r1 的 5 条 P2 复测（首验结论，`eb47bcf` 未改动这些区域）

| 编号 | 上一轮问题 | 复测结论 | 状态 |
|---|---|---|---|
| P2-1 | 角色 0.08 后标记环/NPC/标签比例失衡 | 已统一 `visualScale≈0.519`、`labelScale=max(visualScale,0.88)`；环约 41.5×22.9px、NPC 约 13.5×20.8px、标签最小 12.5px，与 78.7px 角色比例协调 | **已关闭** |
| P2-2 | `cameraPadding.left=480` 左侧突兀纯色空白 | 画布底色 `#FEF4E8`（实测 `rgb(254,244,232)`）与背景纸面衔接；留边仍在但视觉自然 | **已关闭** |
| P2-3 | 文档称 CG「不切掉人物整体」与实测不符 | README / project-state / 注释均已改为「保留人物上身/主障碍，轮椅下轮与底区前景仍部分被裁」 | **已关闭** |
| P2-4 | F2 绕行落点未接线、`placePlayer` 可站失败仅 DEV 警告 | 仍为 `advance` 无 `landing`，`F2_DETOUR_LANDING` 仅注释；正式环境静默保持原位；BFS 门控关不可达/开可达 | **仍存在（非阻塞，待接线）** |
| P2-5 | 终点 `triggerRect` 与 `F5_CLASS_LANDING` 未接线且为孤岛 | `inTriggerRect` 无调用；F5 仍 `finish`；BFS 最近 534.4px（855 可站格孤岛） | **仍存在（非阻塞，待接线）** |

## 8. Bug 清单与阻塞判断（`eb47bcf`）

- **P0：0 项**
- **P1：0 项**
- **P2：3 项（1 项任务相关 + 2 项上一轮遗留）**
- **P3：1 项观察**

| 编号 | 级别 | 问题 | 复现步骤 / 证据 | 影响 | 是否阻塞发布 |
|---|---|---|---|---|---|
| P1-1 | **已关闭** | 原：F3 清障后矢量占位大面积明显穿帮 | 已在 `eb47bcf` 接入 `prop-f3-ramp-clear.png` v2；见 §3、[eb47bcf-verdict.json](test-evidence/level2-phase2/eb47bcf-verdict.json) | 原阻塞项消除；F3/F6 1x/0.5x 无空白块/亮边，缺图降级正常 | **不阻塞（已关闭）** |
| P2-1 | P2 | **B 路线结算页首屏按钮被裁、卡片需纵向滚动 39px**：`eb47bcf` 1280×720 下按钮底部被卡片下沿裁约 18px（B 默认；A 默认按钮完整在卡片内）；首验 1024×768 裁约 14.4 CSS px（≈18 逻辑 px）；`.wsettle-card` 可滚动、按钮有焦点、回车可触发 | B 默认跑到结算页；[B 默认结算](test-evidence/level2-phase2/shots/l2-B-default-settlement.jpg)、[p2-retest.json](test-evidence/level2-phase2/p2-retest.json) `settlement_layout`（`eb47bcf` 仍复现） | 鼠标用户首屏看到按钮截断，需滚动或按回车；不影响数值与完成 | **否**（保持记录；前端修复中，修完后复验） |
| P2-2（原 r1 P2-4） | P2 | F2 转场无 `landing`、`F2_DETOUR_LANDING` 未接线；`placePlayer` 失败仅 DEV warn | [p2-retest.json](test-evidence/level2-phase2/p2-retest.json)、[geo-connectivity.json](test-evidence/level2-phase2/geo-connectivity.json) | 当前无用户可见问题；未来接线风险 | 否（遗留待办） |
| P2-3（原 r1 P2-5） | P2 | 终点 `triggerRect` / `F5_CLASS_LANDING` 未消费且为孤岛 | [p2-retest.json](test-evidence/level2-phase2/p2-retest.json)、[geo-connectivity.json](test-evidence/level2-phase2/geo-connectivity.json) | 当前用 finish 过场无影响 | 否（遗留待办） |
| P3-1（观察） | P3 | 沿引导线到 F1/F2 锚点后需按 `E` 或再前进一步进入正面扇区才自动弹面板；提示正常 | 各路线 `timeline`；F3/F6 自动触发正常 | 轻微引导体验差异 | 否 |

已知待办（不计缺陷）：F3/F6 `sourceIds` 仍 `['待核实']`、来源「部分核实」、无资料来源页；F3 路侧留 1–2 辆电动车小道具未绘制；全局无暂停/存档/静音与正式音频；移动端/Safari 真机未验证。

## 9. 未覆盖 / 已验证边界

- **已验证（`eb47bcf`）**：桌面 Chrome 157 Headless；1280×720（1x）与 640×360（0.5x）下 F3 清障前后、角色坡道层级、F6 视角补丁；F3-A 与 F3-B 清障后视觉；缺图降级全流程；B 默认 `62/1460/19/1` 与 A 默认 `75/1000/43/2`；F3/F6 专项（封坡、放行、回头、门控、fade 落位、组合 #1）；typecheck/build；正常路径控制台/网络。
- **首验已覆盖（`c3eb002`，本轮未重复）**：其余第二关组合（F4-B、求助组合 1/2、1024×768）、第一关五组、等待卡全量逐字核对、CG 自动/暂停/跳过、绕过/防误触、r1 5 条 P2、F5/F6 道具失败回退、出生点留边/缩放复测。
- **未覆盖**：Safari / WebKit、Firefox、Edge 真机；iOS Safari / Android Chrome 真机、触屏、移动端竖屏/帧率/内存；性能 fps 与长时间挂机；`prefers-reduced-motion` 终验、正式音频；F3 补丁**解码失败**（非请求失败）分支；补丁在真机高分屏/缩放下的亚像素表现；对比度终验。
- **测试口径边界**：F1/F2 面板在本自动化中于锚点按 `E` 打开（见 P3-1）；F3/F6 自动触发已实测。补丁接缝以 1x/0.5x 截图与 2× 放大人工核对为主，luma 差仅辅助。

## 10. 证据清单

全部位于 `docs/test-evidence/level2-phase2/`：

- 新 head `eb47bcf` 补验：
  - [eb47bcf-verdict.json](test-evidence/level2-phase2/eb47bcf-verdict.json)、[eb47bcf-patch-visual.json](test-evidence/level2-phase2/eb47bcf-patch-visual.json)、[eb47bcf-seam-check.json](test-evidence/level2-phase2/eb47bcf-seam-check.json)、[eb47bcf-fallback.json](test-evidence/level2-phase2/eb47bcf-fallback.json)、[eb47bcf-f3b-visual.json](test-evidence/level2-phase2/eb47bcf-f3b-visual.json)
  - 更新后的路线/流程：[l2-B-default.json](test-evidence/level2-phase2/l2-B-default.json)、[l2-A-default.json](test-evidence/level2-phase2/l2-A-default.json)、[f3-f6-flow.json](test-evidence/level2-phase2/f3-f6-flow.json)、[route-summary.json](test-evidence/level2-phase2/route-summary.json)、[p2-retest.json](test-evidence/level2-phase2/p2-retest.json)
  - 新截图（`shots/`）：`v2-f3-before-1x.jpg`、`v2-f3-after-1x.jpg`、`v2-f3-before-0.5x.jpg`、`v2-f3-after-0.5x.jpg`、`v2-f6-view-1x.jpg`、`v2-f6-view-0.5x.jpg`、`v2-char-on-ramp-1x.jpg`、`v2-char-on-ramp-0.5x.jpg`、`v2-f3-after-f3b-1x.jpg`、`v2-crop-f3-after-1x.jpg`、`v2-crop-f3-after-0.5x.jpg`、`v2-crop-f6-1x.jpg`、`v2-f3-fallback-before.jpg`、`v2-f3-fallback-after.jpg`、`v2-f3-fallback-settlement.jpg`
  - 同步刷新：`shots/f3-before-clear.jpg`、`f3-after-clear.jpg`、`f3-blocked-before-clear.jpg`、`f3-backtrack.jpg`、`f6-panel.jpg`、`f6-gated-before-resolve.jpg`、`f6-fade-landing-f5.jpg`、`l2-B-default-*.jpg`、`l2-A-default-*.jpg`（均为 `eb47bcf` 实拍）
- 首验 `c3eb002` 既有证据（保留）：`l2-F4B-switch.json`、`l2-combo1-help.json`、`l2-combo2-help.json`、`l2-B-default-1024x768.json`、`l1-*.json`、`regression-results.json`、`p2-misc.json`、`geo-connectivity.json` 及 `shots/` 中其余首验截图。
- 包装核对：`public/art/prop-f3-ramp-clear.png`（400×348，168,984 B，SHA-256 `213d389c…4027`）；`feat/level2-phase2` 提交历史保持 `c3eb002 → eb47bcf` 追加，未改写。
- 仓库改动：仅更新本报告与 `docs/test-evidence/level2-phase2/`；游戏代码零改动。

## 11. 预览地址（新 head `eb47bcf`）

- **第二关预览（服务保持运行，端口 5173，已按新 head 重启）**：`http://localhost:5173/?level=2&rev=eb47bcf`（`http://localhost:5173/?level=2` 等价）
- 第一关对照：`http://localhost:5173/?mode=walkable`

> 试玩提示：B 路线清障后即可看到新接入的净版坡道补丁（1x/0.5x 均正常）；P2-1 的 B 路线结算页首屏按钮裁切仍在，滚动或按回车可继续，不影响流程完成。
