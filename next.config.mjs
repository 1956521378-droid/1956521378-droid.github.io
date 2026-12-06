/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // ── 静态导出（可选） ───────────────────────────────────────────────
  // 默认不导出：`next dev` / `next build` + `next start` 行为完全不变。
  // 只有 `npm run build:static`（scripts/build-static.mjs）会置 NEXT_EXPORT=1，
  // 此时产物是纯静态的 out/，可以直接丢给 nginx / Caddy / 对象存储，
  // 服务器上不需要 Node 常驻。
  output: process.env.NEXT_EXPORT === '1' ? 'export' : undefined,
  distDir: process.env.NEXT_DIST_DIR || '.next',

  // 全站都用原生 <img>，不经过 next/image 的优化服务（导出后没有 Node 也就没有优化器）
  images: { unoptimized: true },

  // ── 子路径部署（GitHub Pages 项目页 / 任意 /xxx/ 子目录） ───────────
  // 空值 = 部署在域名根目录（本地、nginx、user.github.io 行为不变）。
  // 项目页 https://<user>.github.io/<repo>/ 需要 NEXT_BASE_PATH=/<repo>，
  // 否则页面里所有 /_next/、/models/、/images/ 绝对路径都会 404。
  basePath: process.env.NEXT_BASE_PATH || undefined,
};

export default nextConfig;
