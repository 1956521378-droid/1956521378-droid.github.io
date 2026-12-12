/**
 * 静态导出构建
 *
 * 全站没有任何服务端能力（无 cookies / headers / fetch / 动态 API，
 * 动态路由都已用 generateStaticParams 枚举），所以可以直接 `output: 'export'`
 * 产出一份纯静态站点，交给 nginx / Caddy / 对象存储托管，服务器不需要 Node 常驻。
 *
 * 与 `npm run build` 的差别：
 *   - 走独立构建目录 `.next-export`，不会覆盖正在跑的 `next dev` / `next start` 用的 `.next`
 *   - 构建结束后把产物整体移到 `out/`（Next 在自定义 distDir 下会直接把站点吐进 distDir）
 *   - `out/` 就是可以整目录上传的东西
 *
 * 用法：npm run build:static
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const nextBin = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next');
const distDir = path.join(root, '.next-export');
const outDir = path.join(root, 'out');

const env = {
  ...process.env,
  NEXT_EXPORT: '1',
  NEXT_DIST_DIR: '.next-export',
  NODE_ENV: 'production',
};

function humanSize(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function walk(dir) {
  let files = 0;
  let bytes = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = walk(full);
      files += sub.files;
      bytes += sub.bytes;
    } else if (entry.isFile()) {
      files += 1;
      bytes += fs.statSync(full).size;
    }
  }
  return { files, bytes };
}

const child = spawn(process.execPath, [nextBin, 'build'], {
  cwd: root,
  stdio: 'inherit',
  env,
});

child.on('exit', (code, signal) => {
  if (signal || code !== 0) {
    console.error(`[build:static] 构建失败（code=${code} signal=${signal ?? '-'}）`);
    process.exit(1);
  }

  if (!fs.existsSync(distDir)) {
    console.error(`[build:static] 没有找到导出目录：${distDir}`);
    process.exit(1);
  }

  // 旧产物整目录替换，避免上一次的残留文件混进上传包
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.renameSync(distDir, outDir);

  // 只保留页面真正引用的模型：从 flowers.js 里解析 model 字段，
  // 未被引用的 .ply/.bin（量化源文件与 tulip 变体）一律剔除，避免 395 MB 混进上传包。
  const modelsDir = path.join(outDir, 'models');
  const flowersSrc = fs.readFileSync(path.join(root, 'src/data/flowers.js'), 'utf8');
  const referenced = new Set(
    [...flowersSrc.matchAll(/model:\s*'\/models\/([^']+)'/g)].map((m) => m[1]),
  );
  let removedModels = 0;
  if (fs.existsSync(modelsDir)) {
    for (const name of fs.readdirSync(modelsDir)) {
      if (referenced.has(name)) continue;
      if (!/\.(ply|bin)$/.test(name)) continue;
      fs.unlinkSync(path.join(modelsDir, name));
      removedModels += 1;
    }
  }

  // 尾斜杠兼容：Next 导出的是 `flower/sakura.html`，但 GitHub Pages / 多数对象存储
  // 只做 `x → x.html` 映射，不做 `x/ → x/index.html`。这里给每个路由再补一份
  // `flower/sakura/index.html`，让 `/flower/sakura` 与 `/flower/sakura/` 都能打开。
  let mirrored = 0;
  function mirrorRouteIndex(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === '_next') continue;
        mirrorRouteIndex(full);
        continue;
      }
      if (!entry.name.endsWith('.html')) continue;
      if (entry.name === 'index.html' || entry.name === '404.html') continue;
      const routeDir = path.join(dir, entry.name.slice(0, -'.html'.length));
      const target = path.join(routeDir, 'index.html');
      if (fs.existsSync(target)) continue;
      fs.mkdirSync(routeDir, { recursive: true });
      fs.copyFileSync(full, target);
      mirrored += 1;
    }
  }
  mirrorRouteIndex(outDir);

  // 模型内容的指纹写进 URL：`/models/x.bin?v=<hash8>`。
  // 浏览器对同名大文件会长期缓存（30 天），只改服务器头上的 no-cache 也救不回
  // 已经落盘的旧副本；把 hash 挂到查询串上等于换了一个 URL，旧副本自然失效。
  const hash = (file) => {
    const buf = fs.readFileSync(file);
    return crypto.createHash('md5').update(buf).digest('hex').slice(0, 8);
  };
  const modelVersions = new Map();
  if (fs.existsSync(modelsDir)) {
    for (const name of fs.readdirSync(modelsDir)) {
      if (!name.endsWith('.bin')) continue;
      modelVersions.set(name, hash(path.join(modelsDir, name)));
    }
  }
  let versioned = 0;
  function stampModels(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stampModels(full);
        continue;
      }
      if (!/\.(html|js|txt|json)$/.test(entry.name)) continue;
      if (fs.statSync(full).size > 8 * 1024 * 1024) continue;
      let text = fs.readFileSync(full, 'utf8');
      let touched = false;
      for (const [name, v] of modelVersions) {
        const from = `/models/${name}`;
        const to = `/models/${name}?v=${v}`;
        const next = text.split(from).join(to).split(`${to}?v=${v}`).join(to);
        if (next !== text) {
          text = next;
          touched = true;
        }
      }
      if (touched) {
        fs.writeFileSync(full, text);
        versioned += 1;
      }
    }
  }
  stampModels(outDir);

  const { files, bytes } = walk(outDir);
  console.log(`\n[build:static] 完成 → ${outDir}`);
  console.log(`[build:static] ${files} 个文件 / ${humanSize(bytes)}`);
  if (removedModels) {
    console.log(`[build:static] 已剔除 ${removedModels} 个 .ply 源模型（页面用 .bin）`);
  }
  if (versioned) {
    console.log(`[build:static] 已为模型 URL 打上内容指纹（` + versioned + ` 个文件）`);
  }
  if (mirrored) {
    console.log(`[build:static] 已生成 ${mirrored} 个 <route>/index.html（尾斜杠兼容）`);
  }
  console.log('[build:static] 上传：tar -czf explore-out.tar.gz -C out .  然后 scp 到服务器解包');
});
