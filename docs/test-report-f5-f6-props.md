# F5 升降平台 / F6 天桥道具接入独立复验报告

- 日期：2026-12-23
- 分支：`feat/f5-lift-platform`（HEAD `2e483fa`，含 `bad125e` F5 道具、`11814d2` F6 道具；`46dcdc4`/`2e483fa` 仅补附件副本）
- 测试环境：Node `v22.23.4`、Vite `6.4.6`、Chromium `157.0.8030`（Playwright 自动化，headless，1280×720，真实键盘输入）、`npm run dev`（5173）；基线与 main（`2c587bb`）在同一环境对比
- 结论：**有条件发布**（P0=0，新增 P1=0；新增 P2 2 项，其中 1 项为相对 main 的视觉回归，建议发布前修复或明确接受）

## 1. 分级问题

### P0（阻塞）
- 无。

### P1（严重）
- 本分支新增：无。
- 既有（main 同存，非本分支引入）：路线口径冲突、F4-B 严格占优，仍待产品决策。

### P2（一般 / 打磨）
1. **[相对 main 新增回归] F6 天桥道具遮挡 B 路线起点角色**
   - 复现：`?mode=walkable` → F1 选 B（绕楼）→ 转场落到侧门出口 `SIDE_EXIT(960,835)`。
   - 期望：落点处角色完整可见（main 基线可见）。
   - 实际：F6 道具 `prop-f6-overpass-stairs.png` 主体过大且 `F6_PROP_DEPTH=884`，角色 depth=835 小于道具深度，角色在落点及向 F6 走近的前约 50–60px（y≈835–884）被道具几乎完全遮住（落点处不可见，进近途中仅顶部极小部分可辨）；走到 y>884 后才重新露出。
   - 影响：移动、摄像机、碰撞、计数器均未受影响，面板/提示/路径仍可继续；属开场可读性与视觉回归，不阻塞核心循环。
   - 证据：[branch 落点](test-evidence/f5-f6-props/regression-branch-side-exit.jpg)、[branch 进近](test-evidence/f5-f6-props/regression-branch-approach.jpg)、[main 落点](test-evidence/f5-f6-props/regression-main-side-exit.jpg)。
   - 建议：调整 F6 道具绘制深度/锚点/缩放或侧门落点与路径，让落点角色可见，同时保持道具前后 y 遮挡正确。

2. **[新增资源成本，非功能缺陷] F5/F6 道具为整幅 2560×1440 透明 PNG**
   - `prop-f5-lift-platform.png`：1.20 MiB；`prop-f6-overpass-stairs.png`：1.77 MiB；均 RGBA 2560×1440，解码后各约 14.1 MiB。
   - 首屏 preload 同时加载两张，新增约 2.97 MiB 传输、约 28.2 MiB 解码内存；本轮未测移动端/低端机，存在首屏与内存风险。
   - 建议：按透明 bbox 裁剪、降采样或按路线延迟加载。与 main 相比属新增成本，不是功能回归。

> 已知接受项（不计新增缺陷）：F6 素材实测 9 级（原设计 8 级）、扶手在左侧侧墙、主体偏大，均已在 `public/art/manifest.csv`、`docs/project-state.md` 记录；缺图回退为旧静态矢量占位，处理后不切换视觉，与 main 一致。

## 2. 构建与静态检查

| 项 | 结果 |
|---|---|
| `npm run typecheck` | 通过（exit 0） |
| `npm run build` | 通过（exit 0，dist 含两张道具图） |
| PNG 规格 | 两张均 2560×1440、colorType 6（RGBA 透明底），与 manifest 一致 |
| 锚点/缩放与文档 | F5 `(1282,1144)/0.24`、F6 `(1034,1168)/0.28` 与 manifest、project-state、代码常量一致 |

## 3. 实测结果

### 3.1 路线、计数器与结算（与文档逐项核对）

| 路线 | 选择 | 计数器（行程/绕路/等待/求助） | 额外分钟 / 额外点击 | 权重与 Top | 结论 |
|---|---|---|---|---|---|
| A 路线 | F1-A / F2-A / F4-A / F5-A | 62′ / 350m / 47′ / 3 次 | 6 / 0 | F5=22、F4=17、F1=14、F2=13；Top F5、F4 | 与文档一致 |
| B 路线 | F1-B / F6-A / F3-A / F5-B | 41′ / 1500m / 0′ / 0 次 | 32 / 1（F3-A 操作摩擦） | F1=22、F6=18、F5=18、F3=4；Top F1、F6（F6 与 F5 同 18，绕路 500>400） | 与文档一致 |
| F4-B 换路 | F1-A / F2-A / F4-B / F5-A | 54′ / 700m / 32′ / 2 次 | 13 / 0 | F5=22、F1=14、F4=14、F2=13；Top F5、F1（F1 与 F4 同 14，等待 12>0） | 与文档一致；`f4SwitchedToB=true`、`f3Skipped=true`、`chosen` 不含 F3、`pointPhase.F3='skipped'` |
| 组合路线 | F1-B / F6-B / F3-B / F5-A | 47′ / 600m / 28′ / 3 次 | 10 / 0 | F5=22、F1=22、F6=7、F3=5；Top F5、F1（F5 与 F1 同 22，等待 20>0） | 与文档一致 |

- 四条路线 HUD 四项文本、结算四项、Top 摩擦点权重与 breakdown 文本均与上表及文档一致；无控制台报错、无页面异常。
- F2–F6 首次开面板前均触发 CG（F1 为等待卡后 CG），CG/等待卡期间计数器暂停、`空格` 可跳过；CG 资产映射与文档一致（F5=`cg-f6-subway-stairs.jpg`、F6=`cg-f4-curb-closeup.jpg`，均为占位）。
- 等待卡 1.5s 可跳过（F1-A 12′、F4-A 15′、F5-A 20′、F6-B 5′、F3-B 3′）；F3-A 为额外点击操作卡（+1 次、计入操作摩擦、不计权重）。
- 回头验证：F2-A 后回到 F2 锚点、F6-A 后回到 F6 锚点，均不重复触发/计费，计数器与 `cgPlayed` 不变，点状态保持 `resolved`。
- `curbState=missing`、`aElevatorState=out_of_service`、`platformLiftState=out_of_service`、`bridgeState=stairs_only` 全程不变；仅 `resolvedBy`/`bikesMovedBy` 变化。

### 3.2 F5 升降平台道具状态切换

- 处理前（F5-A / F5-B 面板态）：可见未处理态矢量叠加——平台入口黄黑斜纹围栏、维护带、立柱琥珀灯；已处理态底图在叠加下方。
- 处理后（F5-A / F5-B）：叠加隐藏，露出已处理态底图；指示灯区域琥珀像素统计 A 路线 48→0、B 路线 48→0；标签分别显示「F5 · 备用平台已启动」「F5 · 已从另一端下站台」。
- 证据：[F5-A 前](test-evidence/f5-f6-props/f5-before-A.jpg)、[F5-A 后](test-evidence/f5-f6-props/f5-after-A.jpg)、[F5-B 前](test-evidence/f5-f6-props/f5-before-B.jpg)、[F5-B 后](test-evidence/f5-f6-props/f5-after-B.jpg)。

### 3.3 F6 天桥台阶道具状态切换

- 处理前（F6-A / F6-B 面板态）：可见未处理态矢量叠加——台阶口两侧黄黑斜纹围挡、中间维护带、檐口琥珀灯。
- 处理后（F6-A / F6-B）：叠加隐藏，露出已处理态底图；指示灯区域琥珀像素统计 106→7（剩余为底图原有橙色细节）；标签分别显示「F6 · 已绕斑马线 · 天桥原样」「F6 · 路人抬过桥 · 天桥原样」。
- 证据：[F6-A 前](test-evidence/f5-f6-props/f6-before-A.jpg)、[F6-A 后](test-evidence/f5-f6-props/f6-after-A.jpg)、[F6-B 前](test-evidence/f5-f6-props/f6-before-B.jpg)、[F6-B 后](test-evidence/f5-f6-props/f6-after-B.jpg)。

### 3.4 加载失败回退

- 拦截 `prop-f5-lift-platform.png`：提示「部分素材加载失败（升降平台），已切换为简化画面」+「重试」；F5 回退旧矢量占位；A 路线仍可走完，结算 62′/350m/47′/3 一致。
- 拦截 `prop-f6-overpass-stairs.png`：提示「部分素材加载失败（天桥台阶），已切换为简化画面」+「重试」；F6 回退旧矢量占位；B 路线仍可走完，结算 41′/1500m/0′/0 一致。
- 两张同时拦截：提示「部分素材加载失败（升降平台、天桥台阶）…」，页面正常进入 `playing`。
- 注入失败时控制台仅有浏览器预期的 `Failed to load resource: net::ERR_FAILED`；无脚本异常。
- 证据：[F5 回退](test-evidence/f5-f6-props/f5-fallback.jpg)、[F6 回退](test-evidence/f5-f6-props/f6-fallback.jpg)、[双失败提示](test-evidence/f5-f6-props/both-fallback.jpg)。

### 3.5 y 遮挡

- F5：角色在平台后方（y≈931 < 道具 depth 945）时，平台与围栏遮住角色下半身；走到前方（y≈988 > 945）时角色完整覆盖道具。
- F6：角色在台阶后方（y≈870 < 道具 depth 884）时被道具完全遮挡；走到前方（y≈946 > 884）时角色覆盖台阶底图。
- 排序机制本身生效；由此暴露的 B 路线起点遮挡见 P2-1。
- 证据：[F5 角色在道具后方](test-evidence/f5-f6-props/y-occlusion-f5-behind.jpg)、[F5 角色在道具前方](test-evidence/f5-f6-props/y-occlusion-f5-front.jpg)、[F6 角色在道具后方](test-evidence/f5-f6-props/y-occlusion-f6-behind.jpg)、[F6 角色在道具前方](test-evidence/f5-f6-props/y-occlusion-f6-front.jpg)。

## 4. 与 main 对比

- 在 main（`2c587bb`）独立工作树、同环境跑相同四条路线：计数器、额外分钟/点击、权重、Top、`chosen`、`pointPhase`、视觉状态字段、结算 stats/frictions、面板文案、等待卡标题、CG 资产 **逐项完全一致**；main 基线无控制台报错。
- 本分支相对 main 引入的回归：仅 P2-1（F6 道具遮挡 B 路线起点/进近角色）；P2-2 为新增资源成本。
- 未发现计数器、结算、路线推进、等待/CG 暂停、已处理点回头、F4-B 换路、加载失败降级方面的回归。

## 5. 未覆盖 / 说明

- 未覆盖：Safari / Firefox / Edge、iOS Safari / Android Chrome 真机、1920×1080 与 1024×768 之外的分辨率矩阵、触控与移动端 60/30fps、长时间挂机与内存泄漏、正式音频（当前未做）、F2-B 单独组合等非本次重点组合、CG 图加载失败占位复测。
- 本轮未改任何源码；测试证据位于 `docs/test-evidence/f5-f6-props/`。
