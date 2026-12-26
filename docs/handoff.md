# 《一平方米》交接文档

> 用途：下一个接手的 agent 只靠本仓库即可继续。  
> 当前基线：**`main` @ `9a13628`**（2026-12-27），两关均已定稿并合入 `main`，最新构建已发布到现有公开站点。  
> 状态口径：只写已落地或仓库/测试分支中有记录的事实；未验证项单独标注，不替负责人做决定。  
> 配套阅读：[docs/conversation-handoff.md](conversation-handoff.md)（需求、决策、反馈与卡点）、[docs/project-state.md](project-state.md)（状态摘要）、[docs/deploy.md](deploy.md)（线上发布步骤与部署平台）、[README.md](../README.md)（运行、玩法与数值表）。

## 0. 先读什么

1. 本文件：当前状态、实现要点、数值、测试结论、部署、分支、待办与下一步。
2. [README.md](../README.md)：安装运行、入口路由、操作、两关路线与数值表。
3. [docs/project-state.md](project-state.md)：一页状态摘要与已实现/待办清单。
4. [docs/conversation-handoff.md](conversation-handoff.md)：为什么是现在这样、负责人提过的要求与反馈。
5. **三份当前测试报告（已归档进 main 的 `docs/`，完整证据在同名 `test/*` 分支）**：
   - [test-report-level2-phase2.md](test-report-level2-phase2.md)：第二关 A/B/F4-B 与 B 结算页 P2-1 复验（`feat/level2-phase2 @ 94911b6`）。
   - [test-report-level-select.md](test-report-level-select.md)：关卡选择与第一关接续第二关复验（`feat/level-select @ 81b07f1`）。
   - [test-report-level2-blockers.md](test-report-level2-blockers.md)：第二关穿模/阻挡/引导线复验（`fix/level2-route-blockers @ a5322b4`）。
6. [docs/deploy.md](deploy.md)：线上站点、平台、构建与重新发布步骤、环境凭据与缺口。
7. 设计/美术归档：[docs/design/level2-b-route-spec-v1.2.md](design/level2-b-route-spec-v1.2.md)、[docs/design/walkable-level1-full-design-v1.md](design/walkable-level1-full-design-v1.md)、[docs/art/style-guide.md](art/style-guide.md)、[docs/art/manifest.csv](art/manifest.csv)。

> 归档说明：`docs/design/`、`docs/art/`、`docs/test-evidence/` 为设计原文/阶段证据；早期报告 `test-report-level2-phase1.md`、`test-report-f5-f6-props*.md` 是当时版本口径，当前状态以本文件、README、project-state 与代码为准。

---

## 1. 项目与当前状态

- **项目**：《一平方米》，浏览器 2D 等距叙事解谜（纯单机、无后端）。玩家坐轮椅出行，在无障碍摩擦点做选择；每点 A/B 两个办法，四类代价（时间 / 绕路 / 等待 / 求助）选择前可见；无失败、无倒计时，只记录这一路花掉的时间、绕路、等待与求助。
- **两关均已定稿并合入 `main`**：
  - 第一关「家 → 地铁站」：6 个摩擦点，A/B 与 F4-B 换路闭合，完整可玩。
  - 第二关「校门 → 教学楼」：A 路线 `F1→F2→F4→F5`、B 路线 `F1→F3→F6→F5`（按真实空间顺序：校门 → 侧门坡道 F3 → 侧门连廊 F6 → F5）、F4-B 换路；背景与 F1–F6 六张 CG、F3 清障净版补丁 v2 均已接入。
- **关卡选择与接续**：无参数 `/` 进关卡选择面板；第一关结算「继续，去学校」直达第二关；第二关结算「回到关卡选择 / 重新开始」；通关标记存 localStorage。
- **穿模修复**已合入 `main`（`a5322b4`，基于 `1211611`）：F2 围挡/锥桶/坑洞、F4 坡道扶手与新锚点、F6 立柱、F3 车堆/坡道边界、F2→F4 新引导线；门控未解锁仍拦路，P0–P3 全 0。
- **评审期保守优化**已合入 `main`（`9a13628`，父 `a5322b4`）：关卡选择页首屏按需加载（首屏只加载 `index-*.js` 6.84 kB / gzip 3.10 kB；进入关卡后才动态加载 `levels-*.js` + `WalkApp-*.js`，加载期显示轻量占位、失败可重新加载）+ 结算页 Tab 焦点陷阱；两关玩法、数值、文案、视觉未改。
- **线上站点已更新到最新 `main`**：https://37rpku2lg9g7na74sut.traesite.cn/ （`/` 为关卡选择，`?level=2` 第二关，`?mode=walkable` 第一关；详见第 8 节与 `docs/deploy.md`）。
- **技术栈**：TypeScript + Vite 6 + Phaser 3（Canvas 渲染器）；无后端、无路由库、无状态管理库；构建为纯静态 `dist/`。
- **目标平台**：桌面 Chrome 优先；Chrome Headless 自动化实测通过；Safari / Firefox / Edge 与 iOS/Android 真机触屏、帧率**未覆盖**。

### 参赛背景（负责人信息，不在仓库记录账号）

- TRAE AI 全国大学生创造力大赛 · 社会公益赛道（论坛标签「社会公益2」）；作品帖已于 2026-12-25 提交，**现已公开可见**（`forum.trae.cn/t/topic/618140`，分类 45）；标题 `【社会公益】《一平方米》：9 分钟的路，坐轮椅的人为什么要走 62 分钟？`；不重复发帖、评审期不修改作品帖内容。
- 赛事进程：作品提交 2026-11-18 至 12-25 已截止；**作品评审 2026-12-25 至 2027-01-08 进行中**（评委访问体验地址）；决赛路演 2027-01 中旬；账号由负责人掌握。

---

## 2. 已定基调与表达底线

- **视觉**：游戏内 D 卡通等距，关键节点 E 卡通 CG；允许现实复杂度（杂物、临时修补、磨损、矛盾标识），主障碍必须可读；不做肢体冲突、辱骂、真实品牌、可读文字。
- **归因**：障碍来自城市与设施还没做到，**归因放在环境与门槛上，不放在坐轮椅的人身上**；称呼用「坐轮椅的人 / 轮椅使用者」，**避免「轮椅群体」**；不怜悯、不励志、不说教、不元语言。
- **不把没修好的障碍伪装成修好**：`curbState: missing`、`bikesState` 仅清障后 `cleared`、`aElevatorState / platformLiftState: out_of_service`、`bridgeState: stairs_only` 均保持原状。
- **来源**：第一关点绑定 `sourceIds` S1–S6（README「资料来源」）；第二关 F1–F6 `sourceIds` 仍为 `['待核实']`（F3/F6 总体「部分核实」，不写成已核实）；游戏内资料来源页未建。
- **生图**：统一由负责人执行（seedream），Agent 只写生图单；现有美术为 seedream 生成，许可证「商用条款待确认」，商用前需负责人确认平台条款。

---

## 3. 入口、路由与本地启动

- **入口路由**（`src/walkable/main.ts` 的 `resolveEntryFromSearch()`）：
  - `/`（无参数）→ 关卡选择面板（不启动 Phaser 实例，但仍加载含 Phaser 的主包）；
  - `/?mode=walkable`、`/?level=1`、`/?level=level1` → 第一关；
  - `/?level=2`、`/?level=level2` → 第二关；
  - 未知 `level` 值或空值按旧行为回落第一关；`level` 优先于 `mode`。
- **旧 DOM 原型 / 旧 Phaser 场景已删除**：`src/app/`、`src/game/`、`src/scenes/`、`src/config.ts`、`src/style.css` 不再存在；旧暂停/存档/静音/资料来源页不可复用。
- **通关标记**：`localStorage` key `yipingfangmi.level-progress.v1`，结构 `{ cleared: { level1: true, level2: true } }`（`src/walkable/progress.ts`）；结算页展示时写入；`/` 读取并显示「已通关 / 未通关」，在 `pageshow(event.persisted)` 与 `visibilitychange` 时重算（修复 bfcache 后退旧快照）。
- **本地启动**（Node 18+，推荐 20/22）：

```bash
npm ci                 # 或 npm install
npm run dev            # 默认 http://localhost:5173/
npm run typecheck      # tsc --noEmit
npm run build          # 类型检查 + vite build → dist/
npm run preview        # 本地预览生产构建，默认 4173
```

- 需要给负责人预览且服务要常驻时：在仓库根目录 `nohup setsid npm run dev -- --host 0.0.0.0 --port 5173 > /tmp/aly-dev/vite.log 2>&1 &`，确认 `curl -I http://localhost:5173/?level=2` 返回 200。本机地址：`http://localhost:5173/`、`http://localhost:5173/?level=2`、`http://localhost:5173/?mode=walkable`。
- **每次接手先验证**：`npm ci` → `npm run typecheck` → `npm run build` → `npm run dev`，走一遍 `/` → 第一关 A →「继续，去学校」→ 第二关 A/B/F4-B，确认与线上一致后再改代码。

---

## 4. 当前实现

### 4.1 第一关「家 → 地铁站」（`src/walkable/levels/level1.ts`）

- 6 个摩擦点：F1 单元门台阶、F2 小区正门缘石、F3 B 口共享单车堵坡道、F4 A 口直梯停运、F5 站厅升降平台停运、F6 侧门天桥无坡道。
- 路线：A `F1→F2→F4→F5→站台`；B `F1→F6→F3→F5→站台`（故事顺序同）；F4-B 换路 `F1→F2→F4-B→F5`（不经过也不补算 F3）；回头不重触发/不计费。
- 开场说明、HUD 四项计数、任务指引卡、路线步骤条、橙黄虚线路径 + 头顶箭头、抵达页、简洁结算、等待卡/CG、素材降级与重试、减少动态效果、全键盘可达均已在第一关验证。

### 4.2 第二关「校门 → 教学楼」（`src/walkable/levels/level2.ts`）

- 六个摩擦点：F1 校门入口闸机/石墩、F2 主校道施工围挡、F3 侧门坡道被电动车堵、F4 教学楼主入口坡道门被锁、F5 教学楼电梯停运、F6 侧门连廊只有台阶。
- **A 路线**：`F1→F2→F4→F5`（故事顺序同）。
- **B 路线**：`F1→F3→F6→F5`（负责人拍板按真实空间顺序，不再用设计里的 F6→F3；F1-B、F4-B 已开放）。
- **F4-B 换路**：`F1-A / F2-A / F4-B / F5-A`，直接到 F5，**不经过也不补算 F3/F6**。
- **F3 清障**：`F3_BIKES_BLOCK` 放在 `rampBlocker`，清障前封坡口；选 A/B 后 `setRampOpen(true)` 放行并显示净版补丁；`prop-f3-ramp-clear.png`（v2 素材侧后期返修版，400×348，直通 alpha，四边 28px 羽化已烘焙，锚点中心 `(200,174)` ↔ 世界 `(1760,954)`，左上 `(1560,780)`，depth 0.5，缩放 1.0，懒加载半径 360）；加载/解码失败隐藏补丁回退车堆底图并提示降级。
- **F6 → F5**：F6 处理后 0.8s fade 落位 `F4_LOBBY_LANDING (1314,498)` 再走到 F5（不是直接走通侧门）。
- **等待卡**：`defaultWaitCard()` 已补 `extraMin`，F1-A/F2-A/F2-B/F5-B/F1-B/F4-B/F6-A 均正确报行程；F1-B/F3-B/F6-B 使用定稿 `waitCard`；等待只展示区间、计数器与权重用基线。
- **F3/F6 文案、结算故事、面板、已解决标记、等待卡/操作卡、任务指引与步骤条**均已与 v1.2 数值逐字对齐；B 故事顺序 `F1→F3→F6→F5`；F3-A 另有「额外点击 1」。
- **第二关美术适配**：角色缩放 0.08（脚底碰撞盒仍 24×16；标记环/标签/NPC/轮辐/阴影共用 visualScale≈0.519，标签最小 12.5px）；CG 安全区 `clip-path: inset(8% 0 10%)`（顶部 8% / 底部 10% 深色带承载跳过条与独白，独白 22px/1.35 两行；轮椅下轮与底区前景仍可能被部分裁切）；画布底色 `#FEF4E8` 与背景纸面衔接；F2/F3/F6 道具/补丁按半径/距离懒加载。
- **B 路线结算页**：第二关且故事含 F3/F6 时结算层加 `.is-compact`（`WalkApp.ts`），收紧纵向留白约 95px；1280×720 / 1024×768 / 640×360 下 `clientHeight=scrollHeight=616`、按钮首屏完整无滚动；A 路线与 F4-B 不命中紧凑样式，保持原布局。

### 4.3 穿模修复（`a5322b4`，基于 `1211611`）

问题：负责人试玩发现角色可穿过 F2 橙色围挡、旧引导线沿建筑立面锁闭玻璃门/墙基走并跨坡道扶手，路线逻辑不对。修复只改几何/阻挡/引导线，**未改路线顺序、摩擦点文案与数值**：

1. **F2 围挡**：`F2_HOARD_BLOCK` 按背景像素重画，覆盖围挡面板 + 黄黑警戒带下沿 + 底脚；新增 `F2_CONE_BLOCKS`（3 只锥桶底座）；留出围挡左端缺口作为绕行入口。
2. **F2 坑洞**：扩大 `F2_TRENCH_BLOCK` 覆盖围挡右端后方露出的泥土/木板区。
3. **F2→F4 新走法**：重写 `DETOUR_CROSS_WEST` / `DETOUR_WEST` / `DETOUR_CROSS_BACK` 与 `GUIDE_TO_F4`（13 点）：从 F2 锚点向左绕过围挡左端 → 贴围挡后方道路东行（点 `(810,592)` 起）→ 到坡道下口 `(1000,662)→(1045,662)` → 沿踏面 `(1105,632)` 上行至新锚点。引导线不再经过建筑立面墙/门、不跨扶手。
4. **F4 坡道**：新增 `F4_RAMP_RAIL_FAR` / `F4_RAMP_RAIL_NEAR` 阻挡两侧下半段扶手，与坡顶既有 `F4_LOBBY_RAIL_*` 衔接，仅保留坡道下口；**F4 锚点由 `(1238,602)`（挡墙/扶手外）内移到坡道踏面 `(1160,600)`**；F4 自动触发在沿引导线上行至约 `(1111.4,625.4)`、`dist≈54.8 / front56=true` 时发生（从侧面贴近需按 `E`，沿用既有交互规则）。
5. **F6 连廊**：新增 `F6_COLUMN_BLOCKS`（雨棚三根立柱底座）；台阶本体原已阻挡。
6. **F3 坡道**：扩大 `F3_BIKES_BLOCK` 覆盖整排车堆；收紧 `F3_RAMP_NET` / `F3_RAMP` 到真实坡道铺装面（右缘不再越出白边/挡墙）；`GUIDE_TO_F3_FROM_F1B` 改从坡道下口进入。
7. **门控复核**：F1 未解锁不能进校门；F2 未解锁不能到围挡后方/坡道/F4；F3 未解锁被车堆挡住不能到 F6；F4 未解锁不能到 F5。F1 石墩/闸机/岗亭/围栏原本已阻挡，未改。

### 4.4 关卡选择、结算接续与进度

- `src/walkable/levelSelect.ts`：`/` 轻量选择页，两张原生 `<button>` 卡片（第一关 家→地铁站 / 第二关 校门→教学楼），显示「已通关 / 未通关」；`Tab`/`Shift+Tab` 切卡、`Enter` 进入、鼠标点击可用、`:focus-visible` 焦点环可见；首屏只加载入口 JS（`9a13628` 起按需加载，不加载 Phaser/关卡分包，进入关卡后才动态 `import()`）；`prefers-reduced-motion` 下关闭选择卡片入场动画。
- 结算按钮：第一关「继续，去学校」（`wsettle-next-btn`，主按钮）→ `/?level=2`；「回到关卡选择」（`wsettle-select-btn`）→ `/`。第二关「回到关卡选择」（主按钮）→ `/`；「重新开始」（`wsettle-restart-btn`）→ 重载 `/?level=2` 并清空本局状态、保留通关标记。
- 结算焦点陷阱（`9a13628`）：结算阶段拦截 `Tab` / `Shift+Tab`，焦点只在 `.wsettle-actions` 内按钮间循环；初始焦点为第一关「继续，去学校」、第二关「回到关卡选择」（`wsettle-next-btn ?? wsettle-select-btn`）。
- 切关统一整页跳转，计数器、故事顺序、已解决标记、等待卡/CG 记录、面板状态全部重置。

### 4.5 目录与关键文件

```text
.
├── index.html                    # 仅元信息 + /src/main.ts
├── package.json / package-lock.json
├── tsconfig.json / vite.config.ts（base: './'）
├── public/art/                   # 运行资源：两关背景、角色、CG、道具、F3 补丁 v2、manifest（7 列 UTF-8 BOM+CRLF）、style-guide
├── docs/
│   ├── handoff.md / conversation-handoff.md / project-state.md / deploy.md
│   ├── test-report-level2-phase2.md / test-report-level-select.md / test-report-level2-blockers.md
│   ├── test-report-level2-phase1.md / test-report-f5-f6-props*.md（历史口径）
│   ├── design/                   # 第一关设计单、第二关 v1.2 规格
│   ├── art/                      # 美术 manifest/风格/生图单归档
│   └── test-evidence/            # 阶段截图/证据（各 test/* 分支有更完整证据目录）
└── src/
    ├── main.ts → walkable/main.ts
    └── walkable/
        ├── main.ts               # 入口路由：/ 选择页；?level=? / ?mode=walkable 动态 import WalkApp + 关卡配置（含占位/失败重试）
        ├── levelSelect.ts        # 关卡选择面板、bfcache/visibilitychange 刷新旧标记、整页跳转
        ├── progress.ts           # 通关标记 localStorage（yipingfangmi.level-progress.v1）
        ├── WalkApp.ts            # DOM 控制层：开场/任务指引/HUD/面板/等待卡/CG 安全区/转场/到达/结算（含紧凑 B 布局）/键盘焦点防误触/结算焦点陷阱
        ├── WalkScene.ts          # Phaser 场景：背景、角色与缩放、y 遮挡、滑动碰撞、镜头、路径/箭头、道具/补丁懒加载与失败回退
        ├── levels/
        │   ├── meta.ts           # 关卡元信息（LEVEL_ORDER / LEVEL_META）与轻量入口路由，不依赖关卡配置与引擎
        │   ├── index.ts          # 关卡注册表与旧入口解析（转出 meta 符号）
        │   ├── types.ts          # 关卡配置类型
        │   ├── level1.ts / level2.ts  # 两关全部数据：世界几何、点位、选项、文案、资产
        ├── frictions.ts          # 权重/排序/汇总（数据来自关卡配置）
        ├── world.ts              # 视口/碰撞/触发几何（24×16 脚底盒、canStand 等）
        ├── state.ts              # 四计数器与基础值（BASE_MINUTES=9）
        ├── types.ts              # 场景与控制层接口
        └── walkable.css          # 全局 reset + 逻辑叠层样式 + 结算紧凑样式 + 减少动态效果
```

---

## 5. 玩法与数值（实测闭合）

### 5.1 第一关（基准 9 分钟）

| 场景 | 组合 | 行程 | 绕路 | 等待 | 求助 | 备注 |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| A 默认 | F1-A / F2-A / F4-A / F5-A | **62′** | **350m** | **47′** | **3** | 故事 F1→F2→F4→F5 |
| B 默认 | F1-B / F6-A / F3-A / F5-B | **41′** | **1500m** | **0′** | **0** | 额外点击 1；故事 F1→F6→F3→F5 |
| F4-B 换路 | F1-A / F2-A / F4-B / F5-A | **54′** | **700m** | **32′** | **2** | F3 未计费 |
| 求助组合 1 | F1-A / F2-B / F4-B / F5-B | **41′** | **750m** | **15′** | **2** | — |
| 求助组合 2 | F1-B / F6-B / F3-B / F5-A | **47′** | **600m** | **28′** | **3** | — |

### 5.2 第二关（基准 8 分钟，v1.2 现实口径；等待只展示区间、计数用基线）

| 场景 | 组合 | 行程 | 绕路 | 等待 | 求助 | 故事顺序 |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| A 默认 | F1-A / F2-A / F4-A / F5-A | **75′** | **1000m** | **43′** | **2** | F1→F2→F4→F5 |
| B 默认 | F1-B / F3-A / F6-A / F5-B | **62′** | **1460m** | **19′** | **1**（额外点击 1） | F1→F3→F6→F5 |
| F4-B 换路 | F1-A / F2-A / F4-B / F5-A | **76′** | **1660m** | **31′** | **1** | F1→F2→F4→F5（不补算 F3/F6） |
| 求助组合 1 | F1-A / F2-B / F4-B / F5-B | **72′** | **1830m** | **22′** | **1** | F1→F2→F4→F5 |
| 求助组合 2 | F1-B / F3-B / F6-B / F5-A | **52′** | **0m** | **43′** | **4** | F1→F3→F6→F5 |

- 第二关单项（基线 / 内部权重，权重按公式计算）：F1-A +450m/+12′（含等待 2′）21.0；F1-B 慢行 1′+等待 10′+求助 1，13.0。F2-A +550m/+16′（含等灯 4′）27.0；F2-B 慢行 1′+等待 10′（展示 7–15′）+求助 1，13.0。F3-A +6′/+180m/额外点击 1，9.6；F3-B 等待 3–7′（按 5′）/求助 1，7.0。F4-A 慢行 2′+等待 15′（展示 10–25′）/求助 1，19.0；F4-B +660m/+18′（含等待 3′），31.2。F5-A 等待 22′（展示 15–35′）/求助 1，24.0；F5-B +720m/+23′（含等待 7′），37.4。F6-A +560m/+14′（含等灯 2′，展示 1–4′），25.2；F6-B 等待 6′（展示 4–8′）/求助 1，8.0。完整表与权重见 `docs/design/level2-b-route-spec-v1.2.md`、`README.md` 与 `src/walkable/levels/level2.ts`。
- 权重公式仅内部/调试保留：`步行额外分钟 + 等待分钟 + 0.02×绕路米数 + 2×求助次数`；HUD 与结算 UI 不展示权重。
- 所有分支均通向终点，无死路；回头不重触发、不重复计费；F3-A 额外点击不计入权重。

---

## 6. 美术与几何

- **资产**（`public/art/`，来源/作者/许可证见 `manifest.csv`，7 列 UTF-8 BOM+CRLF）：
  - 第一关：`level1-bg-2x1.jpg`、四向 2 帧角色 `hero-*-2f.png`（1680×1040，锚点 A(420,1000)/B(1260,1000)）、CG `cg-f2-unit-door.jpg`、`cg-f4-curb-closeup.jpg`、`cg-f5-bikes-closeup.jpg`、`cg-f6-subway-stairs.jpg`、`cg-f7-lift-stopped.jpg`、`cg-f8-overpass-stairs.jpg`、道具 `prop-f5-lift-platform.png`、`prop-f6-overpass-stairs.png`。
  - 第二关：`level2-bg-2x1.jpg`、CG `cg-f1-gate-turnstiles.jpg`、`cg-f2-campus-construction.jpg`（第一轮原图，不改动）、`cg-f3-side-ramp-ebikes.jpg`、`cg-f4-locked-ramp-door.jpg`、`cg-f5-elevator-stopped.jpg`、`cg-f6-side-corridor-stairs.jpg`、F3 清障补丁 `prop-f3-ramp-clear.png`（v2 素材侧后期返修版，SHA-256 `213d389c…4027`）。
- **第二关几何**：`level2.ts` 为唯一数据源；基础来自 `art/level2-assets @ 9002daa` r1 几何，并由 `a5322b4` 按背景像素校准阻挡与引导线（见 4.3）；锚点：F1 `(366,908)`、F2 `(855,745)`、F3 `(1540,1182)`、F4 `(1160,600)`、F5 `(1380,504)`、F6 `(1595,795)`，出生点 `(210,834)`，F1-B 落点 `(1400,1230)`，F4_LOBBY_LANDING `(1314,498)`。脚底碰撞盒 24×16；改背景或做 2:1 网格需重校全部多边形/锚点/引导线。
- **已接受的美术偏差**（不阻塞）：第二关背景门高低于原规范（角色已缩到 0.08）；F5 维护带被画成金属链；F3/F6 侧门邻近；多张 CG 人物偏大、底区压线被安全区裁掉部分轮椅下轮/前景；影子朝右上；F6 CG 阶数与道具 9 级不一致、顶棚上沿被裁；F5 CG 为直梯轿厢。详见 README「第二关美术已知偏差」。
- **素材授权**：seedream AI 生成，商用条款待确认（负责人执行生图与商用确认）。

---

## 7. 测试结论与证据

### 7.1 三份当前报告（路径与结论）

1. **`docs/test-report-level2-phase2.md`**（对象 `feat/level2-phase2 @ 94911b6`，完整证据 `test/level2-phase2` 分支 `docs/test-evidence/level2-phase2/`）
   - 结论：**可发布**。P0=0、P1=0（F3 净版补丁 v2 P1-1 已于 `eb47bcf` 关闭）；B 结算页 P2-1 已关闭——1280×720 / 1024×768 / 640×360 均 `clientHeight=scrollHeight=616`、按钮首屏完整不滚动；A/F4-B 原布局无退化。
   - 数值：B 默认 `62′/1460m/19′/1`（额外点击 1，故事 F1→F3→F6→F5）、A `75′/1000m/43′/2`、F4-B `76′/1660m/31′/1`；控制台 0 报错。
   - 遗留（非阻塞）：原 r1 的 F2 绕行落点未接线、终点 `triggerRect`/F5 教室落点未接线；1 项 P3 观察（F1/F2 从侧下方贴近需按 `E` 或再前进一步自动弹面板）；F3/F6 来源待核实、路侧电动车小道具未绘制、无暂停/存档/静音/来源页、移动端/Safari 未验。
2. **`docs/test-report-level-select.md`**（对象 `feat/level-select @ 81b07f1`，完整证据 `test/level-select` 分支 `docs/test-evidence/level-select/`）
   - 结论：**可发布**，P0=0、P1=0；路由矩阵 12 入口、第一关→第二关干净接续、第二关双按钮、通关标记读写/刷新/往返、A/B 数值、选择页键盘可达与对比度、生产预览冒烟均通过。
   - 报告内 P2-1（bfcache 后退旧快照）、P3-1（减少动态效果选择卡片仍有动画）、P3-3（交接文档漂移）已在 `1211611` 与后续文档更新处理；**P3-2 结算弹层焦点陷阱、P3-4 选择页整包约 371KB（gzip）已在 `9a13628` 关闭**。
3. **`docs/test-report-level2-blockers.md`**（对象 `fix/level2-route-blockers @ a5322b4`，完整证据 `test/level2-blockers` 分支 `docs/test-evidence/level2-blockers/`）
   - 结论：**通过，可合入；P0=P1=P2=P3=0**。F2 围挡/锥桶/坑洞、F2→F4 墙面/扶手、F4 新锚点与扶手、F6 三根立柱、F3 车堆/坡道右缘均「站不进去、穿不过去」；F1/F2/F3/F4 门控保持；A `75′/1000m/43′/2`、B `62′/1460m/19′/1`（额外点击 1）、F4-B `76′/1660m/31′/1` 真实键盘跑通；8 条引导线逐 2px 共 **1091 采样点全部可站**；1x/0.5x 截图无穿帮；控制台 0 报错。
   - 非缺陷观察：O1 锥桶 2/3 与坑洞前沿本来无可走多边形（双保险）；O2 F4 自动弹面板需从坡道下口正面进入（沿用交互规则）。

### 7.2 合入后 main 冒烟与线上核验（2026-12-26）

- `main @ a5322b4`：`npm run typecheck`、`npm run build` 通过（仅有 chunk >1600kB 告警）。
- 真实键盘：第二关 A `75′/1000m/43′/2`（故事 F1→F2→F4→F5）；第二关 B `62′/1460m/19′/1`（额外点击 1，故事 F1→F3→F6→F5）；围挡前从 F2 锚点向上推挤停在 `(805.6,715.7)`，绕行后方向旧穿模点推挤停在 `(1004.6,556.1)`，均未穿入围挡/墙面；第一关 `?mode=walkable` 可进可走；关卡选择 `/` 两卡片正常、点击第二关进入 `?level=2`；控制台 0 报错。
- 线上：已部署 `main @ a5322b4`（部署 ID `dep_6b2fe0a0f77aef4776925016`），`https://37rpku2lg9g7na74sut.traesite.cn/` 返回的 `index.html` 引用最新 `assets/index-C3PcWMJf.js`，`?level=2` 与 JS/CSS 资源均 200。
- 评审期保守优化冒烟（`9a13628`，2026-12-27）：`npm run typecheck`、`npm run build` 通过（`index-*.js` 6.84 kB + `levels-*.js` 73.69 kB + `WalkApp-*.js` 1,556.99 kB + CSS 27.75 kB，无体积告警）；本地预览与线上 CDP 无头 Chrome 均验证 `/` 两卡片、首屏只加载 `assets/index-BLQw1Qxj.js`（6,838 B）与 CSS、点击第一/第二关与 `?mode=walkable` 进入开场任务说明、控制台 0 报错；结算焦点陷阱两关 Tab/Shift+Tab 循环序列 PASS；线上 `index.html` 引用 `assets/index-BLQw1Qxj.js`，`levels-BzoL77LR.js` / `WalkApp-C6HV9weh.js` 均 200 且字节数与本地 `dist/` 一致。游戏逻辑、数值、文案与视觉未改。
- 测试脚本目前在临时目录运行，未入库；`docs/test-evidence/level2-blockers-fix/` 存有 1x/0.5x 穿模修复前后对比截图；`test/*` 分支保留完整 JSON/截图证据。

### 7.3 未验证 / 未覆盖（如实）

- Safari、Firefox、Edge、iOS Safari、Android Chrome 未测；移动端触屏、虚拟键盘、帧率与低端机性能未测（仅选择页 390×844 静态布局抽查）。
- 真实读屏软件（VoiceOver/NVDA）未测；对比度仅选择页有系统检查记录，其余为设计审查。
- 无正式音频；无暂停/存档/静音；无资料来源页；第二关 F1–F6 来源仍「待核实」。

---

## 8. 部署与线上状态

- **平台**：TRAE 一键部署（deployment 插件，`traesite.cn` 静态站点 `static-web`）。仓库内**无** Vercel / Netlify / Cloudflare 配置、无 CI workflow、无部署脚本；`origin` 为 GitHub `https://github.com/J-sen0/ALY.git`（仅代码托管，推送用会话 `GH_TOKEN`）。详细排查与步骤见 [docs/deploy.md](deploy.md)。
- **线上地址（公开）**：https://37rpku2lg9g7na74sut.traesite.cn/
  - 站点名：`ALY - Home to Subway Station`（第一关时期名称，未改名）；站点 ID `37rpku2lg9g7na74sut`；访问权限 public。
  - **最新部署 ID**：`dep_6b2feb244bc665d7f3a44e55`（2026-12-27，成功，部署 `main @ 9a13628` 的完整 `dist/`；静态资源 22,794,660 B ≈ 21.74 MB，限额 1 GB；线上 `index.html` 引用 `assets/index-BLQw1Qxj.js`）；上一次 `dep_6b2fe0a0f77aef4776925016`（`main @ a5322b4`）。
  - 线上入口：`/` 关卡选择、`/?level=2` 第二关、`/?mode=walkable` 或 `/?level=1` 第一关；历史部署（如 `dep_6b2d193c2a0daa3a57ea0d55` 第一关旧构建）仍保留在平台历史中。
- **重新发布**：`npm run build` → 用 deployment skill 的 `trae-deploy` 向原站点 ID 创建 `static-web` 部署（临时目录准备 `public/`，`execution-config` 为 `{}`）→ `deployments wait` → 调 `show_deployment_card` → 核验线上资源 hash → 更新 `docs/deploy.md` 与各文档。需要当前会话支持 TRAE 部署运行环境（`TRAE_*`/`ICUBE_*` 由运行时注入，不要自行设置）；若返回 `INVALID_RUNTIME_CONTEXT`/`MISSING_RUNTIME_CONTEXT`，换支持部署的新会话或由负责人在 TRAE 手动一键部署 `dist/`。**仅文档改动不需要重新部署；代码/资源改动后必须重新发布。**
- **备选**：`dist/` 为纯静态（`base: './'`、查询参数路由、无需重写），可直接部署到任意静态托管。

---

## 9. 已知非阻塞待办（按优先级/类别）

1. **F2 落点保护**：F2 绕行落点 `(935,525)`（仅 `f2DetourOpen` 内可站）当前仍为 `advance` 未接线；`placePlayer` 失败仅 DEV warn（原 r1 P2-4 / phase2 P2-2）。
2. **终点触发框与 F5 教室落点**：`triggerRect (1882,692,96,64)` 与 `F5_CLASS_LANDING (1930,724)` 未接线、当前为孤岛；F5 仍直接 `finish`（原 r1 P2-5 / phase2 P2-3）。
3. **F3 路侧电动车小道具**：F3 清障后「路侧仍留 1–2 辆电动车」未绘制（按规格另议）。
4. **资料来源页与 sourceIds**：游戏内来源页未建、S 编号未分配；第一关 `frictions.ts` 的 S1–S6 仅数据层；第二关 F1–F6 `sourceIds` 仍 `['待核实']`（F3/F6 总体部分核实，不写成已核实）。
5. **Safari / Firefox / Edge 与移动端未覆盖**：真机、触屏、iOS/Android 帧率未测。
6. **体验缺口（非阻塞当前发布）**：无正式音频、无静音、无暂停、无存档/继续；F6 后进 F5 为 fade 落位而非直接走通侧门；无自定义域名/自动 CI 部署；站点显示名 `ALY - Home to Subway Station` 仍为第一关时期名称（未改名）。
7. **验收观察**：F1/F2 从侧下方贴近需按 `E` 或再前进一步才自动弹面板；F4 从正面扇区沿引导才自动弹，侧面需按 `E`（沿用规则）。
8. **素材与赛事**：seedream 商用条款待确认；美术已知偏差已接受，若重出需同步 manifest、几何与角色比例；作品帖已公开可见（topic 618140），评审进行至 2027-01-08。
- （已关闭）结算焦点陷阱（P3-2）与选择页整包（P3-4）已在 `9a13628` 修复：结算 Tab/Shift+Tab 在按钮间循环；选择页首屏只加载 6.84 kB 入口 JS，进入关卡才加载 `levels`/`WalkApp` 分包，构建无体积告警。

---

## 10. 分支清单与 main 提交

- **当前 `main`**：`9a13628`（`perf: 选择页首屏拆分按需加载 + 修复结算页焦点陷阱`，直接提交 main），其父 `a5322b4`（`fix: 校准第二关围挡/扶手/立柱阻挡与引导线`），再往前 `1211611`（bfcache/减少动态效果修复）、`81b07f1`（关卡选择与接续）、`514bf54`（第二关定稿文档）等。
- **已合入 main 的主要分支（可保留作历史，不要回滚）**：
  - `feat/level2-phase1` @ `adb04e3`（第二关 A 路线可走切片）
  - `feat/level2-phase2` @ `94911b6`（B 路线 F3/F6、F4-B、F3 补丁 v2、B 结算紧凑布局）
  - `feat/level-select` @ `81b07f1`（关卡选择、第一关接续第二关、第二关双按钮；其 P2-1/bfcache 修复在 `1211611`）
  - `fix/level2-route-blockers` @ `a5322b4`（穿模修复；远程分支头 `fed2623` 仅为之后的 `.attachments/` 快照提交，未带入 main）
  - 更早：`feat/level-registry`、`feat/f5-lift-platform` 等。
- **测试分支（只读复验产物，不要直接合并/改写）**：
  - `test/level2-phase2`（`docs/test-report-level2-phase2.md` + 完整证据）
  - `test/level-select`（`docs/test-report-level-select.md` + 完整证据）
  - `test/level2-blockers`（`docs/test-report-level2-blockers.md` + 完整证据）
  - `test/level2-r1`（r1 复验历史）
  - 三份当前报告已复制进 main 的 `docs/`；对应 `docs/test-evidence/level2-phase2|level-select|level2-blockers/` 完整证据目录仍在各自 `test/*` 分支。
- 其它远程分支：`docs/*`（第二关设计/来源/美术生图单归档）、`art/level2-assets`（r1 美术与几何归档）、`trae/agent-*`（历史会话分支，可忽略）。

---

## 11. 下一步建议顺序

1. **接手先验证**：`npm ci` → `npm run typecheck` → `npm run build` → `npm run dev`，打开 `/` 走第一关 A →「继续，去学校」→ 第二关 A/B/F4-B，确认与线上一致；用 `docs/test-report-level2-blockers.md` 的检查点抽查围挡/坡道/立柱/车堆。
2. **按优先级清非阻塞待办**：① F2 落点保护与终点触发框/F5 教室落点接线（改后需重跑 A/B/F4-B 与 BFS 门控）；② 资料来源页与 `sourceIds` 核实/S 编号（不得写成已核实）；③ F3 路侧电动车小道具；④ 真机/移动端走查；⑤ 正式音频/暂停/存档/静音（如团队决定需要）。选择页拆包与结算焦点陷阱已在 `9a13628` 完成。
3. **真机与兼容**：Safari/Firefox/Edge、iOS/Android 触屏与性能走查；新增自动化尽量入库或记录可复跑脚本。
4. **部署同步**：代码/资源改动后按 `docs/deploy.md` 重新发布到原站点并核验资源 hash；仅改文档不重部署；每次更新 `docs/deploy.md` 的最新部署 ID 与 `main` 提交。**评审期（至 2027-01-08）除阻塞问题外不再改动站点与作品帖。**
5. **赛事跟进**：作品帖 `forum.trae.cn/t/topic/618140` 已公开可见，评审 12-25 至 2027-01-08；不要重复发帖、不修改作品帖内容；若改文案继续遵守「坐轮椅的人 / 轮椅使用者、环境归因、不卖惨」。

---

## 12. 快速定位（常用改动点）

- 文案 / HUD / 面板 / 到达 / 结算 / 紧凑 B 布局：`src/walkable/WalkApp.ts`（`SETTLEMENT_STORY`、`MISSION_*`、`showSettlement`、`showArrival`、`showBriefing`、`compactSettlement`）。
- 键盘、防误触、bfcache 刷标记：`WalkApp.ts`（`onKeyDown` 含结算 Tab 焦点陷阱、`PANEL_INPUT_GUARD_MS`、`openedOnce`、`briefOpenedAt`、`panelOpenedAt`）；`levelSelect.ts`（`syncClearedMarks`、`pageshow`、`visibilitychange`）；`progress.ts`；入口按需加载与占位/失败重试在 `src/walkable/main.ts`，关卡元信息与轻量路由在 `levels/meta.ts`。
- 两关数值 / 选项 / 文案 / 几何 / 引导线：`src/walkable/levels/level1.ts`、`level2.ts`；入口与元信息：`levels/index.ts`。
- 权重、排序、汇总：`src/walkable/frictions.ts`；计数器基础值：`state.ts`（`BASE_MINUTES = 9`）。
- 碰撞/触发/脚底盒：`src/walkable/world.ts`；角色移动、y 遮挡、镜头、路径箭头、道具/补丁懒加载：`src/walkable/WalkScene.ts`。
- 样式 / 响应式 / 减少动态效果 / 紧凑结算：`src/walkable/walkable.css`（全局 reset 在此，不再有 `src/style.css`）。
- 测试报告：`docs/test-report-*.md`；部署：`docs/deploy.md`。
