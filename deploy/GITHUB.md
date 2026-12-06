# 把 explore 放到 GitHub 仓库 + 自动上线（操作流程）

适用：`D:\Flower-3DGS\explore` 这一份 Next 静态站。全程 Windows PowerShell，命令都在 `D:\Flower-3DGS\explore` 里执行。

---

## 0. 先看体积账（决定仓库怎么建）

| 项 | 体积 | 进仓库？ |
| --- | --- | --- |
| `src/` + 配置 + `scripts/` | 0.3 MB | ✅ |
| `public/` | 411.8 MB（`models/` 395.4 MB，5 个 `.ply` 各 63 MB） | ✅ 必须（CI 构建要用） |
| `out/` 构建产物 | 413.7 MB / 181 文件 | ❌ 不进仓库，由 Actions 现构建（`.gitignore` 已排除） |
| `node_modules/`、`.next/`、`.npm-cache/` | 800 MB+ | ❌ 已排除 |

GitHub 的硬限制，与这套体积的关系：

- **单文件 100 MB**：5 个 `.ply` 各 63 MB，**过**。但再大一点就必须 LFS。
- **仓库建议 < 1 GB**、Pages 单站点发布上限 **1 GB**：源码仓 ≈ 412 MB，发布产物 ≈ 414 MB，都过。
- Pages 流量软限 **100 GB/月**：一次花页要拉 63 MB，约 **1,500 次浏览/月**打满。超了 Pages 不立刻断，但会变慢/被提示。
- 私有仓库开 Pages 需要付费计划（Pro/Team）；**公开仓库完全免费**，Actions 分钟数也不计费。

---

## 1. 前置检查

```powershell
cd D:\Flower-3DGS\explore
git --version          # 本机已有 2.56.0
git config --global user.name  "你的名字"
git config --global user.email "你的邮箱"
```

大文件推送前先放宽 HTTP 缓冲，否则 412 MB 的首次 push 容易 `RPC failed`：

```powershell
git config --global http.postBuffer 524288000
git config --global http.version HTTP/1.1
```

---

## 2. 初始化本地仓库并提交

`.gitignore` 已就位（`node_modules`、`.next`、`.next-export`、`out`、`.npm-cache`、`*.log`），不用再改。

```powershell
cd D:\Flower-3DGS\explore
git init -b main
git add -A
git status --short | Measure-Object -Line      # 看进仓文件数，应当 ~150 个（不是 1 万）
git commit -m "explore: 花卉 3DGS 站点静态化（next 16 静态导出 + 部署配置）"
```

体积自查（提交前后都值得看一眼）：

```powershell
git count-objects -vH          # size-pack 约 400 MB
git ls-files -s | Measure-Object -Line
```

---

## 3. 在 GitHub 建空仓库

**网页方式**：github.com → New repository → 名字二选一，**不要**勾 Add README / .gitignore / license（保持空仓）：

| 仓库名 | 站点地址 | 是否要改代码 |
| --- | --- | --- |
| `<你的用户名>.github.io` | `https://<用户名>.github.io/`（根路径） | **不用改**，推荐 |
| 任意名字，如 `explore` | `https://<用户名>.github.io/explore/`（子路径） | 需要 `NEXT_BASE_PATH=/explore` + 改 29 处绝对资源路径（见 §8） |

**命令行方式**（装了 gh 才行；本机没有，`winget install GitHub.cli` 可装）：

```powershell
gh auth login
gh repo create explore --public --source . --remote origin --push
```

---

## 4. 关联远端并推上去

```powershell
cd D:\Flower-3DGS\explore
git remote add origin https://github.com/<用户名>/<仓库名>.git
# 密码位置填 Personal Access Token（GitHub 已不接受账号密码）：Settings → Developer settings → Tokens (classic) → repo 权限
git push -u origin main
```

SSH 方式（更省事，之后不用 token）：

```powershell
ssh-keygen -t ed25519 -C "you@example.com"      # 一路回车
Get-Content $env:USERPROFILE\.ssh\id_ed25519.pub | Set-Clipboard
# 粘到 GitHub → Settings → SSH and GPG keys → New SSH key
git remote set-url origin git@github.com:<用户名>/<仓库名>.git
git push -u origin main
```

首次 push 传 ~412 MB，视上行带宽 5～30 分钟。

---

## 5. 打开 Pages（用 Actions 发布，不要用分支）

仓库里已经有 `D:\Flower-3DGS\explore\.github\workflows\deploy.yml`，它会在每次 push 到 `main` 时：`npm ci` → `npm run build:static` → 上传 `out/` → 发布。

网页上只需一次：

1. Settings → **Pages**
2. **Build and deployment → Source** 选 **GitHub Actions**（不要选 Deploy from a branch）
3. Actions 标签页看 `Deploy to GitHub Pages` 跑完，两次绿勾 ≈ 2～4 分钟
4. 回到 Pages 页，顶部会给出站点地址

worfklow 的关键设计：

- `permissions: pages: write` + `id-token: write`，`concurrency: pages` 保证同时只跑一个部署
- `BASE_PATH` 自动推导：`<owner>.github.io` → 空；其它仓库 → `/<repo>`；要覆盖就在 Settings → Variables 加 `BASE_PATH`
- `Sanity check` 步骤会在 `out/index.html` 缺失时直接失败，避免发一个空站
- `upload-pages-artifact path: out` —— 只有 `out/` 会被发布，源码不进站点

---

## 6. 上线后按这个顺序验收

```text
https://<域名>/                      首页，开场动画 + 5 张卡片
https://<域名>/flower/sakura         直接输入 URL（刷新也是这页）
https://<域名>/read/ming             长文页（内嵌 1 MB 的 ming/index.html）
https://<域名>/models/sakura.ply     63 MB 模型，浏览器会下载
https://<域名>/随便什么东西            出现自定义 404 页，不是 GitHub 默认页
```

四条都可能踩的坑：

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 首页白屏 / 控制台 `/_next/...` 404 | 项目页没加 basePath | 确认 Actions 里 `base path = '/仓库名'`，或在 Variables 里手工设 `BASE_PATH` |
| 页面在但模型转不动、`/models/*.bin` 404 | 源码里 29 处写死了 `/models`、`/images` 绝对路径，basePath 不会改写字符串 | 见 §8，改走 `NEXT_PUBLIC_BASE_PATH` 前缀；或直接用用户页/自定义域名跑根路径 |
| `/flower/sakura` 能开但 `/flower/sakura/` 404 | Pages 只把 `/x` 映射到 `x.html`，不把 `/x/` 映射到同一文件 | 站内链接本来就是无斜杠形式；要两种都通则加 §9 的 postbuild 复制 |
| 字体变成系统衬线 | CSS 里 3 处 `url('/fonts/...')` 也是绝对路径 | 同 §8 |

---

## 7. 日常迭代与回滚

```powershell
cd D:\Flower-3DGS\explore
git add -A
git commit -m "fix: 首页卡片间距"
git push            # push 完 2~4 分钟自动上线

git log --oneline -5
git revert <commit> && git push     # 回滚上一次
```

本地验证顺序（推之前先本地过一遍，比等 CI 快）：

```powershell
npm ci
npm run build:static                    # 产物进 out/（会整目录替换旧的 out）
npm run serve:out                       # 3125 起静态服务器，行为对齐 nginx/Pages
```

⚠️ `npm run build:static` 会删掉并重建 `out/`，正在跑的 `serve:out` 不需要重启（它是按请求读盘的）。

**模型改了要重新提交**：`public/models/*.ply` 已进 git 历史，换模型等于在历史里再存 63 MB。一年换几次没问题；频繁换就走 LFS（§10）。

---

## 8. 项目页（子路径 `/仓库名/`）需要改的代码

根路径部署（用户页、自定义域名、自己的 nginx）**一行都不用改**。走项目页才需要：

**① 配置**（已内置，改由环境变量驱动）

`next.config.mjs` 已有：

```js
basePath: process.env.NEXT_BASE_PATH || undefined,
```

**② 运行期字符串路径**（basePath 管不到的地方）—— 新增 `src/lib/asset.js`：

```js
const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
export const asset = (p) => `${BASE}${p}`;
```

然后在构建环境里加 `NEXT_PUBLIC_BASE_PATH=/仓库名`，并把下面这些位置套上 `asset()`：

| 文件 | 行 | 现状 |
| --- | --- | --- |
| `src/data/flowers.js` | 22, 23, 24, 34, 35, 36, 45, 46, 47, 55, 56, 58, 66, 67, 68 | `image: '/images/x.jpg'`、`model: '/models/x.bin'`、`backdrop: '/backdrops/x.jpg'` |
| `src/data/carousel.js` | 6 | `` `/images/carousel3/${n}.webp` `` |
| `src/data/zine.js` | 31 | `` `/images/zine/p${...}.webp` `` |
| `src/app/read/[slug]/page.js` | 31, 39, 48 | `src: '/images/reading/*.webp'` |
| `src/components/epilogue/Epilogue.jsx` | 216 | `src="/images/epilogue/lily.webp"` |
| `src/data/readEmbeds.js` | 10, 12, 14, 16 | `/ming/`、`/xin2/`、`/iris/`、`/tiandi/` 的 iframe src |
| `src/app/layout.js` | 41 | `<Script src="/reveal.js">` |
| `src/styles/globals.css` | 9 | `url('/fonts/Semestha.ttf')` |
| `src/components/read/ReflectionCard.module.css` | 15, 23 | `url('/fonts/CormorantGaramond-*.woff2')` |

CSS 的三处 `url()` 用 `asset()` 不行，得写成相对路径（`url('../../../public/fonts/...')` 不推荐），最省事的办法是：**别走项目页**，用用户页或自定义域名。

**③ 子路径下 `<Link>` 无需改动**，next/link 自己会拼 basePath。

---

## 9. 可选：让 `/x` 和 `/x/` 两种形式都通

`build-static.mjs` 里 `fs.renameSync(distDir, outDir)` 之后加一段（约 10 行）：

```js
// 每个 page.html 额外复制一份 page/index.html，兼容带斜杠的访问
const pages = [];
(function collect(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) collect(full);
    else if (e.name.endsWith('.html') && e.name !== 'index.html' && e.name !== '404.html') pages.push(full);
  }
})(outDir);
for (const f of pages) {
  const d = path.join(path.dirname(f), path.basename(f, '.html'));
  fs.mkdirSync(d, { recursive: true });
  fs.copyFileSync(f, path.join(d, 'index.html'));
}
```

代价：HTML 从 12 个变 24 个，多约 200 KB；nginx 的 `try_files` 仍然先命中 `x.html`，行为不变。

---

## 10. 可选：模型走 LFS（只在频繁替换模型时才值得）

```powershell
git lfs install
git lfs track "public/models/*.ply"
git add .gitattributes
git lfs ls-files
```

注意 LFS 免费额度是 **1 GB 存储 + 1 GB/月流量**：5 个模型 315 MB 已吃掉三分之一存储，而**每次 Actions 构建都会重新拉一遍 LFS 对象**，一个月十几次部署就把带宽额度烧光，随后构建直接失败。所以：模型基本不变 → 普通 git 更省心；模型常换 → 干脆把 `.ply` 放到对象存储/CDN，仓库只留路径。

---

## 11. 与「自己的服务器 + nginx」怎么选

| | GitHub Pages | 自己的 VPS |
| --- | --- | --- |
| 成本 | 0 | 域名/带宽/机器 |
| 部署 | push 即上线 | `tar + scp + nginx`（见 `deploy/README.md`） |
| 域名 | `<user>.github.io` 免费子域，也可绑自己的 | 自由 |
| 63 MB 模型 | 每次浏览吃 Pages 流量（100 GB/月） | 吃自己带宽 |
| 需要 Node | 不需要 | 不需要 |
| 大陆访问 | 不稳定，常需代理 | 看机房 |

结论：**先公开仓库 + 用户页仓库名跑通看效果，真要长期对外就搬到自己 VPS/对象存储**，GitHub 仓库当版本管理和 CI 用，两边产物是同一份 `out/`。

---

## 12. 一分钟速查

```powershell
cd D:\Flower-3DGS\explore
git init -b main; git add -A; git commit -m "init"
git remote add origin https://github.com/<用户名>/<仓库名>.git
git push -u origin main
# 然后 GitHub → Settings → Pages → Source: GitHub Actions
```
