# 部署

三条路，产物都是同一份 `out/`。先看选哪条，再看细节。

| | GitHub Pages | 自有 VPS + nginx | Docker |
| --- | --- | --- | --- |
| 成本 | 0 | 机器 / 域名 / 带宽 | 同左 + 镜像托管 |
| 上线方式 | 推 `main` 自动构建发布 | `tar` + `scp` + `reload` | `docker run` / compose |
| 域名 | `<user>.github.io` 免费子域 | 随意 | 随意 |
| 大陆访问 | 不稳定，常需代理 | 看机房 | 看机房 |
| 19 MB 模型 | 吃 Pages 流量（软限 100 GB/月） | 吃自己带宽 | 吃自己带宽 |
| 适合 | 演示、作品集、让 CI 帮你验构建 | 真对外 | 已有 Docker 流水线 |

**共同前提**：先本地出一份产物，再谈部署。产物不对，三条路都白搭。

```bash
npm ci
npm run build:static        # → out/（整目录替换旧的 out）
npm run serve:out           # http://localhost:3125，先把要发的行为验一遍
```

产物健康度：`out/index.html` 存在、`out/404.html` 存在、`out/models/` 里只有被 `src/data/flowers.js` 引用的 5 个 `.bin`、总大小 ≈ 114 MB / 179 文件。`build:static` 会自动剔除未被引用的模型，这一步不需要手工删。

---

## 路径 A：GitHub Pages

仓库里 `.github/workflows/deploy.yml` 已经就位，推 `main` 就会跑：

```text
checkout → setup-node 22 (npm cache) → 推导 base path → npm ci
  → npm run build:static → 校验 out/index.html → upload-pages-artifact(out)
  → deploy-pages
```

网页上只需一次：**Settings → Pages → Build and deployment → Source** 选 **GitHub Actions**。

### base path 是唯一的坑

workflow 会自动推导：

```text
仓库名 == "<owner>.github.io"  → base path = ""        （根路径）
其它仓库                        → base path = "/<repo>"（项目页子路径）
```

也可以在 **Settings → Secrets and variables → Actions → Variables** 里加 `BASE_PATH` 手工覆盖。

**但 `basePath` 只改写 Next 自己产出的链接，改不了源码里的绝对路径字符串。** 站点里写死的 `/models/*.bin`、`/images/*.jpg`、`/backdrops/*.jpg`、`/fonts/*` 在子路径下全部 404 —— 表现是"页面能开、但花转不出来、字体掉回系统衬线"。

所以：

- **推荐**：让站点跑在**根路径**。把仓库名改成 `<owner>.github.io`（或绑自定义域名），base path 自动为空，一行代码都不用改。
- 要留在 `/explore/` 子路径：需要逐个套 `asset()` 前缀，位置清单见 [deploy/GITHUB.md](../deploy/GITHUB.md) §8（CSS 里那三处 `url('/fonts/...')` 最麻烦，`asset()` 用不上）。

### Pages 的其它边界

- 单站点发布上限 1 GB（当前 114 MB，安全）
- 流量软限 100 GB/月，19 MB 模型 ≈ 5,200 次浏览/月
- Pages 只把 `/x` 映射到 `x.html`，**不把** `/x/` 映射到同一文件。站内链接本来就是无斜杠形式；要两种都通，在 `build-static.mjs` 末尾把每个 `page.html` 再复制一份到 `page/index.html`
- 私有仓库开 Pages 需要付费计划；公开仓库免费，Actions 分钟也不计费

---

## 路径 B：自有 VPS + nginx

完整步骤（含建机器、装 nginx、证书、systemd）见 [deploy/README.md](../deploy/README.md)，这里只列日常更新的主干：

```bash
# 本机
cd explore
npm run build:static
tar -czf out.tar.gz -C out .

# 上传（本机若不能直连公网，走代理隧道）
scp out.tar.gz ubuntu@<SERVER_IP>:/tmp/

# 服务器
sudo rm -rf /var/www/explore.new && sudo mkdir -p /var/www/explore.new
sudo tar -xzf /tmp/out.tar.gz -C /var/www/explore.new
sudo mv /var/www/explore /var/www/explore.bak
sudo mv /var/www/explore.new /var/www/explore
sudo chown -R www-data:www-data /var/www/explore
sudo systemctl reload nginx
```

**回滚**就是反向 mv 一次：`explore.bak` 还在。

### nginx 关键规则（`deploy/nginx-explore.conf`）

```nginx
location / {
    try_files $uri $uri.html $uri/index.html $uri/ =404;
}

# 模型要能断点续传，且不要 gzip（已压缩过的二进制，再压没收益还费 CPU）
location /models/ {
    gzip off;
    add_header Accept-Ranges bytes;
    add_header Cache-Control "public, max-age=604800";
}

# 带 hash 的构建产物可以长缓存
location /_next/static/ {
    add_header Cache-Control "public, max-age=31536000, immutable";
}

error_page 404 /404.html;
```

`try_files` 的顺序是这套静态化的核心：`/flower/sakura` → `flower/sakura.html`，`/flower/sakura/` → `flower/sakura/index.html`，找不到才回 404 页。**本地 `npm run serve:out` 模拟的就是这条规则**，所以本地过了线上基本也过。

---

## 路径 C：Docker

```bash
docker build -f deploy/Dockerfile -t explore:latest .
docker run -d --name explore -p 8080:80 explore:latest
```

镜像用 `deploy/nginx-docker.conf`，`try_files` 与上面一致。适合已经有 compose / K8s 的场景，或者想让一台机器同时跑多个静态站。

---

## 验收清单

部署完按顺序打一遍，四条都要对：

```text
GET /                       200  index.html
GET /flower/sakura          200  flower/sakura.html（直接输 URL，不是只有点进去才对）
GET /read/ming              200  read/ming.html（内嵌 1 MB 自包含长文）
GET /models/sakura.bin      200  19 MB，Content-Length 正确、Accept-Ranges: bytes
GET /nope                   404  自定义 404 页（不是服务器默认页、不是 GitHub 默认页）
```

再用浏览器过一遍**只能用眼睛验的两件事**：

1. 3D 页那朵花能转、不是一片空白（空白多半是轴系镜像或亚像素高斯问题，见 [MODELS.md](MODELS.md)）
2. 首屏没有"先闪一帧首页再被开场动画盖住"，也没有滚动被锁死（`intro-pending` 相关，见 [ARCHITECTURE.md](ARCHITECTURE.md)）

---

## 两条路的产物是同一份

GitHub Pages 与自有 VPS 之间随时可以切：`out/` 是同一个目录，CI 与本机跑的是同一个 `build:static`。常见的组合是 **GitHub 当版本管理 + CI 验构建，自有 VPS 对外提供访问**。
