# 第二关 Phase 2（B 路线 F3/F6 与 F4-B 换路）独立复验报告

- 日期：2026-12-26
- 验证对象：分支 `feat/level2-phase2`，提交 `c3eb002`（父提交 `adb04e3`）
- 本轮测试分支：`test/level2-phase2`（从 `c3eb002` 切出，**未改任何游戏源码**，仅新增本报告与 `docs/test-evidence/level2-phase2/`）
- 环境：Node `v22.23.4`、Vite `6.4.6`、Chrome `157.0.8103.38`（`/opt/google/chrome/chrome`，Playwright-core `1.52.0`，headless，真实 `keydown/keyup` 键盘事件）、`npm run dev`（`http://localhost:5173`）
- 视口：1280×720（主）、1024×768（第二关 B 默认复跑；4:3 下舞台等比缩放为 1024×576 居中）
- 验证范围：第二关 B 默认 / F4-B 换路 / 求助组合 1 / 求助组合 2 / A 默认回归；第一关五组回归；F3 清障与占位视觉；F6 门控与 F6→F5 fade；等待卡 `extraMin` 与 F1-B/F3-B/F6-B 定稿文案；CG/跳过/暂停/Esc/防误触/懒加载回退/控制台；上一轮 r1 的 5 条 P2 复测
- **一句话结论：有条件发布——功能、数值、核心回归全部通过且 P0=0，但 F3 清障后矢量占位在 F3 与 F6 视野都明显穿帮（P1-1，阻塞公开发布），替换 `prop-f3-ramp-clear.png` 或临时隐藏/缩小占位后即可发布；B 路线结算页首屏按钮被裁切（P2-1）建议同批修复。**

## 0. 一句话摘要

两关 10 组真实键盘路线全部跑到结算页且读数与规格逐项一致（第二关 B 默认 `62′/1460m/19′/1`、额外点击 1、故事顺序 `F1→F3→F6→F5`；F4-B `76′/1660m/31′/1`；求助组合 1 `72′/1830m/22′/1`；求助组合 2 `52′/0m/43′/4`；A 默认 `75′/1000m/43′/2`；第一关五组 `62/350/47/3`、`41/1500/0/0`、`54/700/32/2`、`41/750/15/2`、`47/600/28/3`），正常路线全程控制台 0 报错、0 失败请求。F3 清障前封坡、清障后放行、回头不重播不重复计费全部通过；但清障后 400×348 的纯色圆角占位在 F3 与 F6 视角都形成大块空白补丁，**明显穿帮**，且无降级提示误报、无图片请求。F6 处理前无法绕过到 F5，处理后 fade 准确落位 `(1314,498)` 并继续走到 F5，无卡死/穿墙。等待卡 9 张（含 3 张定稿覆盖）文案与入账分钟一致。上一轮 5 条 P2 中 3 条已关闭、2 条仍为未接线待办。

## 1. 验证项总表

| 验证项 | 结果 | 关键证据 |
|---|---|---|
| 1. 第二关 5 组数值闭合（真实键盘到结算页） | **通过** | [route-summary.json](test-evidence/level2-phase2/route-summary.json)、[l2-B-default.json](test-evidence/level2-phase2/l2-B-default.json)、[B 默认结算](test-evidence/level2-phase2/shots/l2-B-default-settlement.jpg) |
| 2. 第一关 5 组闭合回归（真实键盘到结算页） | **通过** | [route-summary.json](test-evidence/level2-phase2/route-summary.json)、[l1-B-default.json](test-evidence/level2-phase2/l1-B-default.json) |
| 3. F3 清障前封坡 / 清障后放行 / 回头不重播不重复计费 | **通过** | [f3-f6-flow.json](test-evidence/level2-phase2/f3-f6-flow.json)、[geo-connectivity.json](test-evidence/level2-phase2/geo-connectivity.json) |
| 4. F3 清障后视觉（矢量占位、降级误报） | **明显穿帮（P1-1）；无降级误报** | [清障后 F3](test-evidence/level2-phase2/shots/f3-after-clear.jpg)、[F6 面板视角同占位](test-evidence/level2-phase2/shots/f6-panel.jpg) |
| 5. F6 门控 + F6→F5 fade 落位，不卡死/不穿墙 | **通过** | [f3-f6-flow.json](test-evidence/level2-phase2/f3-f6-flow.json)、[fade 落位](test-evidence/level2-phase2/shots/f6-fade-landing-f5.jpg) |
| 6. 等待卡 `extraMin`（7 项）与 F1-B/F3-B/F6-B 定稿文案 | **通过** | 见 §5；[l2-combo1-help.json](test-evidence/level2-phase2/l2-combo1-help.json)、[l2-combo2-help.json](test-evidence/level2-phase2/l2-combo2-help.json) |
| 7. 回归：CG 只播一次 / 跳过 / 计数器暂停 / Esc 重开 / 320ms 防误触 | **通过** | [regression-results.json](test-evidence/level2-phase2/regression-results.json) |
| 8. 回归：懒加载失败回退 + F3 占位不误报降级 | **通过** | [regression-results.json](test-evidence/level2-phase2/regression-results.json)、[lazy-fallback-f6.jpg](test-evidence/level2-phase2/shots/lazy-fallback-f6.jpg) |
| 9. 正常路线控制台 0 报错、0 失败请求、0 HTTP≥400 | **通过**（全部正常路线运行） | [route-summary.json](test-evidence/level2-phase2/route-summary.json) |
| 10. 上一轮 5 条 P2 复测 | P2-1/P2-2/P2-3 **已关闭**；P2-4/P2-5 **仍存在**（非阻塞） | [p2-retest.json](test-evidence/level2-phase2/p2-retest.json) |
| 11. 构建与类型检查 | `npm run typecheck`、`npm run build` 均 exit 0 | 终端结果（见 §6.7） |
| 12. 浏览器矩阵 | 桌面 Chrome 157（1280×720、1024×768）已测；Safari/Firefox/Edge/移动端**未覆盖** | 见 §9 |

> 测试口径：自动化用 Playwright 发送真实键盘 `keydown/keyup`（方向键/WASD 移动、`Enter` 开始、`1/2` 或 `E/Space/Esc` 交互与跳过），只读取 DEV 环境 `window.__walkDebug()` 的位置/阶段/计数器用于闭环转向与断言，**不调用任何状态修改接口、不瞬移**；结算读数全部取自结算页 DOM 与断言，不只看代码或配置。

## 2. 数值闭合（真实键盘到结算页）

10 组路线（另加第二关 B 默认 1024×768 复跑与 F3/F6 专项组合 1）全部在 `/?level=2` 或 `/?mode=walkable` 下从开场说明按 `Enter` 出发、真实键盘走到 F5 抵达页→结算页，读取页面四张统计卡、故事顺序、额外点击数与结算页 HUD。

### 2.1 第二关 Phase 2（5 组 + 附跑）

| 场景 | 组合 | 期望 | 实测（结算页） | 额外点击 | 故事顺序 | 权重前 2（仅内部） | 结果 |
|---|---|---|---|---|---|---|---|
| B 默认 | F1-B / F3-A / F6-A / F5-B | 62′/1460m/19′/1 | **62′/1460m/19′/1** | **1** | **F1→F3→F6→F5** | F5 37.4、F6 25.2 | 通过 |
| F4-B 换路 | F1-A / F2-A / F4-B / F5-A | 76′/1660m/31′/1 | **76′/1660m/31′/1** | 0 | F1→F2→F4→F5（F3/F6 跳过） | F4 31.2、F2 27.0 | 通过 |
| 求助组合 1 | F1-A / F2-B / F4-B / F5-B | 72′/1830m/22′/1 | **72′/1830m/22′/1** | 0 | F1→F2→F4→F5 | F5 37.4、F4 31.2 | 通过 |
| 求助组合 2 | F1-B / F3-B / F6-B / F5-A | 52′/0m/43′/4 | **52′/0m/43′/4** | 0 | F1→F3→F6→F5 | F5 24.0、F1 13.0 | 通过 |
| A 默认（回归） | F1-A / F2-A / F4-A / F5-A | 75′/1000m/43′/2 | **75′/1000m/43′/2** | 0 | F1→F2→F4→F5 | F2 27.0、F5 24.0 | 通过 |
| B 默认 1024×768 | F1-B / F3-A / F6-A / F5-B | 62′/1460m/19′/1 | **62′/1460m/19′/1** | 1 | F1→F3→F6→F5 | 一致 | 通过 |
| 附：B 组合 #1（F3/F6 专项） | F1-B / F3-A / F6-A / F5-A | 61′/740m/34′/2 | **61′/740m/34′/2** | 1 | F1→F3→F6→F5 | — | 通过 |

- B 默认到达页路线文案：`本次路线：F1 校门 → F3 侧门坡道 → F6 侧门连廊 → F5 教学楼电梯 → 教室门口`，结算标题「这一趟，你用了 62 分钟」、导语「多花了 54 分钟」。
- F4-B 结算故事顺序 `F1→F2→F4→F5`，`pointPhase.F3/F6 = skipped`，路线步骤条第 3 步显示 `F4 换侧门`；不补算 F3/F6，`bikesState` 保持 `blocked`。
- 视觉状态：B 默认 F3-A 后 `bikesState=cleared`、`bikesMovedBy=self`；求助组合 2 F3-B 后 `bikesMovedBy=staff`；所有路线 `corridorState=stairs_only` 始终保持；A 路线 `bikesState=blocked`。
- 正常路线控制台：**全部正常路线运行（第二关 5 组标准组合 + 1024×768 复跑 + F3/F6 专项 + 等待卡复跑等共 12 次；第一关 5 次）全部 `consoleErrors=0 / pageErrors=0 / requestFailed=0 / httpErrors=0`**。

### 2.2 第一关五组回归（真实键盘）

| 组合 | 期望 | 实测（结算页） | 额外点击 | 故事顺序 | 结果 |
|---|---|---|---|---|---|
| A 默认 F1-A/F2-A/F4-A/F5-A（`/` 或 `?mode=walkable`） | 62′/350m/47′/3 | **62/350/47/3** | 0 | F1→F2→F4→F5 | 通过 |
| B 默认 F1-B/F6-A/F3-A/F5-B（`?mode=walkable`） | 41′/1500m/0′/0 | **41/1500/0/0** | **1** | F1→F6→F3→F5 | 通过 |
| F4-B 换路 F1-A/F2-A/F4-B/F5-A | 54′/700m/32′/2 | **54/700/32/2** | 0 | F1→F2→F4→F5（F3 跳过） | 通过 |
| 组合 1 F1-A/F2-B/F4-B/F5-B | 41′/750m/15′/2 | **41/750/15/2** | 0 | F1→F2→F4→F5 | 通过 |
| 组合 2 F1-B/F6-B/F3-B/F5-A | 47′/600m/28′/3 | **47/600/28/3** | 0 | F1→F6→F3→F5 | 通过 |

## 3. F3 清障逻辑与清障后视觉

### 3.1 清障前封坡（真实键盘）

- 沿 B 路线到达 F3，跳过 CG → 自动弹出 F3 面板（实测触发点 `(1507.5,1145.2)`，`dist=49.1`，`front56=true`）→ `Esc` 关闭面板并走回锚点 `(1540.5,1179.4)` → 沿引导线目标依次尝试走向 F6：`(1610,1148) → (1668,1085) → (1705,975) → (1760,850) → (1730,815) → (1650,802) → (1595,795)`。
- 实测在 `(1637.5,976.6)` 被坡口车堆 blocker 挡住，距 F6 锚点仍有 **186.5px**，全程 `phase=playing`，无法进入坡道上半段/F6；证据：[清障前封坡位置](test-evidence/level2-phase2/shots/f3-blocked-before-clear.jpg)、[f3-f6-flow.json](test-evidence/level2-phase2/f3-f6-flow.json)。
- 几何 BFS（24×16 脚底盒，2px 网格）复核：清障前 F3→F6 **不可达**（最近仅到 `[1638,978]`，距 F6 188px）；清障后（`rampOpen=true`）**可达**（最近 `[1596,796]`）；结论：[geo-connectivity.json](test-evidence/level2-phase2/geo-connectivity.json)。

### 3.2 清障后放行与状态

- F3-A：操作卡按 `Space` 完成额外点击 → `extraClicks=1`、计数 `19/0/10/1 → 25/180/10/1`（+6′/+180m）、`bikesState=cleared`、`bikesMovedBy=self`、`pointPhase.F3=resolved`；随后真实键盘沿 `GUIDE_TO_F6_FROM_F3` 上行到 F6 成功并完成全流程（[f3-f6-flow.json](test-evidence/level2-phase2/f3-f6-flow.json)）。
- F3-B：求助组合 2 全程走完（52/0/43/4），F3-B 后 `bikesMovedBy=staff`、`bikesState=cleared`，F3→F6→F5 无死路。
- F3 清障后 `corridorState` 始终 `stairs_only`（未伪装连廊状态）；F3/F6 的 `sourceIds` 仍为 `['待核实']`（已知待办，不计缺陷）。

### 3.3 回头不重播、不重复计费

- F3-A 清障后：先从锚点向前走到 `(1610,1148)`，再走回 F3 锚点并静置 1.1s：
  - `phase=playing`，面板与 CG 均隐藏，未自动重开；
  - 计数器保持 `25/180/10/1` 不变；
  - `cgPlayed=['F1','F3']` 仍各 1 次，`pointPhase.F3=resolved`。
- 另在 F3 面板 `Esc` 关闭后：静置 0.75–1.5s 不自动重开；按 `E` 重新打开面板时 **CG 不重播**（`phase=panel`、`cgPlayed` 仍只有 `F1,F3`）。证据：[f3-f6-flow.json](test-evidence/level2-phase2/f3-f6-flow.json)、[回头后画面](test-evidence/level2-phase2/shots/f3-backtrack.jpg)。

### 3.4 清障后视觉：矢量占位明显穿帮（P1-1）

- 配置核对：`prop-f3-ramp-clear` 位于 `(1760,954)`、尺寸 `400×348`、`depth=0.5`、初始隐藏；`lazyImage.placeholder: true`，不请求图片。A/B 清障时 `setRampOpen` + `setPropVisible(prop-f3-ramp-clear, true)`。
- 实测表现（清障前/后同一角色位置、同一镜头对照）：
  - 清障前：车堆原图正常显示（[清障前](test-evidence/level2-phase2/shots/f3-before-clear.jpg)）；
  - 清障后：出现一整块 **纯米色圆角矩形**，内部无坡道/栏杆/地砖纹理，仅多层圆角矩形 alpha 0.16→0.96 形成约 30–40px 的轻微羽化边；覆盖车堆、坡道栏杆、侧墙/地面背景，并**在 F6 视角仍完整可见**，占屏最大约 15%（400×348 / 1280×720），在 F3 与 F6 画面都明显像一块空白补丁（[清障后 F3](test-evidence/level2-phase2/shots/f3-after-clear.jpg)、[F6 面板视角](test-evidence/level2-phase2/shots/f6-panel.jpg)、[F6 封路视角](test-evidence/level2-phase2/shots/f6-gated-before-resolve.jpg)）。
  - 角色、橙黄引导虚线、标签因 depth 更高仍绘制在补丁之上，未遮挡可操作性；但背景大面积被抹平，视觉上明显穿帮。
- 降级提示误报检查：全程 `#walk-degrade` 保持隐藏、`prop-f3-ramp-clear.png` 资源请求数 **0**、控制台 0 报错；`placeholder: true` 未误触发降级提示/重试条（[f3-f6-flow.json](test-evidence/level2-phase2/f3-f6-flow.json) 中 `propF3Requests=0, degradeHidden=true`）。
- 判定：**P1-1，明显穿帮，阻塞公开发布**；因 `prop-f3-ramp-clear.png` 尚未出图属已知待办，不阻塞二期内部功能试玩；建议出图前替换净版图，或临时隐藏该道具/缩小到车堆局部，避免在 F3/F6 显示大面积纯色块。

## 4. F6 门控与 F6 后进 F5 的 fade 落位

### 4.1 F6 处理前不可绕过

- F6 面板打开后按 `Esc` 关闭（`openedOnce` 生效，不自动重开），真实键盘尝试沿连廊/台阶/侧门穿过：目标 `(1650,790)→(1690,720)→(1660,660)→(1570,620)→(1520,760)→(1450,650)→(1380,504)`，全部被 `F6_STAIRS_BLOCK` / `SIDE_DOOR_BLOCK` / 阻挡边界拦住；最终停在 `(1413.4,770.4)`，`activePoint` 仍为 F6，距 F5 锚点 268.4px，无法进入 F5 触发区（[F6 封路位置](test-evidence/level2-phase2/shots/f6-gated-before-resolve.jpg)）。
- BFS 复核：F6→F5 在清障后仍**不可达**（最近仅到 `[1494,730]`，距 F5 253.1px；即使打开 `f2DetourOpen` 也不可达）；`F6_STAIRS_BLOCK` 与 `SIDE_DOOR_BLOCK` 中心点 `canStand=false`（[geo-connectivity.json](test-evidence/level2-phase2/geo-connectivity.json)）。

### 4.2 F6→F5 fade 落位与继续通行

- 走回 F6 锚点按 `E` 重开面板（CG 不重播）→ 选 F6-A → 等待卡（行程 +14 分钟）跳过 → fade 转场：
  - 从进入 `transition` 到恢复 `playing` 实测 **836ms**（0.4s 淡出 + 0.4s 淡入 + 帧调度）；
  - 落位坐标精确为 `(1314,498)`（`F4_LOBBY_LANDING`），`canStand(..., rampOpen=true, gates=∅)=true`；`activePoint=F5`、目标行「查看电梯」、引导 `GUIDE_TO_F5_FROM_F6` 指向 `(1380,504)`；
  - `corridorState` 保持 `stairs_only`，F6 台阶/侧门 blocker 仍 `canStand=false`（未穿墙、未改状态）；[落位画面](test-evidence/level2-phase2/shots/f6-fade-landing-f5.jpg)。
- 落位后继续用真实键盘走到 F5（自动触发 CG/面板），完成 F5-A 并进入到达页/结算页，全程无卡死、无穿墙；B 默认与求助组合 2 的 F6-B 也同样 fade 到 `(1314,498)` 后走通。

## 5. 等待卡与定稿文案

对每张等待卡记录 DOM（kicker/title/sub/button/foot/是否显示进度条/任务指引/aria-live 播报）与选择前后计数器实际差值：

| 选项 | 卡面行程文案 | 实际 timeMin 增量 | 结果 |
|---|---|---|---|
| F1-A（默认卡） | `行程 +12 分钟（含额外步行 10 分钟）`（等待约 1–3′，按 2′ 计） | **+12** | 通过 |
| F2-A（默认卡） | `行程 +16 分钟（含额外步行 12 分钟）`（等待约 2–6′，按 4′ 计） | **+16** | 通过 |
| F2-B（默认卡） | `行程 +11 分钟（含额外步行 1 分钟） / 求助 +1`（等待约 7–15′，按 10′ 计） | **+11** | 通过 |
| F5-B（默认卡） | `行程 +23 分钟（含额外步行 16 分钟）`（等待约 5–10′，按 7′ 计） | **+23** | 通过 |
| F4-B（默认卡） | `行程 +18 分钟（含额外步行 15 分钟）`（等待约 2–4′，按 3′ 计） | **+18** | 通过 |
| F6-A（默认卡） | `行程 +14 分钟（含额外步行 12 分钟）`（等待约 1–4′，按 2′ 计） | **+14** | 通过 |
| F1-B（定稿覆盖） | `本趟按 10 分钟计（门槛慢行 1 分钟）/ 求助 +1 · 请保安开侧门`；播报「…行程加 11 分钟，求助加 1 次…」 | **+11** | 通过 |
| F3-B（定稿覆盖） | `等待保安 / 楼管约 3–7 分钟（本趟按 5 分钟计）` / `本趟按 5 分钟计 / 求助 +1 · 请保安 / 楼管挪车` | **+5** | 通过 |
| F6-B（定稿覆盖） | `等待同学帮忙约 4–8 分钟（本趟按 6 分钟计）` / `本趟按 6 分钟计 / 求助 +1 · 请同学抬过连廊` | **+6** | 通过 |
| F3-A（操作卡，无进度条） | `额外点击 1 次 · 行程 +6 分钟 / 折返 180 米`，`额外点击 +1` | **+6（额外点击 +1）** | 通过 |

- 其余回归：F4-A 等待卡仍为 `行程加 17 分钟`（实际 36→53 +17）、F5-A 为 `+22 分钟`（53→75 +22），未被 `extraMin` 修复影响。
- **定稿文案逐字核对**（`kicker / title / sub / button / foot / showBar / announce / missionDetail`）：
  - **F1-B**：标题、副标题、按钮、脚注、进度条、播报（「等待保安约 7–15 分钟，本趟按 10 分钟计，行程加 11 分钟，求助加 1 次。可以按空格跳过。」）、任务指引均与规格 6.6 一致。
  - **F3-B**：标题「等待保安 / 楼管约 3–7 分钟（本趟按 5 分钟计）」、副标题、播报（「等待保安或楼管约 3–7 分钟，本趟按 5 分钟计，行程加 5 分钟，求助加 1 次。可以按空格跳过。」）、任务指引（「…等待卡结束后坡道清出，继续前往侧门连廊 F6…」）与规格 6.4 一致。
  - **F6-B**：标题「等待同学帮忙约 4–8 分钟（本趟按 6 分钟计）」、副标题、播报（「等待路过的同学帮忙约 4–8 分钟，本趟按 6 分钟计，行程加 6 分钟，求助加 1 次。可以按空格跳过。」）、任务指引（「…等待卡结束后继续前往教学楼电梯 F5…」）与规格 6.4 一致。
  - **F3-A 操作卡**：kicker「清障操作 · 额外点击不计权重」、标题「自己挪开电动车」、副标题、按钮、脚注、播报与任务指引均与规格 6.4 一致；无进度条、不自动计时，按空格/点击后额外点击 +1。
- 证据：各路线 JSON 的 `waitCards/actionCards`（含 `counterBefore/counterAfter/announce/mission`）：[l2-A-default.json](test-evidence/level2-phase2/l2-A-default.json)、[l2-combo1-help.json](test-evidence/level2-phase2/l2-combo1-help.json)、[l2-B-default.json](test-evidence/level2-phase2/l2-B-default.json)、[l2-combo2-help.json](test-evidence/level2-phase2/l2-combo2-help.json)；截图：[F1-A 等待卡](test-evidence/level2-phase2/shots/reg-wait-F1A.jpg)、[F6-A 等待卡](test-evidence/level2-phase2/shots/l2-B-default-wait-F6.jpg)、[F5-B 等待卡](test-evidence/level2-phase2/shots/l2-B-default-wait-F5.jpg)、[F3-A 操作卡](test-evidence/level2-phase2/shots/l2-B-default-action-F3.jpg)。

## 6. 回归项检查

### 6.1 CG 只播一次与资产

- 第二关访问到的 CG（F1/F2/F3/F4/F5/F6）全部加载真实 2560×1440 图，无占位/无破图；F3/F6 两张新 CG 正常加载（`cg-f3-side-ramp-ebikes.jpg`、`cg-f6-side-corridor-stairs.jpg`），`imgClip = inset(8% 0px 10%)`、`.wcg.is-safe-frame` 生效（[f3-f6-flow.json](test-evidence/level2-phase2/f3-f6-flow.json)）。
- 只播一次：F1 与 F3 均实测「CG → 面板 → Esc 关闭 → E 重开」重开时为 `panel`、CG 隐藏、`cgPlayed` 仍只 1 条；F3 清障后走远再返回锚点也不触发 CG/面板；各路线 `cgPlayed` 无重复。证据：[regression-results.json](test-evidence/level2-phase2/regression-results.json)、[F3 流程](test-evidence/level2-phase2/f3-f6-flow.json)、[CG 截图](test-evidence/level2-phase2/shots/reg-cg-F1.jpg)。

### 6.2 跳过、自动时长与计数器暂停

- F1 CG 自动播放实测 **5096ms**（4–6s 内）；期间采样 700ms 计数器完全不变，`.wcg-pause`「计数器暂停」可见。
- F1-A 等待卡自动继续实测 **1499ms**（1.2–1.8s 内）；期间采样 650ms 计数器不变，HUD `.is-paused` 与「计数器暂停」徽标可见；结束后统一入账 `20/450/2/0`。
- CG 跳过：F2 CG 出现后按 `Space`，**11ms** 内切换到面板；跳过期间计数器仍暂停。
- 证据：[regression-results.json](test-evidence/level2-phase2/regression-results.json)、[CG 画面](test-evidence/level2-phase2/shots/reg-cg-F1.jpg)、[F1-A 等待卡](test-evidence/level2-phase2/shots/reg-wait-F1A.jpg)。

### 6.3 Esc 关闭后重开

- F1 面板：`Esc` 后 `phase=playing`、面板隐藏，静置 750ms 不自动重开；按 `E` 重开面板且不重播 CG。
- F3 面板：`Esc` 后静置 800–1500ms 不自动重开；走回锚点按 `E` 重开；F6 面板同样 `Esc` 后可 `E` 重开。
- 证据：[regression-results.json](test-evidence/level2-phase2/regression-results.json)、[f3-f6-flow.json](test-evidence/level2-phase2/f3-f6-flow.json)、[面板截图](test-evidence/level2-phase2/shots/reg-panel-F1.jpg)。

### 6.4 `PANEL_INPUT_GUARD_MS` 防误触

- 面板刚出现后 **2–4ms** 立即按 `Digit1`：被 320ms 保护拦截，`phase` 仍为 `panel`、`f1Choice=null`；等过 380ms 后再按 `Digit1` 正常进入等待卡。
- 面板打开后派发 `repeat: true` 的 `Digit1` 键盘事件被忽略（仍在 `panel`）；代码核对 `e.repeat` 对方向键/Tab/确认/跳过均有过滤，面板内移动锁定与 `playGuardUntil` 未改动。
- 证据：[regression-results.json](test-evidence/level2-phase2/regression-results.json)。

### 6.5 懒加载失败回退与占位不误报

- 拦截第一关 B 路线 `prop-f6-overpass-stairs.png`（`route.abort('failed')`）：
  - 落地 `(960,835)` 进入 300px 后发出请求并被拦截，`#walk-degrade` 显示「部分素材加载失败（天桥台阶），已切换为简化画面」，降级提示保持到结算；
  - 全程仍可继续走完 F6→F3→F5（含 F3 操作卡），结算 `41′/1500m/0′/0`，无页面异常；3 次 `net::ERR_FAILED` 请求/控制台错误为本次主动拦截的预期结果；[回退提示](test-evidence/level2-phase2/shots/lazy-fallback-f6.jpg)、[回退结算](test-evidence/level2-phase2/shots/lazy-fallback-f6-settlement.jpg)、[regression-results.json](test-evidence/level2-phase2/regression-results.json)。
- 第二关正常流程：F3 占位道具 `placeholder: true` → 0 次图片请求、`#walk-degrade` 始终隐藏、0 报错（无降级误报）。
- 未覆盖说明：F5 道具失败回退沿用上一轮结果，本轮未重复注入；F3 净版图真实加载失败路径在 `placeholder: true` 下无法触发，需出图接入后补测。

### 6.6 控制台、请求与网络

- 全部正常路线完整运行（第二关 12 次，含 5 组标准、1024×768、F3/F6 专项与等待卡复跑；第一关 5 次）：`consoleErrors=0`、`pageErrors=0`、`requestFailed=0`、`http>=400=0`；仅有 Vite 连接日志、Phaser 版本日志和一条软件 WebGL 警告（非错误）。
- 地面/资源加载正常：F3/F5/F6 道具在正常路线中的请求符合预期（F3 占位 0 请求；F5/F6 懒加载按 300px 触发；本轮未出现失败）。

### 6.7 构建与类型

- `npm run typecheck`（`tsc --noEmit`）exit 0；`npm run build` exit 0（产物体积告警为既有 chunk >1600kB 提示，非失败）。

## 7. 上一轮 5 条 P2 复测

上一轮报告 `docs/test-report-level2-r1.md`（`test/level2-r1`）的 5 条 P2，在 `adb04e3` 已修 3 条，本轮在 `c3eb002` 复测结果：

| 编号 | 上一轮问题 | 本轮复测结论 | 状态 |
|---|---|---|---|
| P2-1 | 角色 0.08 后标记环/NPC/标签比例失衡 | 已实现统一 `visualScale=0.08/0.154≈0.519`、`labelScale=max(visualScale,0.88)`；环约 41.5×22.9px、NPC 身体约 13.5×20.8px、标签最小 12.5px，与 78.7px 角色比例协调；[出生点截图](test-evidence/level2-phase2/shots/l2-spawn.jpg)、[F1 提示截图](test-evidence/level2-phase2/shots/l2-f1-prompt.jpg) | **已关闭** |
| P2-2 | `cameraPadding.left=480` 使左侧露出突兀纯色空白 | 画布底色改为 `#FEF4E8`（实测 `rgb(254,244,232)`）与背景纸面衔接；左侧 480px 镜头留边仍存在但视觉上呈自然纸面留白，无突兀色块；[出生点截图](test-evidence/level2-phase2/shots/l2-spawn.jpg) | **已关闭**（视觉已衔接；几何留边为既定配置） |
| P2-3 | 文档/注释称 CG「不切掉人物整体」与实测不符 | README、project-state、level2.ts 注释已改为「保留人物上身/主障碍，轮椅下轮与底区前景仍部分被裁」；全文检索旧表述已不存在 | **已关闭** |
| P2-4 | F2 绕行落点未接线、`placePlayer` 可站保护失败仅 DEV 警告 | 仍为 `advance` 无 `landing`，`F2_DETOUR_LANDING` 仅注释未引用；`placePlayer` 不可站时正式环境仍静默保持原位；BFS 仍为门控关不可达/开可达；当前无用户可见问题 | **仍存在（非阻塞，待未来接线）** |
| P2-5 | 终点 `triggerRect` 与 `F5_CLASS_LANDING` 未接线且为孤岛 | `inTriggerRect` 仍仅定义无调用；F5 仍用 `finish` 过场；BFS 从 F5 锚点到触发框中心/教室落点仍不可达（最近 534.4px，855 个可站格孤岛） | **仍存在（非阻塞，待未来接线）** |

## 8. Bug 清单与阻塞判断

- **P0：0 项**
- **P1：1 项**
- **P2：3 项（1 新 + 2 条上一轮遗留）**
- **P3：1 项（非阻塞观察）**

| 编号 | 级别 | 问题 | 复现步骤 / 证据 | 影响 | 是否阻塞发布 |
|---|---|---|---|---|---|
| P1-1 | **P1** | **F3 清障后矢量占位大面积明显穿帮**：`prop-f3-ramp-clear`（400×348，纯色圆角块）在 F3 与 F6 视角都覆盖车堆/栏杆/侧墙/地面，像一块空白补丁 | B 路线到 F3 → 清障（A 或 B）→ 观察 F3 场景及走到 F6 后面板；[清障前](test-evidence/level2-phase2/shots/f3-before-clear.jpg)、[清障后 F3](test-evidence/level2-phase2/shots/f3-after-clear.jpg)、[F6 视角](test-evidence/level2-phase2/shots/f6-panel.jpg)；占位逻辑与无降级误报见 §3.4 | B 路线核心路径清障后视觉明显穿帮，即使可正常通行也影响可发布品质 | **阻塞公开发布（B 路线）**；不阻塞内部功能试玩。替换 `prop-f3-ramp-clear.png` 或临时隐藏/缩小占位后解除 |
| P2-1（新） | P2 | **B 路线结算页首屏按钮被裁、卡片需纵向滚动 39px**：1280×720 下按钮底部被卡片裁掉约 18px；1024×768 下裁掉约 14.4 CSS px（≈18 逻辑 px）；`.wsettle-card` 可滚动、按钮有焦点，回车可触发 | 第二关 B 默认（或求助组合 2）跑到结算页；[1280 结算](test-evidence/level2-phase2/shots/l2-B-default-settlement.jpg)、[1024 结算](test-evidence/level2-phase2/shots/l2-B-default-1024x768-settlement.jpg)、[p2-retest.json](test-evidence/level2-phase2/p2-retest.json) `settlement_layout` | 鼠标用户首屏看到按钮被截断，需滚轮/触屏滚动或按回车；不影响数值与流程完成 | 否（建议同批调整卡片内边距/文案行高或让底部按钮常驻） |
| P2-2（原 r1 P2-4） | P2 | F2 转场无 `landing`、`F2_DETOUR_LANDING` 未接线；`placePlayer` 不可站时正式环境静默留在原地（仅 DEV warn） | [p2-retest.json](test-evidence/level2-phase2/p2-retest.json)、[geo-connectivity.json](test-evidence/level2-phase2/geo-connectivity.json) | 当前无用户可见问题；未来接入落点/改几何时可能静默错位 | 否（遗留待办） |
| P2-3（原 r1 P2-5） | P2 | 终点 `triggerRect` 与 `F5_CLASS_LANDING` 未被引擎消费且为 534px 不连通孤岛 | [p2-retest.json](test-evidence/level2-phase2/p2-retest.json)、[geo-connectivity.json](test-evidence/level2-phase2/geo-connectivity.json) | 当前 F5 用 finish 过场无影响；未来改为触发框会卡住 | 否（遗留待办） |
| P3-1（观察） | P3 | 沿引导线到 F1/F2 锚点后（锚点位于正面扇区之外/边界）不会自动弹面板，需按 `E` 或再前进一步进入正面扇区；提示「E/空格：查看…」正常显示 | 各路线 `timeline` 记录在 F1/F2 锚点按 `KeyE` 打开；F3/F6/F4 自动触发；手动 E 与流程均正常 | 轻微引导体验差异；不影响完成 | 否 |

已知待办（不计缺陷）：F3/F6 `sourceIds` 仍 `['待核实']`、来源总体「部分核实」、游戏内无资料来源页；F3 净版补丁图未出库；全局无暂停/存档/静音与正式音频；第二关移动端/Safari 真机未验证。

## 9. 未覆盖 / 已验证边界（不虚报）

- **已验证**：桌面 Chrome 157（Headless）1280×720 + 1024×768；真实键盘完成两关 10 组标准组合 + 第二关 B 组合 #1 + B 默认 1024 复跑；第二关 B/A 全流程、F3 清障/占位/回头、F6 门控/fade 落位、等待卡与定稿文案、CG 自动/跳过/暂停/一次播放、Esc 重开、320ms 防误触、F6 道具失败回退、F3 占位不误报、控制台/网络、typecheck/build。
- **未覆盖**：Safari / WebKit、Firefox、Edge 真机或独立内核（环境仅有 Chrome，无 firefox/webkit 可执行文件）；iOS Safari / Android Chrome 真机、触屏点击、移动端竖屏/小屏与帧率/内存；性能 fps、长时间挂机、`prefers-reduced-motion` 终验、正式音频；F5 道具失败回退（沿用上一轮结果未重测）；F3 净版图真实加载失败回退（`placeholder:true` 下路径不可达，需出图后补测）；F3-B 清障后的独立截图（与 F3-A 共用 `setPropVisible`，组合 2 路线已走通但未单独截图）；对比度终验。
- **测试口径边界**：F1/F2 面板在本自动化中于锚点以 `E` 打开（见 P3-1 观察）；F3/F6 自动触发已实测。CG 自动时长按 F1 实测 5096ms（4–6s 区间），其余 CG 共用同一计时器故以跳过/暂停/一次播放验证为主。

## 10. 证据清单

全部位于 `docs/test-evidence/level2-phase2/`：

- 机器可读结果：[route-summary.json](test-evidence/level2-phase2/route-summary.json)、[f3-f6-flow.json](test-evidence/level2-phase2/f3-f6-flow.json)、[regression-results.json](test-evidence/level2-phase2/regression-results.json)、[p2-misc.json](test-evidence/level2-phase2/p2-misc.json)、[p2-retest.json](test-evidence/level2-phase2/p2-retest.json)、[geo-connectivity.json](test-evidence/level2-phase2/geo-connectivity.json)
- 路线明细：[l2-B-default.json](test-evidence/level2-phase2/l2-B-default.json)、[l2-B-default-1024x768.json](test-evidence/level2-phase2/l2-B-default-1024x768.json)、[l2-F4B-switch.json](test-evidence/level2-phase2/l2-F4B-switch.json)、[l2-combo1-help.json](test-evidence/level2-phase2/l2-combo1-help.json)、[l2-combo2-help.json](test-evidence/level2-phase2/l2-combo2-help.json)、[l2-A-default.json](test-evidence/level2-phase2/l2-A-default.json)、[l1-A-default.json](test-evidence/level2-phase2/l1-A-default.json)、[l1-B-default.json](test-evidence/level2-phase2/l1-B-default.json)、[l1-F4B-switch.json](test-evidence/level2-phase2/l1-F4B-switch.json)、[l1-combo1.json](test-evidence/level2-phase2/l1-combo1.json)、[l1-combo2.json](test-evidence/level2-phase2/l1-combo2.json)
- 关键截图（JPG，共 43 张，在 `shots/`）：
  - B 默认：`l2-B-default-cg-F1/F3/F5/F6.jpg`、`panel-F1/F3/F5/F6.jpg`、`wait-F1/F5/F6.jpg`、`action-F3.jpg`、`arrival.jpg`、`settlement.jpg`
  - F3/F6 专项：`f3-panel.jpg`、`f3-before-clear.jpg`、`f3-blocked-before-clear.jpg`、`f3-after-clear.jpg`、`f3-backtrack.jpg`、`f6-panel.jpg`、`f6-gated-before-resolve.jpg`、`f6-fade-landing-f5.jpg`、`f3-f6-full-settlement.jpg`
  - 其余路线/回归：`l2-A-default-settlement.jpg`、`l2-F4B-switch-settlement.jpg`、`l2-combo1-help-settlement.jpg`、`l2-combo2-help-settlement.jpg`、`l2-B-default-1024x768-settlement.jpg`、`l1-*-settlement.jpg`
  - 复测/回归：`l2-briefing.jpg`、`l2-spawn.jpg`、`l2-f1-prompt.jpg`、`reg-cg-F1.jpg`、`reg-panel-F1.jpg`、`reg-wait-F1A.jpg`、`lazy-fallback-f6.jpg`、`lazy-fallback-f6-settlement.jpg`
- 仓库改动：仅新增本报告与 `docs/test-evidence/level2-phase2/`；`feat/level2-phase2` 游戏代码零改动。

## 11. 预览地址

- 第二关预览（开发服务保持运行，端口 5173）：`http://localhost:5173/?level=2`（`http://127.0.0.1:5173/?level=2` 等价；`?level=level2` 也可）
- 第一关对照：`http://localhost:5173/?mode=walkable`

> 提醒：试玩 B 路线清障后即可看到 P1-1 的 F3 占位穿帮；该占位属待出图的 `prop-f3-ramp-clear.png`，不影响通行与数值。
