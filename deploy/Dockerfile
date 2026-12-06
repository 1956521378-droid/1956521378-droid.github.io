# 静态镜像：一次构建出 80 端口的纯静态站点
#
#   docker build -t explore:latest .
#   docker run -d --name explore -p 80:80 --restart=always explore:latest
#
# 注意：仓库 .dockerignore 已排除源 .ply（63 MB×7）与 .git / out / .next，
# 否则构建上下文约 600 MB，整包发给守护进程会非常慢。站点实际加载的是 public/models/*.bin。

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
