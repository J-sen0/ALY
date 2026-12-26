# 部署说明（线上站点与重新发布步骤）

> 更新：2026-12-27。当前线上站点已发布最新 `main` @ `9a13628`。仅改文档不需要重新部署；改代码、美术资源或 `vite.config.ts` 后按本文重新发布。

## 1. 当前线上状态

| 项 | 值 |
| --- | --- |
| 平台 | TRAE 一键部署（deployment 插件，站点域名 `*.traesite.cn`，静态站点 `static-web`） |
| 线上地址 | https://37rpku2lg9g7na74sut.traesite.cn/ |
| 站点名称 | `ALY - Home to Subway Station` |
| 站点 ID | `37rpku2lg9g7na74sut` |
| 访问权限 | 所有人可见（public） |
| 最新部署 ID | `dep_6b2feb244bc665d7f3a44e55`（2026-12-27，终端成功 `status=9`） |
| 本次部署内容 | `main` @ `9a13628` 的完整 `dist/`：评审期保守优化——关卡选择页首屏按需加载（入口 JS 6.84 kB，进入关卡才加载 `levels`/`WalkApp` 分包）、结算页 Tab 焦点陷阱；两关玩法、数值、文案、视觉不变 |
| 上传体积 | 静态资源 `22,794,660 B`（约 21.74 MB，按 1024 进制；限额 `1,073,741,824 B` = 1 GB） |
| 线上入口 | `/` 关卡选择（`?level=2` 直达第二关、`?mode=walkable` 或 `?level=1` 直达第一关）；线上 `index.html` 引用 `assets/index-BLQw1Qxj.js` |
| 历史部署 | 上一次 `dep_6b2fe0a0f77aef4776925016`（`main @ a5322b4`，两关定稿 + 关卡选择与接续 + 穿模修复）；更早 `dep_6b2d193c2a0daa3a57ea0d55`（第一关旧构建）；同站点历史版本可在部署平台查看/回滚 |

## 2. 仓库排查结论

- 仓库内**没有** `vercel.json`、`netlify.toml`、`wrangler.toml` / `wrangler.jsonc`、`.github/workflows/` 或其它 CI/CD 配置，也没有 `vercel` / `netlify` / `wrangler` CLI 或对应 token。
- `git remote origin` 为 `https://github.com/J-sen0/ALY.git`，仅用于代码托管与 `main` / 测试分支同步；推送需要会话注入的 `GH_TOKEN`（不写入仓库）。
- 线上站点由 **TRAE 一键部署（deployment 插件）** 发布，不走 GitHub Actions、Vercel、Netlify 或 Cloudflare Pages。
- 部署依赖当前会话的 TRAE 部署运行环境（`TRAE_*` / `ICUBE_*` 由会话注入，**不要自行设置、覆盖或回放**）；不需要也不应索要额外账号密码或上传链接。`CFS_TOKEN` 等其它环境变量与部署无关。

## 3. 构建命令与产物

环境：Node.js 18+（实测 Node 22）与 npm。

```bash
npm ci                  # 或 npm install；按 package-lock.json 安装
npm run typecheck       # tsc --noEmit
npm run build           # 类型检查 + vite build，产物在 dist/
```

- 产物目录：`dist/`（纯静态，无后端）。
- `vite.config.ts` 已设置 `base: './'`，根路径或子路径均可部署；路由是查询参数分流（`/`、`?level=2`、`?mode=walkable`），**不需要** SPA history 重写规则。
- 当前构建产物（`9a13628`）：28 个文件、`22,794,660 B`（约 22.79 MB，按 1024 进制）：`dist/index.html`、`dist/assets/`（`index-YGHbHbyZ.css` 27.75 kB / gzip 5.43 kB、入口 `index-BLQw1Qxj.js` 6.84 kB / gzip 3.10 kB、`levels-BzoL77LR.js` 73.69 kB / gzip 21.52 kB、`WalkApp-C6HV9weh.js` 1,556.99 kB / gzip 361.56 kB）与 `dist/art/*`；各 chunk 均低于 1600 kB，无 `chunks larger than 1600 kB` 告警。关卡选择页首屏只加载入口 JS + CSS，进入关卡后才加载 `levels`/`WalkApp` 分包。
- 构建前确保工作区在 `main` 且干净；`dist/` 已在 `.gitignore` 中，不提交。

## 4. 用 TRAE 一键部署重新发布（推荐）

1. 在支持 deployment 插件的会话里加载技能 `trae-remote-official:deployment:deployment`（插件路径示例：`/data/user/plugins/trae-remote-official/deployment/0.0.59/skills/deployment`；实际以当前加载到的 Skill 目录为准）。CLI 统一用 `sh "<skill-dir>/scripts/trae-deploy" …`；Windows 会话使用 `cmd.exe /d /s /c ""<skill-dir>\bin\win32-x64\trae-deploy.exe" …"`。
2. 构建并核验产物：`npm run build`，确认 `dist/index.html` 非空，文件数 ≤ 99 且总大小 ≤ 50 MiB（超出时按 skill 自动转 FunctionWeb 静态托管适配，不要手工改项目来绕过）。
3. 校验站点（不要直接盲发）：

   ```bash
   sh "<skill-dir>/scripts/trae-deploy" sites get --site-id 37rpku2lg9g7na74sut
   sh "<skill-dir>/scripts/trae-deploy" deployments list --site-id 37rpku2lg9g7na74sut
   ```

   确认站点仍为 `static-web`、在线、无正在进行的部署；复用原站点 ID，保持「所有人可见」。
4. 准备全新临时源目录（不要在仓库内准备）：

   ```bash
   temp_root="${TMPDIR:-/tmp}"
   source_dir="$(mktemp -d "${temp_root%/}/trae-deploy.XXXXXX")"
   mkdir -p "$source_dir/public"
   cp -R dist/. "$source_dir/public/"
   echo '{}' > /tmp/aly-exec-static.json
   ```

5. 创建部署并等待终态（`--app-tags` 按实际内容分类：游戏 189、教育/知识 101；标题与描述写清 `main` 提交与改动，便于历史追溯）：

   ```bash
   sh "<skill-dir>/scripts/trae-deploy" deployments create \
     --site-id 37rpku2lg9g7na74sut \
     --title "一平方米：<本次改动摘要>" \
     --description "Static build of ALY (Yipingfangmi) main @ <commit>: <改动与部署范围>" \
     --type static-web \
     --source-dir "$source_dir" \
     --execution-config /tmp/aly-exec-static.json \
     --app-tags 189,101

   sh "<skill-dir>/scripts/trae-deploy" deployments wait --deployment-id <返回的 deployment_id>
   ```

   等待返回 `status=9` / `progress_percent=100` 即成功；如仍有 active 部署，不要重复创建，按 skill 提示等待或取消。
6. 成功后调用部署卡片（`show_deployment_card`，skill 要求）并记录新的 `deployment_id`。
7. 线上核验：访问 `https://37rpku2lg9g7na74sut.traesite.cn/`，确认 `index.html` 引用的 `assets/index-<hash>.js` 与本次 `dist/` 一致，`/` 为关卡选择、`/?level=2` 与 `/?mode=walkable` 可进入；把最新部署 ID、大小与 `main` 提交写回本文件、README、`docs/handoff.md`、`docs/project-state.md`。

## 5. 需要的环境变量 / 凭据与缺口

- **TRAE 部署**：无需手动配置环境变量；依赖当前会话的部署运行能力（`TRAE_*` / `ICUBE_*` 由运行时注入）。若 CLI 返回 `INVALID_RUNTIME_CONTEXT` / `MISSING_RUNTIME_CONTEXT`，说明当前会话不支持部署，需在新的带 deployment 插件的会话里重试，或由负责人用 TRAE「一键部署」手动发布 `dist/`。
- **Git 推送**：`GH_TOKEN`（会话注入，用于 `git push` 到 `https://github.com/J-sen0/ALY.git`）；不写入仓库。
- **当前缺口**：没有自动 CI 部署；每次改代码后需要手动执行第 4 节流程。没有自定义域名（使用平台分配的 `37rpku2lg9g7na74sut.traesite.cn`）；若需自定义域名/绑定，在部署平台操作。
- **备选静态托管**：若 TRAE 部署不可用，可直接把 `dist/` 上传到任意静态托管（Cloudflare Pages / Vercel / Netlify 等），构建命令 `npm run build`、输出目录 `dist`、Node 18+、无需环境变量或重写规则；上传前确认平台条款与文件数/体积限制。

## 6. 待办

- 后续代码/资源改动后，按第 4 节重新发布并把新部署 ID 与 `main` 提交写回文档。
- 站点显示名 `ALY - Home to Subway Station` 为第一关时期名称，现包含两关；是否改名由负责人决定（改名不等于重新部署）。
- 站点平台侧描述停留在第一关口径，CLI 暂无更新 description 的参数；如需修改在平台侧操作或等插件支持。
- 未做自动部署 / 发布前自动冒烟；上线前仍按 `docs/handoff.md` 的接手验证步骤人工跑 `typecheck` / `build` 与关键路线。
