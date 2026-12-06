// serve-out.mjs — 用纯 node 把 explore/out 静态站跑起来（零依赖，跟生产 nginx 行为对齐）
// 用法： node scripts/serve-out.mjs [port]        默认 3125
// 规则： /x  → x → x.html → x/index.html；/x/ → x/index.html → x.html；找不到回 404.html

import { createServer } from 'node:http'
import { stat, readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../out/', import.meta.url))
const PORT = Number(process.argv[2] || process.env.PORT || 3125)

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.txt': 'text/plain; charset=utf-8',
  '.ply': 'application/octet-stream',
  '.wasm': 'application/wasm',
}

const CACHE = {
  '.html': 'no-cache',
  '.ply': 'public, max-age=2592000',
  '.woff2': 'public, max-age=31536000, immutable',
  '.png': 'public, max-age=604800',
  '.jpg': 'public, max-age=604800',
  '.webp': 'public, max-age=604800',
  '.mp4': 'public, max-age=604800',
}

function safePath (urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0].split('#')[0])
  const clean = normalize(decoded).replace(/^(\.\.[/\\])+/, '')
  if (clean.includes('\0')) return null
  const abs = join(ROOT, clean.replace(/^[/\\]+/, ''))
  if (!abs.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep) && abs !== ROOT) return null
  return abs
}

async function isFile (p) {
  try { return (await stat(p)).isFile() } catch { return false }
}

async function resolveFile (urlPath) {
  const abs = safePath(urlPath)
  if (!abs) return null
  const candidates = []
  if (urlPath.endsWith('/')) {
    candidates.push(join(abs, 'index.html'), abs.replace(/[/\\]$/, '') + '.html')
  } else {
    candidates.push(abs, abs + '.html', join(abs, 'index.html'))
  }
  for (const c of candidates) if (await isFile(c)) return c
  return null
}

const server = createServer(async (req, res) => {
  const url = req.url || '/'
  try {
    let file = await resolveFile(url)
    let status = 200
    if (!file) {
      status = 404
      file = await resolveFile('/404.html')
      if (!file) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('404') }
    }
    const body = await readFile(file)
    const ext = extname(file).toLowerCase()
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': body.length,
      'Cache-Control': CACHE[ext] || 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    }
    if (file.includes(`${sep}_next${sep}static${sep}`)) headers['Cache-Control'] = 'public, max-age=31536000, immutable'
    if (status === 404) headers['Cache-Control'] = 'no-cache'
    res.writeHead(status, headers)
    if (req.method === 'HEAD') return res.end()
    res.end(body)
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('500 ' + e.message)
  }
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[serve-out] root=${ROOT}`)
  console.log(`[serve-out] http://localhost:${PORT}/  (0.0.0.0:${PORT})`)
})
