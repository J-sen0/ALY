# 一平方米

《一平方米》是一款浏览器游戏，当前仓库为 **工程骨架与占位场景**，仅包含可运行的最小 Phaser 3 结构，尚未实现玩法逻辑。

## 技术栈

- TypeScript
- Vite（构建与开发服务器）
- Phaser 3（游戏框架，`npm run build` 会自动进行类型检查）
- 纯前端静态站点，无后端依赖

## 环境要求

- Node.js 18 及以上（推荐 20 / 22）
- npm

## 安装与运行

```bash
# 安装依赖
npm install

# 启动本地开发服务器（默认 http://localhost:5173）
npm run dev

# 类型检查
npm run typecheck

# 生产构建（类型检查 + 打包，产物输出到 dist/）
npm run build

# 本地预览生产构建产物
npm run preview
```

## 目录说明

```text
.
├── index.html              # 页面入口，挂载游戏画布
├── package.json            # 依赖与脚本
├── tsconfig.json           # TypeScript 配置
├── vite.config.ts          # Vite 构建配置
└── src/
    ├── main.ts             # 游戏入口，创建 Phaser 实例并注册场景
    ├── config.ts           # 画布尺寸、配色、字体等全局常量
    ├── style.css           # 全局样式（画布铺满视口、移动端适配）
    ├── vite-env.d.ts       # Vite 类型声明
    └── scenes/
        ├── BootScene.ts    # 启动场景：全局初始化
        ├── PreloadScene.ts # 预加载场景：资源加载入口与进度展示占位
        └── GameScene.ts    # 主场景（占位）：显示「《一平方米》开发中」与 1m × 1m 方块
```

## 当前进度

- **已实现**：Vite + TypeScript + Phaser 3 工程骨架；Boot → Preload → Game 场景流转；画布等比缩放居中；主场景标题与 1m × 1m 占位方块。
- **占位**：Preload 场景暂无正式资源加载与进度条；Game 场景仅为静态占位，无交互、无玩法。
- **待办**：根据定稿需求实现玩法逻辑、正式美术与音频资源、存档/暂停/静音、移动端触屏操作与性能优化。

## 部署

`npm run build` 生成的 `dist/` 为纯静态产物，`vite.config.ts` 中已设置 `base: './'`，可直接部署到 Cloudflare Pages、Vercel、Netlify 等静态托管的根路径或子路径。
