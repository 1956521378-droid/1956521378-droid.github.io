# explore · 花卉 3DGS 沉浸式站点

> 沉浮于世，我们追逐奔跑，却忘记了欣赏花怎么开，水怎么流。
> 现在，选择一个你感兴趣的话题，开始探索吧。

一个以「花」为入口的中文内容站：五种花各自一页可自由转动的高斯泼溅（3D Gaussian Splatting）3D 场景，配上主题阅读页与纸质质感的感想区。整站是**纯静态**的，`next build` 导出后一份 `out/` 目录即可丢给 GitHub Pages、nginx 或任意对象存储，服务器上不需要常驻 Node。

`Next.js` 静态导出 · `three.js` WebGPU 高斯泼溅 · 模型自研量化（63 MB → 19 MB）

[![Deploy](https://github.com/1956521378-droid/1956521378-droid.github.io/actions/workflows/deploy.yml/badge.svg)](https://github.com/1956521378-droid/1956521378-droid.github.io/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-black.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16.5-black.svg)](https://nextjs.org/)
[![Node](https://img.shields.io/badge/node-%E2%89%A520-informational.svg)](package.json)

![首页](docs/assets/home.png)

<p align="center">
  <img src="docs/assets/flower.png" width="70%" alt="樱花 3D 高斯泼溅展示页" />
  <img src="docs/assets/mobile.png" width="20%" alt="移动端首页" />
</p>

<p align="center"><sub>首页 / <code>/flower/sakura</code> / 移动端 —— 均为线上 <a href="https://1956521378-droid.github.io/">1956521378-droid.github.io</a> 的实拍截图</sub></p>

---

## 目录

- [这是什么](#这是什么)
- [快速开始](#快速开始)
- [路由](#路由)
- [目录结构](#目录结构)
- [3DGS 模型管线](#3dgs-模型管线)
- [渲染链路](#渲染链路)
- [部署](#部署)
- [体积与性能](#体积与性能)
- [开发约定](#开发约定)
- [文档](#文档)
- [许可](#许可)

---

## 这是什么

站点只有一条主线：**首页 → 选一朵花 → 看它转起来 → 读一篇东西 → 留下自己的感想**。

| 能力 | 实现 |
| --- | --- |
| 开场动画 | `src/components/intro/IntroAnimation.jsx`，字形拆解 + GSAP 时间轴，播完自行卸载并把 opacity 交还首页 |
| 五张花卉入口 | 整块图片即链接，不显示编号/名称/按钮，`src/app/page.js` |
| 3D 展示台 | `GaussianSplatStage.jsx`：WebGPU 优先渲染，`OrbitControls` 转视角，高斯按屏幕像素下限放大到可见 |
| 长文阅读页 | `/read/ming` 整屏挂载 `public/ming/index.html`（自包含单文件，保留它自己的滚动渐显与视差） |
| 感性内容页 | `/read/<slug>` 由 `src/data/readings.js` 的 block 数组驱动，支持 `text` / `image` 两种块 |
| 感想卡片 | 全站统一的纸质叠层卡片 `ReflectionCard`，落点是同源 iframe，靠 `backdropTone.js` 反解底色决定墨色 |
| 页面转场 | `TransitionLink` + `PageTransition`，同源无刷新跳转 |
| 无障碍 | `useReducedMotion` 让所有动画在 `prefers-reduced-motion` 下降级 |

内容与代码分离：五朵花的名称、引言、图片、模型、取景全在 `src/data/flowers.js`，加一朵花不需要动任何页面文件。

## 快速开始

环境：Node ≥ 20（CI 用 22），npm。

```bash
git clone https://github.com/1956521378-droid/1956521378-droid.github.io.git
cd explore
npm ci
npm run dev          # http://localhost:3000
```

静态导出（产物就是可以整目录上传的东西）：

```bash
npm run build:static # 走独立构建目录 .next-export，结束后整体替换 out/
npm run serve:out    # http://localhost:3125 —— 零依赖静态服务器，行为对齐 nginx / Pages
```

`serve:out` 是为了让**本地看到的就是线上看到的**：`/x` 依次尝试 `x` → `x.html` → `x/index.html`，`/x/` 依次尝试 `x/index.html` → `x.html`，找不到回 `404.html`。`npm run dev` 的客户端路由不会暴露这些差异。

### 可用脚本

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | Next 开发服务器（Turbopack） |
| `npm run build` | 普通构建，产物在 `.next/`（需要 Node 常驻） |
| `npm run start` | 起 `next start` |
| `npm run build:static` | 静态导出到 `out/`，并按引用关系剔除没被页面用到的模型 |
| `npm run serve:out` | 在 3125 端口把 `out/` 当静态站跑起来 |
| `npm run quantize` | 把 `public/models/` 下的 `.ply` 批量量化成 `.bin`（跳过 ≤ 1 MB 的与小写同名文件） |
| `node scripts/quantize-splat.mjs [in] [out]` | 同上，可指定单个文件或其它目录 |

## 路由

| 路径 | 内容 | 数据来源 |
| --- | --- | --- |
| `/` | 首页：标题、引言、五张花卉卡片、感想区、结语 | `src/data/flowers.js` · `src/data/carousel.js` |
| `/flower/<slug>` | 单花 3DGS 展示台 + 该花的说明 | `src/data/flowers.js` |
| `/read/<slug>` | 主题阅读页 | `src/data/readings.js` |
| `/read/ming` | 《宿命论》长文（内嵌自包含 HTML） | `public/ming/index.html` · `src/lib/readEmbeds.js` |
| 其它任意路径 | 自定义 404 | `src/app/not-found.js` |

`<slug>` 取值：`lily-of-the-valley`（铃兰）、`sakura`（樱花）、`iris`（鸢尾）、`tulip`（郁金香）、`camellia`（山茶）。

路由字符串一律从 `src/lib/routes.js` 取，页面里不写死，保证 `/flower/<slug>` 与 `/read/<slug>` 永远同源。

## 目录结构

```text
explore/
├─ src/
│  ├─ app/                    # 路由与页面（App Router）
│  │  ├─ page.js              # 首页
│  │  ├─ layout.js            # 全局外壳、字体、metadata
│  │  ├─ not-found.js         # 自定义 404
│  │  ├─ flower/[slug]/       # 3DGS 展示页
│  │  └─ read/                # 阅读页（[slug] 动态 + ming 专页）
│  ├─ components/             # 按区域分组：intro / home / flower / read / epilogue / transitions
│  ├─ data/                   # 内容数据：flowers · carousel · readings · zine
│  ├─ lib/                    # 无 UI 的逻辑：3DGS 几何、量化解析、路由、底色取样、GSAP 注册
│  ├─ hooks/                  # useReducedMotion
│  └─ styles/globals.css      # 全局样式与设计变量
├─ public/
│  ├─ models/                 # 高斯模型：*.bin（量化，站点用）与 *.ply（源文件）
│  ├─ images/ backdrops/      # 页面图、3D 场景背景
│  ├─ ming/                   # 《宿命论》自包含长文
│  ├─ fonts/ textures/        # 字体、贴图
│  └─ iris/ tiandi/ xin2/     # 各阅读主题的素材
├─ scripts/
│  ├─ build-static.mjs        # 静态导出 + 清理未被引用的模型
│  ├─ quantize-splat.mjs      # PLY → 量化 .bin（17 字节/点）
│  └─ serve-out.mjs           # 零依赖静态服务器
├─ deploy/                    # 自有服务器部署：nginx / systemd / Docker / 上手指南
├─ docs/                      # 架构、模型管线、部署三篇文档
├─ .github/workflows/         # GitHub Pages 自动部署 + CI
├─ next.config.mjs            # 静态导出开关、basePath、图片免优化
└─ jsconfig.json              # @/ → src/ 路径别名
```

## 3DGS 模型管线

模型来自 Apple SHARP，导出的是每点 56 字节的标准高斯 PLY，单朵花 **63 MB**——弱网要等一分钟以上，这对一个「点开就能转」的展示页是致命的。

`scripts/quantize-splat.mjs` 把它压到 **19 MB（每点 17 字节）**，且**不减少点的数量、不改变点的分布**，只降每通道位宽。这一点很关键：减面方案会让 α² 直方图重心偏移、相机退远，构图直接崩，实测否决。

| 字段 | 位宽 | 字节 | 映射 |
| --- | --- | --- | --- |
| position | uint16 ×3 | 6 | 逐轴线性映射到 `[min, max]`，范围写在文件 header |
| scale | uint8 ×3 | 3 | log 尺度，按每轴分位 |
| f_dc | uint8 ×3 | 3 | 按每通道分位 |
| rot | int8 ×4 | 4 | 归一化四元数 w,x,y,z 后 /127 |
| opacity | uint8 ×1 | 1 | logit，按分位 |

文件结构：

```text
magic 'GSQ1' | headerLen(uint32 LE) | header(JSON: {n, pos/f_dc/scale/opacity 的 min/max}) | body
```

用法：

```bash
node scripts/quantize-splat.mjs public/models public/models
```

反量化后走的转换路径与 three 自带的 `GaussianSplatPLYLoader` **完全一致**（都用 `GaussianSplatUtils` 的 `writeCovariance` / `writeColorBytesFromSH0` / `createGaussianSplatGeometry`），所以两种格式渲染出来是同一幅画面。细节见 [docs/MODELS.md](docs/MODELS.md)。

`npm run build:static` 会读 `src/data/flowers.js` 里的 `model:` 字段，把 `out/models/` 里没被引用的 `.ply` / `.bin` 全部剔除——仓库里躺着 515 MB 素材，发布包里只留 5 个 `.bin`。

## 渲染链路

```text
SHARP 导出的 Gaussian PLY / 量化 .bin
  → GaussianSplatPLYLoader / parseQuantizedSplat
  → convertOpenCVToThreeAxes      # OpenCV(x右,y下,z前) → three(x右,y上,z后)，绕 x 轴 180° 的旋转
  → applyMinimumScreenSize        # 亚像素高斯放大到 ≥1px
  → GaussianSplat                  # autoSort 保证遮挡正确
  → WebGPURenderer                 # 无 WebGPU 时 three 自动回退 WebGL2
```

两个改动前必读的坑（`src/lib/gaussianSplat.js` 顶部有完整注释）：

1. **绝对不要用 `group.scale.y = -1` 做轴系转换**。那是镜像（det = -1），会让高斯四边形的绕序翻转、被背面剔除，结果是**一片空白**。要用旋转 `diag(1, -1, -1)`。
2. SHARP 的高斯常常只有亚像素量级，而 three 的 `GaussianSplat` 用 `alphaScale = sqrt(detBase / det)` 做能量守恒，亚像素高斯会把 α 压到接近 0——同样看不见。所以载入后必须把协方差各向同性地放大到至少 `DEFAULT_MIN_PX = 1.0` 像素。

## 部署

三选一，产物都是同一份 `out/`。

**GitHub Pages（免费）** — 推 `main` 即上线，`.github/workflows/deploy.yml` 会 `npm ci` → `build:static` → 校验 `out/index.html` → 发布。仓库 Settings → Pages → Source 选 **GitHub Actions** 即可。

> 注意：`basePath` 只改写 Next 产出的链接，改不了源码里 `'/models/...'` 这类绝对路径。要让站点跑在**根路径**（`<user>.github.io`），否则资源会 404。项目页子路径需要改的 29 处位置见 [deploy/GITHUB.md](deploy/GITHUB.md) §8。

**自有服务器 + nginx** — 已配好，见 [deploy/README.md](deploy/README.md)：`tar -czf` 打包 `out/`，`scp` 上传解包，nginx `try_files $uri $uri.html $uri/index.html $uri/`，`/models/` 关闭 gzip 并带 `Accept-Ranges`（模型要能断点续传）。

**Docker** — `deploy/Dockerfile` + `deploy/nginx-docker.conf`。

## 体积与性能

| 项 | 数值 |
| --- | --- |
| 远端仓库体积 | ≈ 338 MB（只含 `.ply` 的当前远端，GitHub 统计值） |
| 工作区 `public/` | ≈ 644 MB（`.ply` 源文件 511 MB + 量化 `.bin` 133 MB） |
| 发布产物 | **179 个文件 / 114 MB**（`.bin` 版，只含被引用的 5 个模型） |
| 单文件最大 | 19.1 MB（量化 `.bin`）；源 `.ply` 63 MB，均在 GitHub 100 MB 硬限内，不必上 LFS |
| 首屏 | 纯静态 HTML + CSS，无服务端渲染等待 |
| Pages 流量 | 软限 100 GB/月 ≈ 19 MB 模型约 5,200 次浏览/月 |

模型是唯一的体积大头。真要长期对外，把 `.ply` 从仓库里挪去对象存储、仓库只留 `.bin` 和路径，是最省心的做法。

## 开发约定

- **内容与代码分离**：文案、图片、模型路径进 `src/data/`，页面只读数据。`flowers.js` 里的固定文案（中文名 / 英文名 / 引言）来自设计稿，不得改写或"顺手优化"。
- **路由集中**：所有站内链接走 `ROUTES`，不写死字符串。
- **静态优先**：不引入任何需要服务端能力的 API（cookies / headers / 动态 fetch / 动态路由未枚举）。新增页面必须能 `generateStaticParams` 枚举完。
- **动画必须可降级**：新动画挂 `useReducedMotion`，别在 `prefers-reduced-motion` 下硬播。
- **不改素材就完事**：`public/` 下素材体积大，替换模型请重跑 `quantize-splat.mjs`，并把 `.ply` 留在仓库外或按现有方式提交（换模型等于在 git 历史里再存一份 63 MB，一年换几次没问题，频繁换就走 LFS 或对象存储）。

提交前本地过一遍：

```bash
npm run build:static && npm run serve:out
```

详见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 文档

| 文档 | 内容 |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 目录职责、数据流、组件分层、为什么这么切 |
| [docs/MODELS.md](docs/MODELS.md) | 高斯泼溅量化格式、管线、验收口径、坑 |
| [docs/DEPLOY.md](docs/DEPLOY.md) | GitHub Pages / nginx / Docker 三条发布路径与验收清单 |
| [deploy/GITHUB.md](deploy/GITHUB.md) | 仓库 + Pages 的逐步操作（含子路径需要改的 29 处） |
| [docs/REPO-SETUP.md](docs/REPO-SETUP.md) | 仓库网页侧设置清单（About / topics / 分支保护 / Pages / Security） |
| [CONTRIBUTING.md](CONTRIBUTING.md) | 参与开发的环境、硬约束、提交与自检 |
| [CHANGELOG.md](CHANGELOG.md) | 版本记录 |
| [SECURITY.md](SECURITY.md) | 漏洞报告方式 |
| [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) | 行为准则 |

## 许可

代码以 [MIT](LICENSE) 许可发布。`public/` 下的图片、摄影、字体、长文与高斯模型**不在 MIT 范围内**，版权归各自作者所有，未经许可不得转载或商用。
