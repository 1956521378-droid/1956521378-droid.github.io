# 静态镜像：一次构建出 80 端口的纯静态站点
#
#   docker build -t explore:latest .
#   docker run -d --name explore -p 80:80 --restart=always explore:latest
#
# 注意构建上下文包含 public/models（约 400 MB），docker build 会把它整包发给守护进程；
# 机器上没有现成大镜像时，直接用 tar + scp 上传 out/ 更省事。

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build:static

FROM nginx:1.27-alpine
COPY deploy/nginx-docker.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/out /usr/share/nginx/html
EXPOSE 80
