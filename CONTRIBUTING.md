# 参与开发

感谢你对 explore 的注意。这个仓库小、约束硬，读完这一页再动手能省掉一轮返工。

## 环境

- Node ≥ 20（CI 固定 22）
- npm（仓库带 `package-lock.json`，用 `npm ci` 而不是 `npm install`）
- 浏览器建议最新版 Chrome / Edge / Safari —— 3DGS 展示页优先走 WebGPU

```bash
git clone https://github.com/1956521378-droid/1956521378-droid.github.io.git
cd explore
npm ci
npm run dev
```

## 改之前先看

| 你要改的东西 | 先读 |
| --- | --- |
| 页面 / 组件 | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| 3DGS 模型、量化、渲染 | [docs/MODELS.md](docs/MODELS.md)，以及 `src/lib/gaussianSplat.js` 顶部注释 |
| 部署、nginx、Pages | [docs/DEPLOY.md](docs/DEPLOY.md) |

## 硬约束

这几条不是风格偏好，破了就是线上故障或返工：

1. **文案不得改写。** `src/data/flowers.js` 里的中文名、英文名、引言来自设计稿，一字不改。要改文案请在 issue 里说明来源。
2. **保持纯静态。** 不引入 cookies / headers / 动态 fetch / 未枚举的动态路由。`next build` 必须能 `output: 'export'`。
3. **路由不写死。** 站内链接一律走 `src/lib/routes.js` 的 `ROUTES`。
4. **动画必须可降级。** 新动画挂 `useReducedMotion`，`prefers-reduced-motion: reduce` 下不播。
5. **别用 `scale.y = -1` 翻转 3DGS 轴系。** 镜像会让四边形绕序翻转、被背面剔除，整片空白。用旋转。
6. **`public/models/*.ply` 是源文件，`*.bin` 是站点用的量化版。** 换模型就重跑 `node scripts/quantize-splat.mjs public/models public/models`，两者别只改一半。

## 提交

```bash
git checkout -b feat/短描述
# 改完先本地验证
npm run build:static
npm run serve:out          # http://localhost:3125，行为对齐 nginx / Pages
git add -A
git commit -m "feat: 一句话说清改了什么"
git push origin feat/短描述
```

提交信息用 Conventional Commits 前缀：`feat` / `fix` / `perf` / `refactor` / `docs` / `chore`。一条提交只做一件事，别把格式化噪声混进功能改动。

开 PR 前自检：

- [ ] `npm run build:static` 通过，`out/index.html` 存在
- [ ] `npm run serve:out` 下挨个点过 `/`、`/flower/sakura`、`/read/ming`、随便一个不存在的路径（应出自定义 404）
- [ ] 3D 页能转动、模型不是一片空白（改过模型/渲染必查）
- [ ] 没有把 `out/`、`.next/`、`node_modules/` 提交进来
- [ ] 新增素材有明确来源与授权

## 分支与发布

- `main` 是唯一长期分支，受保护：push 到 `main` 会触发 Pages 部署
- 功能走短分支 + PR，合并后自动上线
- 版本号与变更记录维护在 [CHANGELOG.md](CHANGELOG.md)

## 报问题

- 缺陷 / 功能建议走 issue 模板
- 安全问题**不要**开 public issue，见 [SECURITY.md](SECURITY.md)
