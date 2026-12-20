# 《一平方米》项目状态

## 目标与范围

- 浏览器游戏，2D 等距，单人开发；第一关「家→地铁站」，第二关「校门→教学楼」；先做第一关可走切片。
- 当前范围：第一关只验证 F1 摩擦点与一次等待 CG，不做第二关、其他摩擦点、完整建议卡、存档/设置/多关流程。
- 技术栈：TypeScript + Vite + Phaser 3（Canvas 渲染器），纯前端静态站点。

## 风格

- 游戏内 D 卡通等距；关键节点 E 卡通 CG；现实复杂度（杂物、临时修补、磨损、矛盾标识），主障碍可读。
- 参考：`public/art/style-guide.md`、`public/art/level1-bg-clean.jpg`（D 风格主画面）、`public/art/style-e-cartoon-cg-elevator.jpg`（E 风格 CG）。

## 可走切片

- 入口 `?mode=walkable`；旧 DOM 原型保留。
- F1：等物业 12′/求助+1；绕楼 +600m/+10′；等待卡 1.2–1.8s，CG 4–6s，可跳过，计数器暂停。
- 计数器闭合：A 21′/0m/12′/1；B 19′/600m/0/0。
- 已实现细节：1280×720 虚拟视口、2560×1440 整图背景；路线为单元门平台 → 台阶 → 小区路 → 人行道 → 地铁口；WASD/方向键八向移动（约 140px/s，脚底碰撞 24×16）；F1 80px 提示、56px 正面首次自动打开、`E`/空格/`Enter` 交互；A 等待卡 1.5s → E 风格 CG 5.2s（独白用 DOM 叠加，可跳过）→ 台阶下方继续；B 入账后 0.8s 淡出转场到楼侧出口；HUD 左上四项、等待/CG 标注「计数器暂停」；地铁口 96×64 触发区 → 0.4s 淡出结算摘要与「结束试玩」；支持减少动态效果。

## 仓库

- main a3c7534；`npm run dev` 5173；`npm run typecheck`/`build` 通过。
- 远端：`origin` → `https://github.com/J-sen0/ALY.git`。
- 关键位置：`src/walkable/`（可走切片）、`public/art/`（美术素材与 manifest）、`README.md`（运行与验收说明）、`docs/project-state.md`（本文件）。

## 美术

- 共享目录 `/trae/shared/agv2_396e7d138dd8e9eeacb9758ac90861735c998c9e/art-assets/`，13 个文件。
- 负责人已生成 v1 背景/角色；v2 背景单、v4 CG 单；F1 CG 用 E。
- 可走切片已使用：`level1-bg-clean.jpg`、`hero-front/back/left/right-2f.png`、`style-e-cartoon-cg-elevator.jpg`、`style-guide.md`、`level1-props.csv`、`manifest.csv`（均已复制到 `public/art/`）。
- 角色精灵图为 1680×1040（两帧各 840×1040），锚点 A (420,1000) / B (1260,1000)，缩放 0.18（场景内约 170px 高）；PNG 透明底并烘焙约 2px 轮廓，未生成新图。正面与左右行走用 A/B 帧交替（约 9fps，正面 B 帧已修正）；背面 B 帧仍为占位（朝向错误），只用 A 帧 + 引擎起伏 + 轮辐旋转。
- 许可证提示：素材为 seedream AI 生成，商用前需确认平台条款（详见 `public/art/manifest.csv`）。

## 测试

- P0=0；P1 路线口径冲突、F4-B 严格占优；P2 重点：README 摩擦点、PNG 尺寸、toast 遮挡、F6 挡 F5、连按空格误选、元语言、说教感、对比度/移动端。
- 可走切片复验：A/B 路径计数器闭合与 HUD/结算一致；直行/对角有效速度约 140px/s；平台边界与单车阻挡生效；80px 提示、56px 正面自动打开、`Esc` 关闭后重开、F1 不重复触发；等待卡 1.5s、CG 约 5.2s 自动结束，空格/`Esc`/点击可跳过且期间输入锁定；1920×1080 布局不重叠不截断；`prefers-reduced-motion` 生效；旧标题页、生产构建预览无控制台报错。

## 下一步

- 负责人按 v2/v4 生 10 张图；前端替换资产；测试复验。

## 已知缺口

- 背面 B 帧仍为占位（正面与左右已用 A/B 行走帧）；Safari/移动端未测；正式音频未做；背景非严格 2:1，按多边形可走区域处理。
- 可走切片暂无暂停/存档/重玩流程，不生成完整建议卡；由于按整图 + 屏幕空间多边形处理、未做 2:1 网格对齐，未启用 0.88 纵向压缩兜底。
