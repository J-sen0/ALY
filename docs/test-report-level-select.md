# 独立复验报告：关卡选择与第一关接续第二关（`feat/level-select` @ `81b07f1`）

> 复验身份：测试工程师（只测不改）。未修改 `feat/level-select` 源码、现有文档与 `main`；仅在本分支（`test/level-select`，基于 `81b07f1`）新增本报告与 `docs/test-evidence/level-select/` 证据目录。
> 复验日期：2026-12-26。基线：`main` @ `514bf54`。

## 0. 一句话结论

**可发布**：P0 = 0、P1 = 0；核心路由、第一关→第二关干净接续、第二关结算双按钮、通关标记读写与刷新/多次往返、A/B 数值回归、键盘可达与对比度、控制台 0 报错均通过；遗留 1 项 P2（浏览器后退 bfcache 旧快照）与 4 项 P3（减少动态效果、结算弹层焦点陷阱、交接文档漂移、选择页整包加载），均不阻塞发布。

## 1. 复验对象、环境与方法

| 项 | 内容 |
| --- | --- |
| 分支 / 提交 | `feat/level-select` / `81b07f1`（从 `main` `514bf54` 拉出） |
| 被测入口 | `http://127.0.0.1:5173/`（无参数 → 关卡选择）、`/?mode=walkable`、`/?level=1`、`/?level=2`、`/?level=level2` 等 |
| 浏览器 | Google Chrome `157.0.8103.38`（Playwright `playwright-core` 1.57，Headless，Linux 容器软件渲染） |
| 分辨率 | 1280×720（主流程）；1024×768、390×844（选择页布局抽查，非触屏实测） |
| 操作方式 | 真实键盘事件（`Tab`/`Shift+Tab`/`Enter`/`Space`/`WASD`/`E`/`1`/`2`/`Esc`），沿关卡引导路径逐帧移动；选择页另测鼠标点击一次；未用调试接口改状态，仅用开发环境只读 `window.__walkDebug()` 读取断言 |
| 构建 | `npm ci` → `npm run typecheck` 通过；`npm run build` 通过（仅既有 chunk 体积告警） |
| 生产冒烟 | `vite preview`（4173）冒烟：`/` 选择页、Tab+Enter 进第一关、`?level=2`、`?mode=walkable` 均通过，生产不暴露 `__walkDebug` |
| 预览地址 | `http://localhost:5173/`（开发服务保持运行；关卡选择页） |
| 证据目录 | `docs/test-evidence/level-select/`（截图 + JSON 原始断言日志） |

### 证据文件索引

- 路由矩阵、选择页初始/焦点/Enter/对比度：`routing.json`，截图 `select-initial.png`、`select-focus-ring.png`、`select-focus-first.png`
- 主流程（第一关 A → 继续去学校 → 第二关 A → 重新开始 → 第二关 A → 回到选择页 → 刷新/往返）：`flow-main.json`，截图 `l1-briefing.png`、`l1-arrival.png`、`l1-settlement.png`、`l2-clean-after-continue.png`、`l2-arrival.png`、`l2-settlement.png`、`l2-after-restart.png`、`select-both-cleared.png`、`l2-clean-from-select.png`
- B 路线回归（第一关 B、第二关 B、第一关结算「回到关卡选择」）：`b-routes.json`，截图 `l1-B-arrival.png`、`l1-B-settlement.png`、`l2-B-arrival.png`、`l2-B-settlement.png`、`select-level1-only.png`
- 已通关对比度/焦点/布局、减少动态效果、第二关初始 DOM、`/index.html` 路径：`a11y-extra.json`，截图 `select-both-cleared-focus.png`、`select-1024x768.png`、`select-390x844.png`
- 损坏/不可用 localStorage、真实 bfcache 后退：`edge.json`
- 鼠标点击选关：`mouse-select.json`
- 生产构建冒烟：`prod-smoke.json`

## 2. 路由兼容（全部通过）

| 访问路径 | 期望 | 实测 | 结果 |
| --- | --- | --- | --- |
| `/`（无参数） | 关卡选择面板 | `.wselect` 可见、两张卡片、标题「一平方米 · 选择关卡」、未创建 canvas | ✅ |
| `/?mode=walkable` | 直达第一关 | 第一关开场说明，标题「一平方米 · 第一关：家 → 地铁站」，HUD `9′` | ✅ |
| `/?level=1` | 直达第一关 | 第一关开场说明，标题/关卡正确 | ✅ |
| `/?level=level1` | 兼容别名 → 第一关 | 第一关 | ✅ |
| `/?level=2` | 直达第二关 | 第二关开场说明，标题「一平方米 · 第二关：从校门到教学楼」，HUD `8′` | ✅ |
| `/?level=level2` | 兼容别名 → 第二关 | 第二关 | ✅ |
| `/?level=3`（未知值） | 按旧行为回落第一关 | 第一关 | ✅ |
| `/?level=2&mode=walkable` | `level` 优先 → 第二关 | 第二关 | ✅ |
| `/?mode=walkable&level=2` | 第二关 | 第二关 | ✅ |
| `/?mode=walkable&foo=bar` | 第一关（旧链接带额外参数仍可用） | 第一关 | ✅ |
| `/?level=`（空值） | 旧行为回落第一关 | 第一关 | ✅ |
| `/?mode=other` | 无参数语义 → 选择页 | 选择页 | ✅ |
| `/index.html?mode=walkable`、`/index.html` → Tab+Enter | 旧路径/相对路径仍可用 | 第一关开场说明；切关 URL 为 `/index.html?level=1` | ✅ |

- 旧链接兼容结论：`?mode=walkable`、`?level=2`、`?level=level2` 均未失效；`?level=1` 直达第一关。
- 选择页不创建 `Phaser.Game`（`#walk-game canvas` 不存在），但仍会加载含 Phaser 的主包（见 P3-4）。
- 鼠标点击第二关卡片 → `/?level=2` 开场说明（`mouse-select.json`）。

## 3. 第一关结算 → 第二关（干净基准）

第一关 A 路线（真实键盘）结算 `62′ / 350m / 47′ / 3`，故事顺序 `F1 → F2 → F4 → F5`，结算页底部按钮为「回到关卡选择」「继续，去学校」，初始焦点在「继续，去学校」（`wsettle-next-btn`），`localStorage` 已写入 `{"cleared":{"level1":true}}`（key `yipingfangmi.level-progress.v1`）。按 `Enter` 后整页跳转 `/?level=2`。

第二关在开场说明（briefing）时的干净基准实测（`flow-main.json` → `level2AfterContinue`）：

| 检查项 | 期望 | 实测 | 结果 |
| --- | --- | --- | --- |
| 四项计数器 | `8′ / 0m / 0′ / 0` | `{timeMin:8, detourM:0, waitMin:0, helpCount:0}`；HUD `8′ / 0m / 0′ / 0 次` | ✅ |
| 路线 | 未选路线 | `route: null`；路线条显示「先处理 F1 校门入口闸机与石墩…」 | ✅ |
| 已解决/选择 | 全部未处理、未选择 | `pointPhase` 六点全 `pending`；`chosen: {}`；`f1Choice: null`、`f1Resolved: false`、`f1AutoOpened: false`、`f4SwitchedToSide: false`、`f3Skipped: false`、`extraClicks: 0` | ✅ |
| CG 播放记录 | 未播 CG | `cgPlayed: []` | ✅ |
| 视觉状态 | 第二关初始 | `gateState:narrow, roadworkState:blocked, rampDoorState:locked, elevatorState:out_of_service, corridorState:stairs_only, bikesState:blocked, bikesMovedBy:null` | ✅ |
| 面板/等待/CG/到达/结算 | 全部隐藏且内容初始 | `panel/wait/cg/arrive/settle/fade` 均隐藏、`brief` 可见；面板 `aria-checked=false`；等待卡标题「等待约 1–3 分钟（本趟按 2 分钟计）」；`#wsettle-frictions` 为空；结算初始模板「这一趟，你用了 8 分钟」 | ✅ |
| 故事/指引不带上一关 | 第二关文案 | 任务指引「最终目的地：教学楼教室门口」；开场说明「从校门到教学楼」；无第一关故事节点 | ✅ |
| 角色/目标 | 第二关出生点与 F1 | `player (210, 834)`，`activePoint: F1`，`goal: 准备出发 · 去教学楼` | ✅ |
| 标题/meta | 第二关 | `document.title` 与 meta 均为第二关 | ✅ |
| 存储 | 保留第一关通关标记 | `{"cleared":{"level1":true}}` | ✅ |

- 证据：[第二关干净基准](test-evidence/level-select/l2-clean-after-continue.png)、[主流程 JSON](test-evidence/level-select/flow-main.json)。
- 后续从第二关结算「重新开始」重载、以及从选择页再次进入第二关，基准同样为 `8/0/0/0`、`route:null`、`chosen:{}`、`cgPlayed:[]`、全 pending（`afterRestart`、`level2FromSelect`）。

## 4. 第二关结算双按钮与通关标记

### 4.1 第二关结算页（A 路线 `75′ / 1000m / 43′ / 2`）

- 标题「这一趟，你用了 75 分钟」、导语「只要 8 分钟…多花了 67 分钟」、四卡 `75 / 1000 / 43 / 2`、故事顺序 `F1 → F2 → F4 → F5`；底部按钮 DOM 顺序为「重新开始」「回到关卡选择」（主按钮），初始焦点在「回到关卡选择」（`wsettle-select-btn`）；`localStorage` 为 `{"cleared":{"level1":true,"level2":true}}`。证据：[l2-settlement.png](test-evidence/level-select/l2-settlement.png)、`flow-main.json` → `l2SettlementRun1`。

| 操作 | 实测 | 结果 |
| --- | --- | --- |
| 「重新开始」 | 焦点移到 `wsettle-restart-btn` 按 `Enter` → 重载 `/?level=2` → briefing；计数 `8/0/0/0`、未解决/未选路线/未播 CG/面板初始、覆盖层仅开场说明可见；通关标记保留 `{"cleared":{"level1":true,"level2":true}}` | ✅ |
| 重载后重跑第二关 A | 结算仍为 `75′ / 1000m / 43′ / 2`，标记仍正确 | ✅ |
| 「回到关卡选择」 | 初始焦点按 `Enter` → `/` 选择页；两关均显示「✓ 已通关」，卡片带 `is-cleared`，`aria-label` 含「已通关，进入关卡」；不创建 canvas | ✅ |
| 选择页刷新 | 刷新后仍为两关「✓ 已通关」 | ✅ |
| 从选择页 Tab×2 + Enter 进第二关 | `/?level=2` 开场说明，仍为干净基准 `8/0/0/0`、全 pending、`cgPlayed: []` | ✅ |
| 再回选择页并刷新/多次往返 | 两关状态保持「✓ 已通关」，无脏读 | ✅ |
| 第一关结算「回到关卡选择」（B 路线回归中） | 跳转 `/`，显示「第一关 ✓ 已通关 / 第二关 未通关」，存储 `{"cleared":{"level1":true}}` | ✅ |

- 证据：[选择页两关已通关](test-evidence/level-select/select-both-cleared.png)、[仅第一关已通关](test-evidence/level-select/select-level1-only.png)、[重新开始后](test-evidence/level-select/l2-after-restart.png)、`flow-main.json`、`b-routes.json`。

### 4.2 存储 key 与异常数据

- key 精确为 `yipingfangmi.level-progress.v1`；值为 `{"cleared":{...}}`，只把 `true` 视为已通关。
- 部分异常 `{"cleared":{"level1":"yes","level2":true,"bogus":1}}` → 仅第二关显示「✓ 已通关」，第一关「未通关」，无报错。
- 损坏 JSON `{broken json`、`{"cleared":null}` → 两关均「未通关」，不抛异常。
- localStorage 读写抛异常（模拟隐私模式）→ 选择页仍正常渲染两张「未通关」卡片，控制台 0 报错（降级生效）。
- 证据：`edge.json` → `broken`，`b-routes.json` → `storageEdge`。

### 4.3 浏览器后退（bfcache）发现

- 真实 bfcache（不禁用 `--disable-back-forward-cache`）：从 `/`（两关未通关）进入第一关，期间写入 `{"cleared":{"level1":true}}`，按浏览器后退 → 页面从 bfcache 恢复旧 DOM，仍显示「未通关 / 未通关」；手动刷新后才显示「✓ 已通关 / 未通关」。详见 **P2-1** 与 `edge.json` → `bfcacheTrue`。
- 通过界面按钮「回到关卡选择」、地址栏重新进入、刷新均能读到最新标记，不受此问题影响。

## 5. 数值回归（真实键盘）

| 场景 | 入口 | 路线/选择 | 期望 行程/绕路/等待/求助 | 实测 | 故事顺序 | 其他 | 结果 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 第一关 A | `?mode=walkable` 直达 | F1-A / F2-A / F4-A / F5-A | `62′ / 350m / 47′ / 3` | `62/350/47/3` | F1→F2→F4→F5 | 额外点击 0；Top F5=22、F4=17 | ✅ |
| 第一关 B | `?mode=walkable` 直达 | F1-B / F6-A / F3-A / F5-B | `41′ / 1500m / 0′ / 0` | `41/1500/0/0` | F1→F6→F3→F5 | 额外点击 1；权重 F1=22、F6=18 与 F5=18 并列（F6 在前）、F3=4；视觉 `bikesState=cleared/self` | ✅ |
| 第二关 A | 第一关接续进入 + 「重新开始」后的 `?level=2` 直达 | F1-A / F2-A / F4-A / F5-A | `75′ / 1000m / 43′ / 2` | `75/1000/43/2` | F1→F2→F4→F5 | 额外点击 0；权重 F2=27、F5=24、F1=21、F4=19；Top F2/F5 | ✅ |
| 第二关 B | `?level=2` 直达 | F1-B / F3-A / F6-A / F5-B | `62′ / 1460m / 19′ / 1` | `62/1460/19/1` | F1→F3→F6→F5 | 额外点击 1；权重 F5=37.4、F6=25.2、F1=13、F3=9.6；紧凑结算 `is-compact=true` | ✅ |

- 过程入账抽查：第一关 A `9 → 21/0/12/1 → 27/350/12/1 → 42/350/27/2 → 62/350/47/3`；第一关 B `9 → 19/600/0/0 → 27/1100/0/0 → 31/1100/0/0 → 41/1500/0/0`；第二关 A `8 → 20/450/2/0 → 36/1000/6/0 → 53/1000/21/1 → 75/1000/43/2`；第二关 B `8 → 19/0/10/1 → 25/180/10/1 → 39/740/12/1 → 62/1460/19/1`。
- 证据：`flow-main.json`、`b-routes.json`，截图 `l1-settlement.png`、`l1-B-settlement.png`、`l2-settlement.png`、`l2-B-settlement.png`。
- 说明：第一关完整 A 跑的是 `?mode=walkable` 直达入口，`?level=1` / `?level=level1` 仅做路由冒烟；两者共用同一 `level1` 配置与 `WalkApp` 流程。第二关完整 A 跑的是 `?level=2` 直达（「重新开始」重载后）。

## 6. 无障碍与布局

### 6.1 关卡选择页键盘可达

- 初始焦点 `BODY`；`Tab` 顺序：`第一关卡片 → 第二关卡片 → BODY（浏览器循环） → 第一关卡片`；`Shift+Tab` 逆序：`第二关卡片 → 第一关卡片 → BODY`。两张卡片均为原生 `<button>`，`Enter` 均可触发（第一关 → `/?level=1`，第二关 → `/?level=2`）；鼠标点击第二关卡片同样生效。
- `:focus-visible`：两张卡片均命中，计算样式 `outline: solid 3px rgb(11,95,165) offset 3px`，背景切换为选中色；已通关状态下焦点环同样可见（[select-both-cleared-focus.png](test-evidence/level-select/select-both-cleared-focus.png)）。
- 卡片可读名称：`aria-label` 含关卡、标题、通关状态与「进入关卡」；`h1#wselect-title` + `aria-labelledby`；页面标题「一平方米 · 选择关卡」、meta 已切换。

### 6.2 对比度（WCAG AA 文本 ≥ 4.5:1；选择页全部达标）

| 元素 | 前景 / 背景 | 对比度 | 结果 |
| --- | --- | --- | --- |
| 选择页 kicker / 页脚 | `#475569` / `#faf5e3` | 6.94 | ✅ |
| 选择页标题 | `#182c47` / `#faf5e3` | 12.91 | ✅ |
| 选择页导语 | `#334155` / `#faf5e3` | 9.48 | ✅ |
| 关卡徽章 | `#182c47` / `#ffc42f` | 8.85 | ✅ |
| 未通关状态 | `#334155` / `#efe6cf` | 8.33 | ✅ |
| 已通关状态 | `#fffdf6` / `#1f6b4a` | 6.33 | ✅ |
| 卡片标题 | `#182c47` / 选中背景 `#fff3cf` | 12.73 | ✅ |
| 卡片说明 | `#334155` / 选中背景 `#fff3cf` | 9.36 | ✅ |
| 「进入关卡 →」 | `#0b5fa5` / 选中背景 `#fff3cf` | 5.94 | ✅ |

### 6.3 布局

- 1280×720：卡片两列完整显示、无滚动；已通关长状态不换行溢出（见截图）。
- 1024×768：卡片两列（各 370px）、选择卡 820×376 居中，无横向/纵向溢出。
- 390×844：单列（276px）两卡竖排，选择卡 342×635 完整位于视口内，`scrollWidth=390` 无横向溢出；仅布局抽查，未做触屏与真机性能测试。
- 证据：`a11y-extra.json`、`select-1024x768.png`、`select-390x844.png`。

### 6.4 结算页焦点与键盘

- 第一关结算：初始焦点在「继续，去学校」，`Shift+Tab` 可到「回到关卡选择」，`Enter` 触发对应动作；第二关结算：初始焦点在「回到关卡选择」，`Shift+Tab` 可到「重新开始」，`Enter` 触发对应动作。`Space` 与 `Enter` 共用同一处理分支（代码审查 + `Enter` 实测）。
- 遗留：结算弹层为 `role="dialog" aria-modal="true"`，但未做焦点陷阱；从最后一个按钮按 `Tab` 焦点落到 `BODY`（见 P3-2）。

### 6.5 减少动态效果

- `prefers-reduced-motion: reduce` 下 `.wlevel-card` 过渡为 `0s`；但 `.wselect-card` 仍有 `animation: wcard-in 0.22s`，因为选择页未加 `.w-reduced` 类且媒体查询未覆盖 `.wselect-card`（见 P3-1）。

## 7. 控制台与网络

- 主流程（第一关 A → 第二关 A → 重新开始 → 第二关 A → 选择页 → 刷新/往返）：`console.error = 0`、`pageerror = 0`、`requestfailed = 0`、HTTP ≥400 = 0；控制台仅有 Vite 连接 debug、Phaser banner 与软件 WebGL 回退 warning（环境相关）。
- 路由矩阵 12 个入口、选择页无障碍检查、B 路线两条、异常存储、鼠标选关、生产预览冒烟：均 0 报错、0 请求失败。
- bfcache 专项中控制台出现 1 条 Vite 开发服务器 HMR WebSocket 因页面进入 bfcache 断开的信息（`Page entered Back-Forward Cache`），属开发环境现象，非应用脚本异常。

## 8. Bug 清单（P0–P3）

| 编号 | 级别 | 问题 | 复现步骤 | 期望 | 实际 | 影响范围 | 是否阻塞 | 证据 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P2-1 | P2 | 浏览器后退从 bfcache 恢复关卡选择旧快照，已通关仍显示「未通关」 | 1. 打开 `/`（两关未通关）2. 进入第一关并通关（结算写入 `cleared.level1=true`）3. 按浏览器后退 | 选择页显示「第一关 ✓ 已通关」 | 恢复旧 DOM，两关均「未通关」；刷新后正确 | 仅浏览器后退/前进（bfcache）路径；结算按钮、刷新、多次界面往返均正常 | 否 | `edge.json` → `bfcacheTrue`（`afterBack.statuses=["未通关","未通关"]`，storage 已含 `level1:true`，`afterReload` 为 `✓ 已通关`） |
| P3-1 | P3 | 减少动态效果下选择页卡片仍有入场动画 | 开启系统/DevTools `prefers-reduced-motion: reduce` 后打开 `/` | 选择卡片无动画 | `.wselect-card` 仍执行 `wcard-in 0.22s`（`.w-reduced` 类仅 `WalkApp` 添加，选择页未加；媒体查询未覆盖 `.wselect-card`） | 选择页首屏 0.22s 动画 | 否 | `a11y-extra.json` → `reducedMotion` |
| P3-2 | P3 | 结算弹层无焦点陷阱（既有问题） | 第一关结算焦点在「继续，去学校」按 `Tab`；第二关结算焦点在「回到关卡选择」按 `Tab` | 焦点留在弹层按钮间循环 | 焦点落到 `BODY`（`Shift+Tab` 可回按钮） | 键盘用户可能需多按一次 Tab；不阻断操作 | 否 | `flow-main.json` → `l1SettlementTab`、`l2SettlementTab` |
| P3-3 | P3 | 交接文档未随分支更新 | 查看 `docs/handoff.md`、`docs/project-state.md`、`docs/conversation-handoff.md` | 与 README 一致：`/` 进选择页、第一关结算「继续，去学校」/「回到关卡选择」、第二关「重新开始」 | 仍写 `/` 直达第一关、按钮「完成 · 返回标题」 | 仅文档口径，不影响运行 | 否 | `grep` 结果；本分支仅更新 `README.md` |
| P3-4 | P3 | 选择页仍加载含 Phaser 的整包 | 打开 `/` 观察网络/构建产物 | 仅加载选择页所需轻量代码 | `main.ts` 静态引入 `WalkApp` → Phaser，生产单 JS 包 1.6MB（gzip ≈ 371KB），构建告警仍在 | 选择页首屏下载成本偏高；不启动 Phaser 实例 | 否 | `dist/assets/index-*.js`；`routing.json` `canvas:false` |

- P0：无。
- P1：无。

## 9. 未覆盖项（如实声明）

- 浏览器兼容矩阵：仅 Chrome 157 Headless（Linux）实测；Safari、Firefox、Edge、iOS Safari、Android Chrome 未测；Safari 真机与移动端触屏未覆盖。
- 移动端 390×844 仅做选择页静态布局抽查，未测触控点击、虚拟键盘、帧率与低端机性能。
- 未做长时间挂机、内存泄漏、帧率采样与资源加载失败降级专项（本分支未改加载器；既有降级逻辑未在本轮重新注入故障）。
- 回归仅跑两关 A 默认与 B 默认各一组；第一关 F4-B 换路、第一关其余 3 组组合、第二关 F4-B 换路与求助组合未在本分支重跑（依赖既有 main 测试基线）。
- 第一关完整 A 流程使用 `?mode=walkable` 入口；`?level=1` / `?level=level1` 只验证了直达开场说明，未单独再跑完整一局（同一配置/流程）。
- 结算页按钮的鼠标点击未单独实测（键盘触发走同一 click 处理函数；选择页鼠标点击已实测）。
- 真实读屏软件（VoiceOver/NVDA）未测；仅基于 DOM/ARIA/焦点与计算样式检查。
- 生产构建仅冒烟到开场说明，未在生产包完整跑一局；bfcache 专项在开发服务器环境验证（生产静态托管无 HMR WebSocket，但旧快照行为取决于浏览器 bfcache，未在生产包复测）。
- 无正式音频，暂停/存档/资料来源页等旧待办不在本分支范围，未复验。

## 10. 发布建议

1. 本分支功能与回归通过，可合入；P0/P1 均为 0。
2. 建议合并前顺手处理 P2-1：在 `mountLevelSelect` 监听 `pageshow`（`event.persisted`）或 `visibilitychange` 时重新读取 `localStorage` 并更新两张卡片的状态/`aria-label`（或每次显示时重新渲染卡片）。
3. P3-1 可在 `@media (prefers-reduced-motion: reduce)` 增加 `.wselect-card { animation: none; }`，或在选择页 root 上加 `w-reduced`。
4. P3-3 建议同步更新 `docs/handoff.md`、`docs/project-state.md`、`docs/conversation-handoff.md` 的入口与结算按钮口径。
5. 预览地址：`http://localhost:5173/`（关卡选择页；开发服务保持运行）。
