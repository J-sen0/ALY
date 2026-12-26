# 《一平方米》项目状态

> 更新：2026-12-27。当前 `main` @ `9a13628`；线上已发布最新 `main`（部署 ID `dep_6b2feb244bc665d7f3a44e55`）。详细交接见 [handoff.md](handoff.md)、[conversation-handoff.md](conversation-handoff.md)，发布步骤见 [deploy.md](deploy.md)。

## 目标与范围

- 浏览器 2D 等距叙事解谜，纯单机、无后端；TypeScript + Vite 6 + Phaser 3（Canvas 渲染器），构建为纯静态站点 `dist/`。
- 两关均已定稿并合入 `main`：
  - 第一关「家 → 地铁站」：6 个摩擦点、A/B 路线与 F4-B 换路闭合，已公开部署。
  - 第二关「校门 → 教学楼」：A 路线 `F1→F2→F4→F5`、B 路线 `F1→F3→F6→F5`（按真实空间顺序：校门 → 侧门坡道 F3 → 侧门连廊 F6 → F5）、F4-B 换路；真实背景、F1–F6 六张 CG、F3 清障净版补丁 v2 均已接入。
- 当前范围：两关完整可玩、关卡选择与接续、通关标记（localStorage）、简洁结算、第二关 v1.2 现实口径、F2/F4/F3/F6 穿模修复；旧 DOM 原型与旧 Phaser 场景已删除。

## 入口与代码结构

- **入口路由**：无参数 `/` → 关卡选择面板；`/?mode=walkable`（或 `/?level=1`）→ 第一关；`/?level=2`（或 `/?level=level2`）→ 第二关；未知 `level` 值按旧行为回落第一关。
- `index.html` 仅保留元信息与 `/src/main.ts`；`src/walkable/main.ts` 的 `resolveEntryRouteSpec()` 分流到 `mountLevelSelect()` 或动态 `import()` 加载 `WalkApp` + 关卡配置（关卡选择页首屏不加载 Phaser；动态加载期间显示轻量占位，失败时可重新加载）；`levels/index.ts` 的 `resolveEntryFromSearch()` 保持旧语义。
- **运行/构建**（Node 18+，推荐 20/22）：`npm ci`（或 `npm install`）、`npm run dev`（5173）、`npm run typecheck`、`npm run build`（产物 `dist/`）、`npm run preview`（4173）。当前 typecheck / build 通过（拆包后各 chunk 均低于 1600kB，无体积告警）。
- **关键文件**：
  - `src/walkable/WalkApp.ts`：DOM 控制层（开场说明、HUD/任务指引、面板、等待卡、CG 安全区裁切、转场、到达页、简洁结算与紧凑 B 布局、`继续，去学校 / 回到关卡选择 / 重新开始`、键盘/焦点/防误触）。
  - `src/walkable/WalkScene.ts`：Phaser 场景（背景、角色与按关卡缩放、y 遮挡、滑动碰撞、镜头、路径/箭头、道具与 F3 补丁懒加载/失败回退）。
  - `src/walkable/levelSelect.ts`：关卡选择面板（两张卡片、已通关/未通关、Tab + Enter、`pageshow(event.persisted)` 与 `visibilitychange` 重算 bfcache 旧标记、整页跳转）。
  - `src/walkable/progress.ts`：通关标记读写（localStorage key `yipingfangmi.level-progress.v1`，结构 `{ cleared: { level1: true, level2: true } }`）。
  - `src/walkable/levels/`：`meta.ts`（`LEVEL_ORDER` / `LEVEL_META` / 轻量入口路由，不依赖关卡配置与引擎）、`index.ts`（关卡注册表与旧入口解析，转出 meta 符号）、`types.ts`、`level1.ts`、`level2.ts`（两关世界几何、点位、选项、文案、资产唯一数据源）。
  - `src/walkable/frictions.ts` / `world.ts` / `state.ts` / `types.ts` / `walkable.css` / `main.ts`。
  - `public/art/`：运行资源、`manifest.csv`（7 列 UTF-8 BOM+CRLF）、`style-guide.md`。
  - `docs/`：交接文档、`deploy.md`、三份当前测试报告 + 历史报告、设计/美术归档、`test-evidence/`。

## 表达基调（重要）

- D 卡通等距主画面 + E 卡通 CG；允许现实复杂度（杂物、磨损、临时修补、矛盾标识），主障碍可读。
- **环境归因**：障碍来自城市与设施还没做到；不怜悯、不励志、不说教、不元语言；不把没修好的设施伪装成修好。
- 人物称呼用「坐轮椅的人 / 轮椅使用者」，避免「轮椅群体」；不把问题归到人身上。
- 第一关收尾保留 `站台之后的路，这里还没做到。`；第二关收尾对应教室门口口径。
- 第一关每点绑定 S1–S6（`README`「资料来源」）；第二关 F1–F6 `sourceIds` 仍为 `['待核实']`（F3/F6 总体「部分核实」，不写成已核实）；游戏内资料来源页未建。

## 玩法与数值（实测闭合）

- 无预算、无体力、无失败、无倒计时；四计数器：行程时间（基础分钟 + 额外步行 + 等待）、绕路里程、等待时间、求助次数；权重公式 `步行额外 + 等待 + 0.02×绕路米数 + 2×求助次数` 仅内部/调试保留，HUD 与结算 UI 不展示。
- 回头不重复触发/计费；F4-B 换路不经过也不补算 F3（第二关不补算 F3/F6）；所有分支通向终点，无死路。
- **第一关（基准 9 分钟）**：
  - A 默认 **62′/350m/47′/3**（F1→F2→F4→F5）
  - B 默认 **41′/1500m/0′/0**（额外点击 1；故事 F1→F6→F3→F5）
  - F4-B 换路 **54′/700m/32′/2**
  - 求助组合 1 **41′/750m/15′/2**；求助组合 2 **47′/600m/28′/3**
- **第二关（基准 8 分钟，v1.2 现实口径；等待展示区间、计数用基线）**：
  - A 默认（F1-A/F2-A/F4-A/F5-A）**75′/1000m/43′/2**（故事 F1→F2→F4→F5；权重前 2：F2-A 27.0、F5-A 24.0）
  - B 默认（F1-B/F3-A/F6-A/F5-B）**62′/1460m/19′/1**（额外点击 1；故事 F1→F3→F6→F5；权重前 2：F5-B 37.4、F6-A 25.2）
  - F4-B 换路（F1-A/F2-A/F4-B/F5-A）**76′/1660m/31′/1**（权重前 2：F4-B 31.2、F2-A 27.0；F3/F6 skipped）
  - 求助组合 1（F1-A/F2-B/F4-B/F5-B）**72′/1830m/22′/1**（权重前 2：F5-B 37.4、F4-B 31.2）
  - 求助组合 2（F1-B/F3-B/F6-B/F5-A）**52′/0m/43′/4**（权重前 2：F5-A 24.0、F1-B 13.0）
  - 单项：F1-B 权重 13.0；F2-A 27.0 / F2-B 13.0；F3-A 9.6（+6′/+180m/额外点击 1）/ F3-B 7.0（等 3–7′ 按 5′、求助 1）；F4-A 19.0（慢行 2′+等 15′、求助 1）/ F4-B 31.2（+660m/+18′ 含等 3′）；F5-A 24.0（等 22′、求助 1）/ F5-B 37.4（+720m/+23′ 含等 7′）；F6-A 25.2（+560m/+14′ 含等灯 2′）/ F6-B 8.0（等 6′、求助 1）。
  - F1-B/F4-B 已开放；`F3_BIKES_BLOCK` 在 `rampBlocker`，清障后 `setRampOpen` 放行；F3 净版补丁 v2 与 F6→F5 fade 落位见下。

## 已实现交互与关键变更

- **开场/指引/到达/结算**：开场任务说明（可重看）、HUD 四项计数 + 当前目标 + 任务指引卡 + 步骤条 + 可折叠图例、橙黄虚线 + 头顶方向箭头、抵达页、简洁结算；第一关结算「继续，去学校」→ `/?level=2`、「回到关卡选择」→ `/`；第二关结算「回到关卡选择」（主按钮）与「重新开始」（重载当前关清空本局）。结算展示时写入通关标记。
- **关卡选择**：`/` 两卡片、自动通关标记、Tab/Shift+Tab/Enter/鼠标、`:focus-visible`、`prefers-reduced-motion` 关闭卡片入场动画；`pageshow(event.persisted)` 与 `visibilitychange` 刷新 bfcache 旧标记（`1211611` 修复）；首屏只加载轻量入口（`index-*.js` 6.84 kB / gzip 3.10 kB），进入关卡后才按需加载 `levels-*.js`（73.69 kB / gzip 21.52 kB）与 `WalkApp-*.js`（1,556.99 kB / gzip 361.56 kB）（`9a13628`，P3-4 关闭）。
- **结算焦点陷阱（`9a13628`）**：结算阶段拦截 `Tab` / `Shift+Tab`，焦点只在 `.wsettle-actions` 按钮间循环（第一关「回到关卡选择 ↔ 继续，去学校」、第二关「重新开始 ↔ 回到关卡选择」），不再落到 `BODY`（P3-2 关闭）；无头 Chrome 两关 Tab 序列实测通过。
- **防误触**：`PANEL_INPUT_GUARD_MS = 320ms`、过滤 `e.repeat`、`openedOnce`、`briefOpenedAt`、等待卡整卡可点、到达/结算忽略 repeat。
- **等待卡与 CG**：等待卡 1.5s 可跳过；CG 首次开面板前 4–6s 可跳过，期间锁移动、计数器暂停；第二关 `defaultWaitCard()` 已补 `extraMin`。
- **第二关 Phase 2**：B 路线真实空间顺序 `F1→F3→F6→F5`；F4-B 直接到 F5、不补算 F3/F6；F3 清障 `rampBlocker` + `setRampOpen` + `prop-f3-ramp-clear.png`（v2 素材侧后期返修版，400×348，直通 alpha，羽化 28px，锚点中心 (200,174) ↔ 世界 (1760,954)，左上 (1560,780)，depth 0.5，懒加载半径 360；清障前隐藏，加载/解码失败回退车堆底图并提示降级）；F6 后 0.8s fade 落位 `F4_LOBBY_LANDING (1314,498)` 再到 F5；B 路线结算页加 `.is-compact`，1280×720 / 1024×768 / 640×360 按钮首屏完整无滚动（`94911b6`），A/F4-B 保持原布局。
- **穿模修复（`a5322b4`，基于 `1211611`）**：只改几何/阻挡/引导线，不改路线顺序与数值。
  - F2：`F2_HOARD_BLOCK` 按背景像素覆盖围挡面板+警戒带下沿+底脚；新增 `F2_CONE_BLOCKS`（3 锥桶底座）；扩大 `F2_TRENCH_BLOCK` 覆盖坑洞泥土/木板；留围挡左端绕行缺口。
  - F2→F4 新引导线（13 点）：F2 锚点向左绕围挡左端 → 围挡后方道路东行（经 `(810,592)`）→ 坡道下口 `(1000,662)→(1045,662)` → 踏面 `(1105,632)` → 新锚点，不再压建筑立面墙/门、不跨扶手；`DETOUR_CROSS_WEST`/`DETOUR_WEST`/`DETOUR_CROSS_BACK` 同步重排。
  - F4：新增 `F4_RAMP_RAIL_FAR`/`F4_RAMP_RAIL_NEAR` 两侧下半段扶手阻挡，与 `F4_LOBBY_RAIL_*` 衔接；**F4 锚点由 `(1238,602)` 内移到坡道踏面 `(1160,600)`**；自动触发在沿引导线上行约 `(1111.4,625.4)`（`dist≈54.8 / front56=true`）。
  - F6：新增 `F6_COLUMN_BLOCKS`（雨棚三根立柱底座）。F3：扩大 `F3_BIKES_BLOCK` 覆盖整排车堆，收紧 `F3_RAMP_NET`/`F3_RAMP` 右缘到铺装面，`GUIDE_TO_F3_FROM_F1B` 从坡道下口进入。
  - 门控复核：F1 未解锁不能进校门；F2 未解锁不能到围挡后方/坡道/F4；F3 未解锁不能到 F6；F4 未解锁不能到 F5。F1 石墩/闸机/岗亭/围栏原本已挡，未改。
- **画面与适配**：1280×720 虚拟视口、2560×1440 整图背景；角色四向 2 帧精灵（第一关 0.154 / 第二关 0.08），标记环/标签/NPC/轮辐/阴影共享缩放基准（第二关 ≈0.519，标签最小 12.5px），y 遮挡，脚底碰撞 24×16 + ≤4px 子步 + 沿墙滑动；第二关 CG `inset(8% 0 10%)` 安全区（独白 22px/1.35）、画布底色 `#FEF4E8`、F5/F6 道具与 F3 补丁懒加载/失败回退；全键盘可达、减少动态效果、加载进度条与背景/角色/CG 降级。

## 美术与几何

- 第一关：`level1-bg-2x1.jpg`、`hero-*-2f.png`（1680×1040，锚点 A(420,1000)/B(1260,1000)）、F1–F6 CG、`prop-f5-lift-platform.png`、`prop-f6-overpass-stairs.png`。
- 第二关：`level2-bg-2x1.jpg`、CG `cg-f1-gate-turnstiles.jpg`、`cg-f2-campus-construction.jpg`（原图不改）、`cg-f3-side-ramp-ebikes.jpg`、`cg-f4-locked-ramp-door.jpg`、`cg-f5-elevator-stopped.jpg`、`cg-f6-side-corridor-stairs.jpg`、`prop-f3-ramp-clear.png`（v2，168,984 B，SHA-256 `213d389c…4027`）。
- 第二关几何源：`src/walkable/levels/level2.ts`。锚点：出生点 `(210,834)`、F1 `(366,908)`、F2 `(855,745)`、F3 `(1540,1182)`、F4 `(1160,600)`、F5 `(1380,504)`、F6 `(1595,795)`；F1-B 落点 `(1400,1230)`；F4_LOBBY_LANDING `(1314,498)`。`fix/level2-route-blockers` 之后脚底盒 24×16 与所有引导线逐 2px 复核通过。
- 第二关已接受偏差（不阻塞）：背景门高 116–130px（角色缩 0.08 适配）；F5 维护带画成金属链；F3/F6 侧门邻近；多张 CG 人物偏大/底区压线（安全区裁掉部分轮椅下轮与前景）；影子朝右上；F6 CG 阶数与 9 级道具不一致、顶棚上沿被裁；F5 CG 为直梯轿厢。
- 素材为 seedream AI 生成，商用条款待确认；`public/art/manifest.csv` 与 `docs/art/manifest.csv` 均 7 列 UTF-8 BOM+CRLF。

## 测试与验证

- **三份当前报告（已归档进 main 的 `docs/`；完整证据在对应 `test/*` 分支）**：
  - `docs/test-report-level2-phase2.md`（`feat/level2-phase2 @ 94911b6`）：**可发布**；P0=0、P1=0（F3 补丁 v2 已关闭 P1-1）、B 结算 P2-1 已关闭（三视口 `clientHeight=scrollHeight=616`、按钮首屏完整）；A/F4-B 原布局无退化；B `62′/1460m/19′/1`、A `75′/1000m/43′/2`、F4-B `76′/1660m/31′/1`，控制台 0 报错；遗留原 r1 的 F2 落点/终点触发框未接线（非阻塞）与 1 项 P3 观察（F1/F2 侧面贴近需按 E）。
  - `docs/test-report-level-select.md`（`feat/level-select @ 81b07f1`）：**可发布**，P0=0、P1=0；路由矩阵、第一关→第二关干净接续、第二关双按钮、通关标记/bfcache/往返、A/B 数值、选择页键盘与对比度、生产预览冒烟通过；报告内 P2-1（bfcache）、P3-1（减少动态效果）、P3-3（交接文档）已由 `1211611` 与后续文档处理；**P3-2 结算焦点陷阱、P3-4 选择页整包约 371KB（gzip）均已在 `9a13628` 关闭**。
  - `docs/test-report-level2-blockers.md`（`fix/level2-route-blockers @ a5322b4`）：**通过可合入，P0=P1=P2=P3=0**；围挡/锥桶/坑洞/墙面/扶手/立柱/车堆/坡道右缘均可站数 0；门控保持；A/B/F4-B 数值正确；8 条引导线逐 2px 共 1091 采样点全部可站；1x/0.5x 截图无穿帮；控制台 0 报错。
- **合入 main 后冒烟（`a5322b4`，2026-12-26，Chrome Headless 真实键盘）**：`npm run typecheck`、`npm run build` 通过；第二关 A `75′/1000m/43′/2`（F1→F2→F4→F5）、B `62′/1460m/19′/1`（额外点击 1，F1→F3→F6→F5）；围挡前向上推挤停在 `(805.6,715.7)`、绕行后方向旧穿模点推挤停在 `(1004.6,556.1)`，均未穿入；第一关 `?mode=walkable` 可进可走；`/` 两卡片正常、点击第二关进入 `?level=2`；控制台 0 报错。
- **评审期保守优化冒烟（`9a13628`，2026-12-27，本地预览 + 线上 Chrome Headless）**：`npm run typecheck`、`npm run build` 通过（`index` 6.84 kB + `levels` 73.69 kB + `WalkApp` 1,556.99 kB + CSS 27.75 kB，无体积告警）；`/` 两卡片正常，首屏仅加载 `assets/index-BLQw1Qxj.js`（6,346 B 实测）与 CSS，未加载 Phaser/关卡分包；点击第一关、第二关与 `?mode=walkable` 均进入开场任务说明，控制台 0 报错；结算焦点陷阱 CDP 实测两关 Tab/Shift+Tab 循环序列 PASS。游戏逻辑、数值、文案与视觉未改。
- **未验证**：Safari、Firefox、Edge、iOS Safari、Android Chrome 真机/触屏/性能；真实读屏软件；正式音频；全局暂停/存档/静音/来源页。测试脚本在临时目录运行，未入库；`docs/test-evidence/` 存部分阶段截图（`level2-blockers-fix/` 有 1x/0.5x 穿模修复前后对比）。

## 分支与提交

- **main 当前**：`9a13628`（`perf: 选择页首屏拆分按需加载 + 修复结算页焦点陷阱`，直接提交 main；父 `a5322b4`，再前 `1211611`、`81b07f1`、`514bf54`、`94911b6`、`eb47bcf`、`c3eb002` 等）。
- **已合入 main**：`feat/level2-phase1` @ `adb04e3`、`feat/level2-phase2` @ `94911b6`、`feat/level-select` @ `81b07f1`、`fix/level2-route-blockers` @ `a5322b4`（远程分支另有 `fed2623` 仅为 `.attachments/` 快照，未带入 main）；评审期直接提交 main：`9a13628`（选择页拆包 + 结算焦点陷阱）；更早 `feat/level-registry`、`feat/f5-lift-platform` 等保留。
- **测试分支（只读，不要改写/合并）**：`test/level2-phase2`、`test/level-select`、`test/level2-blockers`、`test/level2-r1`（完整证据在各自分支 `docs/test-evidence/...`）。
- 其它：`docs/*` 设计/来源/生图单归档、`art/level2-assets` 美术几何归档、`trae/agent-*` 历史会话分支。

## 部署与参赛状态

- 线上公开地址：`https://37rpku2lg9g7na74sut.traesite.cn/`（站点名 `ALY - Home to Subway Station`，站点 ID `37rpku2lg9g7na74sut`，**最新部署 ID `dep_6b2feb244bc665d7f3a44e55`**，2026-12-27，public，静态资源 22,794,660 B ≈ 21.74 MB，限额 1 GB；已部署 `main @ 9a13628`，线上 `index.html` 引用最新 `assets/index-BLQw1Qxj.js`，分包 `assets/levels-BzoL77LR.js`、`assets/WalkApp-C6HV9weh.js` 均 200 且字节数与本地 `dist/` 一致）。
- 平台：TRAE 一键部署（deployment 插件，`static-web`）；仓库内无 Vercel/Netlify/Cloudflare 配置、无 CI；`origin` 为 GitHub `J-sen0/ALY`（推送用会话 `GH_TOKEN`）。重新发布步骤、凭据与备选托管见 `docs/deploy.md`。仅文档改动无需重部署；代码/资源改动后必须重新发布并更新部署 ID。
- 参赛：TRAE AI 全国大学生创造力大赛（社会公益赛道）；作品帖 `forum.trae.cn/t/topic/618140` 已公开可见（2026-12-25 北京时间提交，标题 `【社会公益】《一平方米》：9 分钟的路，坐轮椅的人为什么要走 62 分钟？`，分类 45）；赛事进程：作品提交 11/18–12/25 已截止，**作品评审 12/25–2027/1/8 进行中**（评委访问体验地址）；评审期内不再改作品帖实质内容，不回退、不重复发帖；账号由负责人掌握，不在仓库记录。

## 已知非阻塞待办与下一步

- **F2 落点保护**：绕行落点 `(935,525)`（仅 `f2DetourOpen` 内可站）仍为 `advance` 未接线；`placePlayer` 失败仅 DEV warn。
- **终点触发框 / F5 教室落点**：`triggerRect (1882,692,96,64)` 与 `F5_CLASS_LANDING (1930,724)` 未接线（孤岛），F5 仍直接 `finish`。
- **F3 路侧电动车小道具**：清障后路侧留 1–2 辆电动车未绘制。
- **资料来源页与 sourceIds**：游戏内来源页未建、S 编号未分配；第二关 F1–F6 来源仍「待核实」（F3/F6 总体部分核实，不写成已核实）。
- **平台与体验缺口**：Safari/Firefox/Edge、iOS/Android 触屏与帧率未覆盖；无正式音频、无静音/暂停/存档；F6 进 F5 为 fade 落位；无自动 CI 部署、无自定义域名；站点显示名 `ALY - Home to Subway Station` 仍为第一关时期名称（未改名）。
- **美术与赛事**：seedream 商用条款待确认；美术已知偏差已接受；换图/换背景需同步 manifest、几何与角色比例；参赛帖审批结果持续跟进。
- **下一步建议**：① F2 落点保护 + 终点触发框/F5 教室落点接线（改后重跑 A/B/F4-B、BFS 与门控）；② 来源页/S 编号；③ F3 路侧电动车；④ 真机/移动端走查；⑤ 每次代码改动后按 `docs/deploy.md` 重新发布。选择页拆包与结算焦点陷阱已在 `9a13628` 完成，评审期（至 2027-01-08）除阻塞问题外不再改动站点。
- **接手检查**：`npm ci` → `npm run typecheck` → `npm run build` → `npm run dev`，打开 `/` 走第一关 A →「继续，去学校」→ 第二关 A/B/F4-B，确认与线上一致后再动工。
