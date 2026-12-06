#!/usr/bin/env bash
# explore 静态站 · 腾讯云轻量（香港）一键部署
# 用法（在服务器上、root 执行）：
#   bash deploy-tencent-lighthouse.sh               # 只配 HTTP
#   bash deploy-tencent-lighthouse.sh <域名> <邮箱>  # 顺带签 HTTPS（域名可用 <IP>.sslip.io）
# 前置：explore-out.tar.gz 已上传到 /tmp/
set -euo pipefail

APP_DIR=/var/www/explore
TARBALL=${TARBALL:-/tmp/explore-out.tar.gz}
DOMAIN=${1:-}
EMAIL=${2:-}

[ "$(id -u)" = "0" ] || { echo "请用 root 执行"; exit 1; }
[ -f "$TARBALL" ] || { echo "找不到 $TARBALL，先把 explore-out.tar.gz 传上来"; exit 1; }

echo "== 1/6 安装 nginx / certbot =="
export DEBIAN_FRONTEND=noninteractive
apt-get update -y -qq
apt-get install -y -qq nginx certbot python3-certbot-nginx curl
systemctl enable --now nginx

echo "== 2/6 解包站点 =="
mkdir -p "$APP_DIR"
tar -xzf "$TARBALL" -C "$APP_DIR"
[ -f "$APP_DIR/index.html" ] || { echo "解包后没有 index.html，检查 tarball 结构"; exit 1; }
chown -R www-data:www-data "$APP_DIR"
find "$APP_DIR" -type d -exec chmod 755 {} +
find "$APP_DIR" -type f -exec chmod 644 {} +

echo "== 3/6 写 nginx 配置 =="
rm -f /etc/nginx/sites-enabled/default          # 它的 listen 80 default_server 会和下面冲突
# 注意：conf.d/*.conf 是被 nginx.conf 在 http{} 内部 include 的，
# 所以这里只能写 server 块，不能再套 http{}（会直接 nginx -t 失败）。
cat > /etc/nginx/conf.d/explore.conf <<'NGINX'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;

    root /var/www/explore;
    index index.html;

    access_log /var/log/nginx/explore.access.log;
    error_log  /var/log/nginx/explore.error.log warn;

    # 无扩展名 URL → x.html / x/index.html（静态导出产物就是这两种形态）
    location / {
        try_files $uri $uri.html $uri/index.html $uri/ =404;
    }

    # 尾斜杠形式
    location ~ ^/(.+)/$ {
        try_files /$1.html /$1/index.html =404;
    }

    # 63 MB 的 .ply：不压缩（二进制压缩比≈1，白烧 CPU）、断点续传、长缓存
    location ^~ /models/ {
        gzip off;
        types { }
        default_type application/octet-stream;
        add_header Cache-Control "public, max-age=2592000";
        add_header Accept-Ranges bytes;
    }

    # 构建产物带 hash，永久缓存
    location ^~ /_next/static/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    error_page 404 /404.html;
    location = /404.html { internal; }
}
NGINX

nginx -t
systemctl reload nginx
echo "   HTTP 已就绪"

echo "== 4/6 本机自检 =="
set +e
curl -fsS -o /dev/null -w "   /                    -> %{http_code}\n" http://127.0.0.1/
curl -fsS -o /dev/null -w "   /flower/sakura       -> %{http_code}\n" http://127.0.0.1/flower/sakura
curl -fsS -o /dev/null -w "   /read/ming           -> %{http_code}\n" http://127.0.0.1/read/ming
curl -sS -o /dev/null -w "   /models/sakura.ply   -> %{http_code} (前 1KB, %{size_download} B)\n" -r 0-1023 http://127.0.0.1/models/sakura.ply
set -e

if [ -n "$DOMAIN" ] && [ -n "$EMAIL" ]; then
  echo "== 5/6 签 HTTPS：$DOMAIN =="
  certbot --nginx -d "$DOMAIN" -m "$EMAIL" --agree-tos --non-interactive --redirect
  systemctl reload nginx
  echo "== 6/6 验收 =="
  curl -fsS -o /dev/null -w "   https://$DOMAIN/              -> %{http_code}\n" "https://$DOMAIN/"
  curl -fsS -o /dev/null -w "   https://$DOMAIN/flower/sakura -> %{http_code}\n" "https://$DOMAIN/flower/sakura"
  echo "   测速：curl -o /dev/null -w '%{speed_download} B/s\n' https://$DOMAIN/models/sakura.ply"
else
  echo "== 5/6 跳过 HTTPS（未给域名）=="
  echo "   稍后执行： certbot --nginx -d <你的IP>.sslip.io -m you@example.com --agree-tos --redirect"
  echo "== 6/6 完成（仅 HTTP）=="
fi

echo
echo "站点目录：$APP_DIR  ($(du -sh "$APP_DIR" | cut -f1))"
echo "下一步：浏览器打开 http://<公网IP>/ 验收；WebGPU 需要 HTTPS，务必补签证书。"
