# 变更记录

格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [Unreleased]

### 变更

- 依赖升级：`next` 16.4.6 → 16.5.0；GitHub Actions `checkout` 4 → 7、`setup-node` 4 → 7、`configure-pages` 5 → 6、`upload-pages-artifact` 3 → 5、`deploy-pages` 4 → 5（本地 `npm run build:static` 复验通过，14 个静态页面、167 个文件 / 113.9 MB）
- README 截图换成线上真实页面：首页、`/flower/sakura` 花页、移动端首页（此前两张是阅读页，与图注不符）

### 发布

- 打 `v0.2.0` tag 并发布 Release

### 计划中

- 自定义域名 + 长期托管在自有服务器
- 阅读页 block 数据补齐（`src/data/readings.js` 目前全是空数组）
- 模型走对象存储 / CDN，仓库只留量化 `.bin`

## [0.2.0] - 2026-12-06

### 新增

- 高斯泼溅量化管线：`scripts/quantize-splat.mjs` 把 63 MB 的 `.ply` 压到 19 MB 的 `.bin`（17 字节/点），点的数量与分布不变
- `src/lib/quantizedSplat.js`：`GSQ1` 格式解析器，反量化路径与 three 的 `GaussianSplatPLYLoader` 完全一致
- 零依赖静态服务器 `scripts/serve-out.mjs`（`npm run serve:out`），行为对齐 nginx / GitHub Pages 的 `try_files`
- GitHub Pages 自动部署：`.github/workflows/deploy.yml`（basePath 自动推导 + 产物校验）
- 仓库文档体系：README、ARCHITECTURE、MODELS、DEPLOY、REPO-SETUP、CONTRIBUTING、CHANGELOG、SECURITY、CODE_OF_CONDUCT
- 协作配置：issue 模板（Bug / 功能建议）、PR 模板、`CI` 工作流（构建 + 产物完整性 + 文档死链 + 体积守卫）、`Dependabot` 依赖更新
- 仓库更名为 `1956521378-droid.github.io`，GitHub Pages 以 Actions 产物发布在域名根路径：<https://1956521378-droid.github.io/>

### 变更

- `src/data/flowers.js` 的 `model:` 字段从 `.ply` 切到 `.bin`，首屏模型下载量降到原来的 30%
- `scripts/build-static.mjs` 构建结束后按 `model:` 引用关系剔除 `out/models/` 里没被用到的模型，发布包由 ≈ 414 MB 降到 114 MB

### 修复

- 3D 展示台在无 WebGPU 的设备上回退 WebGL2 时的高斯不可见问题（亚像素高斯按 `DEFAULT_MIN_PX` 放大）

## [0.1.0] - 2026-12-06

### 新增

- 首页：开场动画、五张花卉入口、感想区、全屏结语
- `/flower/<slug>` 3DGS 展示台（WebGPU 优先，OrbitControls 转视角）
- `/read/<slug>` 主题阅读页，`/read/ming` 整屏内嵌自包含长文《宿命论》
- 全站统一的纸质叠层感想卡片，`backdropTone.js` 反解底色决定墨色
- 页面转场（`TransitionLink` / `PageTransition`）与 `prefers-reduced-motion` 降级
- 静态导出（`output: 'export'`）与 `deploy/` 下的 nginx / systemd / Docker 部署配置

[Unreleased]: https://github.com/1956521378-droid/1956521378-droid.github.io/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/1956521378-droid/1956521378-droid.github.io/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/1956521378-droid/1956521378-droid.github.io/releases/tag/v0.1.0
