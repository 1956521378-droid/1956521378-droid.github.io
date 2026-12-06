# explore · 公网部署（无域名，只用 IP）

站点：Next.js 16.4.6 / React 19 / three 0.187（3DGS 展示）
目标：把 `localhost:3125` 这个站放到一台有公网 IP 的服务器上，用 `http://<IP>/` 访问。

---

## 0. 先确认：代码是不是全在工作区

是。源码只有一份：`D:\Flower-3DGS\explore`

| 部分 | 位置 | 说明 |
| --- | --- | --- |
| 页面 / 组件 / 数据 | `explore/src` | 40 个文件、约 180 KB，全部是源文件 |
| 静态素材 | `explore/public` | 411 MB，其中 8 个 `.ply` 占 395 MB |
| 构建配置 | `explore/next.config.mjs`、`package.json`、`jsconfig.json` | |
| 依赖 | `explore/node_modules`（345 MB，11827 文件） | 服务器**不需要**上传，静态部署用不到 |
| 构建缓存 | `explore/.next` | 本机 `next dev / next start` 用；不传 |
| 现成产物 | `explore/out` | **413.7 MB / 181 文件**，可直接整目录上传 |

另外：`website/` 是另一个 Next 项目（`flower-3dgs-website`，32 KB 源码 + 2 个 63 MB 花模型），跟 3125 这个站无关。
3125 端口上跑的就是 `explore`（页面 `<title>explore</title>`、首屏 `EXPIORE` 开场动画都对得上）。

**为什么能纯静态**：`src` 里没有任何 `cookies()` / `headers()` / `fetch()` / `next/image` / Route Handler；
两个动态路由 `/flower/[slug]`、`/read/[slug]` 都写了 `generateStaticParams()`，构建期就把 5 个 slug 全渲染成 HTML。
所以服务器上不需要 Node、不需要 `next start`，一个 nginx 就够。

已验证（本机模拟 try_files 跑 `out/`）：

```
/                      200  index.html
/flower/sakura         200  flower/sakura.html
/read/tulip            200  read/tulip.html        （翻页阅读器那篇）
/read/ming             200  read/ming.html         （内嵌长文 iframe）
/models/sakura.ply     200  63 MB，octet-stream 流式返回
/不存在的路径           404  404.html
```

---

## 1. 构建（本机，Windows）

```powershell
cd D:\Flower-3DGS\explore
npm run build:static
```

产物在 `explore/out`。`build:static` 和 `npm run build` 的区别：

- 用独立构建目录 `.next-export`，**不会破坏**正在跑的 `next dev` / `next start`（`.next`）
- 构建完把结果整体移到 `out/`，旧的 `out/` 整个删掉重来，避免残留文件混进上传包
- 配置由 `next.config.mjs` 里的 `NEXT_EXPORT=1` 触发，日常 `npm run dev` / `npm start` 行为不变

体积构成：`models` 395.4 MB、`_next`（HTML/CSS/JS，文件名带 hash）1.6 MB、其余图片与内嵌长文 ~17 MB。

> 省流：`public/models/tulip-bloom.ply`（49.6 MB）和 `tulip-pink.ply`（30.8 MB）没有被
> `src/data/flowers.js` 引用，纯占体积。打包时可以剔掉，上传量 413.7 MB → 333 MB。

---

## 2. 服务器

一台最便宜的 VPS 就够（静态文件，不跑计算）：

| 项 | 要求 |
| --- | --- |
| 系统 | Ubuntu 22.04 / 24.04（Debian 12 同理） |
| 规格 | 1 核 1 GB，磁盘 ≥ 5 GB |
| 软件 | 只要 nginx；**不装 Node** |
| 网络 | 公网 IPv4；安全组放行 TCP 80（上 HTTPS 再放 443） |
| 带宽 | 建议 ≥ 5 Mbps 或按量；单个花页要下 63 MB 模型，带宽越小首屏越久 |

```bash
apt update && apt install -y nginx
mkdir -p /var/www/explore
```

---

## 3. 上传

本机（Windows 10+ 自带 `tar` 与 OpenSSH 的 `scp`）：

```powershell
cd D:\Flower-3DGS\explore
tar -czf ..\out\_scratch\explore-out.tar.gz -C out `
    --exclude=models/tulip-bloom.ply --exclude=models/tulip-pink.ply .
scp ..\out\_scratch\explore-out.tar.gz root@SERVER_IP:/tmp/
scp deploy\nginx-explore.conf            root@SERVER_IP:/tmp/
```

服务器：

```bash
tar -xzf /tmp/explore-out.tar.gz -C /var/www/explore
chown -R www-data:www-data /var/www/explore
```

（`tar -czf` 对 `.ply` 几乎不压缩，包还是 330 MB 左右，传得慢属于正常；后续更新可以用
`rsync -avz --delete out/ root@SERVER_IP:/var/www/explore/`，只传变化的 chunk。）

---

## 4. nginx

```bash
cp /tmp/nginx-explore.conf /etc/nginx/sites-available/explore
ln -sf /etc/nginx/sites-available/explore /etc/nginx/sites-enabled/explore
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
```

`deploy/nginx-explore.conf` 里几个非默认项，都是为了这个站：

| 指令 | 为什么 |
| --- | --- |
| `try_files $uri $uri.html $uri/index.html` | 静态导出是 `flower/sakura.html` 而不是目录。少了 `$uri.html`，`/flower/sakura` 直接 404（最常见坑） |
| `location ~ ^/(.+)/$` | 兜住带尾斜杠的 `/flower/sakura/`（`/ming/` 这类真目录仍走 `$1/index.html`） |
| `/models/` 段 `gzip off` + `default_type application/octet-stream` | 63 MB 二进制 float，压缩率 5–10%，压了纯烧 CPU；同时避免被当文本处理 |
| `/models/` `Accept-Ranges: bytes` + 30 天缓存 | 断点续传、二次访问不重下 |
| `/_next/static/` `immutable` | 文件名带内容 hash，可以永久缓存 |
| `error_page 404 /404.html` | 用 Next 导出的 404 页，而不是 nginx 默认页 |

---

## 5. 放行端口

```bash
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable
```

**别忘了云厂商控制台的安全组**（阿里云 ECS / 腾讯 CVM / 华为云 ECS）：入方向放行 80、443。
只开 ufw 不开安全组，外面照样连不上。

---

## 6. 验证

```bash
curl -I http://SERVER_IP/                          # 200 text/html
curl -I http://SERVER_IP/flower/sakura             # 200，不是 404
curl -I http://SERVER_IP/models/sakura.ply         # 200，content-length ≈ 66060288
curl -s http://SERVER_IP/ | grep -o 'EXPIORE'      # 有输出说明是这份构建
```

浏览器里走一遍：首页开场动画 → 点一张花 → 3DGS 模型加载（会看到进度，63 MB）→ 右下「阅读」。

打不开就对日志：

```bash
tail -f /var/log/nginx/explore.error.log
tail -f /var/log/nginx/error.log
```

---

## 7. HTTPS：不买域名也能有真证书

**这件事值得做，不是洁癖**：Chrome 只在 secure context（https 或 localhost）里暴露 `navigator.gpu`。
站点用的是 `WebGPURenderer`，`http://IP` 下 `navigator.gpu` 不存在，three 会静默回退 WebGL2 ——
能看，但少了 WebGPU 那条路。所以纯 IP + HTTP 属于「能用」而不是「跑在设计路径上」。

### 方案 A：sslip.io（推荐，免注册、免买域名、真证书）

`sslip.io` 是个通配 DNS：`203.0.113.10.sslip.io` 永远解析到 `203.0.113.10`。
把它当域名用，Let's Encrypt 就肯签。

```bash
apt install -y certbot python3-certbot-nginx
certbot --nginx -d 203.0.113.10.sslip.io --agree-tos -m you@example.com --redirect
```

certbot 自己改写 nginx 配置、加 443 server 块并续期。访客地址变成
`https://203.0.113.10.sslip.io/`，证书受信任，WebGPU 可用。

### 方案 B：自签证书（不依赖任何外部服务）

```bash
mkdir -p /etc/nginx/tls
openssl req -x509 -newkey rsa:2048 -nodes -days 3650 \
  -keyout /etc/nginx/tls/explore.key -out /etc/nginx/tls/explore.crt \
  -subj "/CN=explore" -addext "subjectAltName=IP:203.0.113.10"
cp deploy/nginx-explore-tls.conf /etc/nginx/sites-available/explore
nginx -t && systemctl reload nginx
```

浏览器会弹「不安全」，点「继续前往」后页面正常运行，且仍是 secure context（WebGPU 可用）。
代价是每台新设备都要点一次，而且 `fetch` 到 http 资源会被拦。

### 方案 C：Cloudflare Tunnel（临时域名）

`cloudflared tunnel --url http://localhost:80` 会给一个 `xxx.trycloudflare.com`。
零成本、零端口，但 63 MB 模型走 Cloudflare 边缘，免费套餐下体验一般，只适合临时演示。

---

## 8. 备选：不想搞 nginx

### Docker

```bash
docker build -t explore:latest .
docker run -d --name explore -p 80:80 --restart=always explore:latest
```

### Node 常驻（`next start` + 反代）

只有将来真要用 SSR/API 才需要。见 `deploy/explore.service`：把整个项目（含 `node_modules`，
或服务器上 `npm ci`）放到 `/opt/explore`，`systemctl enable --now explore`，nginx
`proxy_pass http://127.0.0.1:3125;`。这条路要多维护一个 Node 进程、多传 345 MB 依赖，
对一个全静态站是纯负担。

### 为什么不用免费静态托管

| 平台 | 卡点 |
| --- | --- |
| Cloudflare Pages | 单文件上限 25 MiB，63 MB 的 `.ply` 传不上去 |
| Netlify / Vercel 静态 | 单文件上限同样卡在 100 MB 以内的软限制与构建产物限制，模型极易踩线 |
| 对象存储静态网站（OSS/COS） | 默认域名访问 HTML 常被强制下载，静态网站托管要求绑自定义域名 |

所以「一台 VPS + nginx」是最省事且唯一稳的路线。

---

## 9. 已知坑

| 现象 | 原因 / 处理 |
| --- | --- |
| `/flower/sakura` 404 | nginx 少了 `$uri.html`；用本目录的配置 |
| 模型一直转圈 / 控制台 `Failed to fetch` | `/models/` 权限或 MIME；`chown -R www-data`，确认 `application/octet-stream` |
| 页面白屏、JS 全 200 | 上传包里混进了旧 `.next` 缓存；重新 `npm run build:static`，只传 `out/` |
| 首屏特别慢（移动网络转不动） | 单模型 63 MB 是硬成本。后续可做：模型 LOD 分级、量化到 16 bit、按需加载——都要改 `gaussianSplat.js` |
| 流量费超预期 | 一页一次浏览 ≈ 63 MB；1000 次 ≈ 63 GB。按量计费（约 0.8 元/GB）≈ 50 元/千次，心里先有数 |
| 换了端口访问不了 | 除 80/443 外的端口要同时改 nginx `listen` + ufw + 云安全组 |

---

## 10. 日常更新

```powershell
cd D:\Flower-3DGS\explore
npm run build:static
rsync -avz --delete out/ root@SERVER_IP:/var/www/explore/    # 只传变化的 chunk
ssh root@SERVER_IP "chown -R www-data:www-data /var/www/explore && systemctl reload nginx"
```

（Windows 没有 rsync 时：`scp -r out/* root@SERVER_IP:/var/www/explore/`，模型文件会重复上传，慢但可行。）
