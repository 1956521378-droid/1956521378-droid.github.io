# 架构

一句话：**数据在 `src/data/`，页面只是排版，交互组件才碰浏览器。**

整站没有任何服务端能力——没有 cookies、没有 headers、没有运行期 fetch、没有未枚举的动态路由，所以 `next build` 能 `output: 'export'` 出一份纯静态 `out/`。这条约束决定了下面所有的分层。

## 数据流

```text
src/data/*.js            静态内容（花、卡片、阅读、长文入口）
        │
        ├─→ src/app/**/page.js        服务端组件：读数据、generateStaticParams、generateMetadata
        │        │
        │        └─→ src/components/**   大多是 'use client'：动画、3D、iframe、转场
        │
        └─→ src/lib/routes.js         路由字符串唯一来源
                │
                └─→ TransitionLink     站内链接统一出口
```

`src/lib/` 里没有 UI：3DGS 几何计算、量化模型解析、底色取样、GSAP 注册都在这里，方便单独推理和复用。

## 分层规则

| 层 | 位置 | 是否 client | 职责 |
| --- | --- | --- | --- |
| 路由 / 页面 | `src/app/**` | ❌ 服务端组件 | `generateStaticParams` 枚举所有 slug，`generateMetadata` 出标题，`notFound()` 兜未命中 |
| 内容数据 | `src/data/**` | ❌ | 唯一的内容来源，页面不写死文案 |
| 展示组件 | `src/components/**` | ✅ 多数 `'use client'` | 动画、3D、iframe、转场、表单式交互 |
| 纯逻辑 | `src/lib/**` | ❌ | 3DGS 轴系/协方差、量化解析、路由、取样 |
| 全局样式 | `src/styles/globals.css` | — | 设计变量、排版、入场动效类（`.enter` / `.enter-N`） |

判断标准：**需要 `useEffect` / `useState` / 浏览器 API 的才加 `'use client'`。** 页面本身保持服务端组件，这样静态导出时 slug 能在构建期就枚举完。

## 关键机制

### 1. 开场动画不闪一帧（`src/app/layout.js`）

`<html>` 在服务端就带 `class="intro-pending"`，首屏内容照常写进 DOM、图片照常预加载，但用户看不到"先显示一帧首页再被开场盖住"。

内联的 `INTRO_BOOT` 脚本同时负责反向操作：**不是首页就把 `intro-pending` 摘掉**。否则其它路由会带着 `overflow:hidden` 落地，滚动被锁死，阅读页正文和翻页器永远翻不出来——这是曾经真实踩到的坑。

`<noscript>` 里再兜一层：没有 JS 时 GSAP 永远等不到，直接把覆盖层 `display:none`、首页 `opacity:1`、`overflow:auto` 还原。

### 2. 页面转场按 pathname 重挂

`PageTransition` 包在 `children` 外层，以 `pathname` 作为 key 重挂，从而重放淡入。`TransitionLink` 是它的配套链接组件，保证站内跳转走同一条过渡。

### 3. 3D 舞台的构图（`src/components/flower/GaussianSplatStage.jsx`）

桌面端左侧有一条宽 `min(34vw, 520px)` 的文字竖栏，花**不能压在字上**。做法是相机用 view offset 把主体推到竖栏右侧那片空场；竖屏则改成文字压在底部渐隐带上、主体收到上半屏。取景补偿量来自 `src/data/flowers.js` 每朵花的 `framing.scale`（浅色高调图自动取景会偏保守，个别花需要推近一点）。

### 4. 墨色跟着底色走（`src/lib/backdropTone.js`）

阅读页整屏嵌的是同源 iframe，顶上是整幅照片，角落的"返回首页"必须跟着底色换墨色。取样顺序：

1. 落点上/附近的 `<img>`，按 `cover` 比例**反解出这一点在原图上的位置**，只取那一小块算平均色
2. 该元素（含 `::before`）或祖先的 `background-image`，同样反解后取样
3. 都没有，读落点那层自己的 `background-color`

整图平均会把深色星空的亮星压掉、把浅色纸面的暗角吃掉，落到字上就偏了——所以必须反解到"这一点"。全拿不到回 `'unknown'`，交给 CSS 里同向微光兜底。

### 5. 全局文字渐显

`public/reveal.js` 由 `layout.js` 以 `strategy="afterInteractive"` 挂载，只处理此刻在视口下方的文字块，滚动到再淡入。

## basePath 与绝对路径（部署约束）

`next.config.mjs` 的 `basePath` 只改写 Next 自己产出的链接，**改不了源码里的字符串**。而未加 `asset()` 前缀的绝对路径散落在：

- `src/data/flowers.js` 的 `image` / `model` / `backdrop`
- `src/data/carousel.js`、`src/data/zine.js`
- `src/app/read/[slug]/page.js`
- `src/components/epilogue/Epilogue.jsx`
- `src/styles/globals.css`、`src/components/read/ReflectionCard.module.css` 的 `url('/fonts/...')`

结论：**部署在域名根路径（自有域名 / nginx / `<user>.github.io`）一行都不用改；要跑在 `/仓库名/` 子路径才需要逐个套 `asset()`，CSS 里那三处还得另想办法。** 详见 [DEPLOY.md](DEPLOY.md)。

## 扩展点

**加一朵花**：往 `src/data/flowers.js` 的数组里加一项（`slug` / `nameZh` / `nameEn` / `quote` / `image` / `model` / `backdrop` / `accent` / 可选 `framing`），把素材放进 `public/`，跑一次 `quantize-splat.mjs`。`generateStaticParams` 会自动带上它，页面代码不用动。

**加一个阅读页**：在 `src/data/readings.js` 里加 slug 与 block 数组。block 目前支持：

```js
{ type: 'text',  html: '<p>…</p>' }
{ type: 'image', src: '/images/…', alt: '…', ratio: '3/4' }
```

**整屏内嵌一份自包含 HTML**：参照 `/read/ming` —— 素材放 `public/<name>/index.html`，入口登记在 `src/lib/readEmbeds.js`，页面用 `HtmlEmbed` 挂载，`ReadBackLinks` 负责返回。

**新增交互组件**：加 `'use client'`，动画挂 `useReducedMotion`，别在 `prefers-reduced-motion` 下硬播。
