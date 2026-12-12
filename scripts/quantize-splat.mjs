// 高斯泼溅 PLY → 量化 .bin（每点 17 字节）
//
// 目的：把 63 MB 级模型压到 19 MB 级，点的数量与分布完全不变，只降每通道位宽。
//   position  uint16 ×3   6 B（按每轴低/高分位线性映射）
//   scale     uint8  ×3   3 B（log 尺度，按每轴分位）
//   f_dc      uint8  ×3   3 B（按每通道分位）
//   rot       int8   ×4   4 B（四元数 w,x,y,z，归一化后 /127）
//   opacity   uint8  ×1   1 B（logit，按分位）
//
// 文件结构：magic 'GSQ1' | headerLen(uint32 LE) | header(JSON) | body
// 用法：node scripts/quantize-splat.mjs [输入目录] [输出目录]
import { readFile, writeFile, readdir, stat } from 'node:fs/promises';
import { join, basename, extname } from 'node:path';

const IN = process.argv[2] || 'public/models';
const OUT = process.argv[3] || 'public/models';
// 预留：区间若改成「中位数 ± SIGMA_K·σ（σ = 1.4826·MAD）」可抗离群点簇。
// 当前 rangeOf() 用的是全量 min/max，此常量尚未生效——坏点簇大的模型需要先改 rangeOf()。
const SIGMA_K = 12;

const u16 = (arr) => {
  const buf = Buffer.alloc(arr.length * 2);
  for (let i = 0; i < arr.length; i++) buf.writeUInt16LE(arr[i], i * 2);
  return buf;
};
const i8 = (arr) => Buffer.from(arr.map((v) => (Math.max(-127, Math.min(127, v)) + 256) % 256));

async function parsePly(file) {
  const raw = await readFile(file);
  const marker = Buffer.from('end_header');
  let end = raw.indexOf(marker) + marker.length;
  // 只跳过一个行尾（\r\n 或 \n）：二进制数据首字节可能是 0x0a，
  // 多跳会整体错位一个字节（camellia 就是这么被读坏的）。
  if (raw[end] === 0x0d && raw[end + 1] === 0x0a) end += 2;
  else if (raw[end] === 0x0a) end += 1;
  const header = raw.subarray(0, end).toString('ascii');
  const lines = header.split(/\r?\n/);
  const n = Number(lines.find((l) => l.startsWith('element vertex')).split(/\s+/)[2]);
  const props = lines.filter((l) => l.startsWith('property float')).map((l) => l.split(/\s+/).pop()).slice(0, 14);
  if (props.length !== 14) throw new Error(`${file}: 期望 14 个 float 属性，实际 ${props.length}`);
  const body = raw.subarray(end);
  if (body.byteLength < n * 14 * 4) throw new Error(`${file}: 顶点数据长度不足`);
  // PLY 数据不保证 4 字节对齐，复制一份再按 float32 视图读取
  const aligned = new Uint8Array(n * 14 * 4);
  aligned.set(body.subarray(0, aligned.length));
  return { n, floats: new Float32Array(aligned.buffer) };
}

// NaN / Inf 点直接剔除（不再补零）。
// 补零会在原点堆出一批退化高斯，把 measureSubject 的 α²-z 直方图拉偏，
// 取景半径塌陷后相机直接钻进模型内部（表现为"一块糊面板"）。
function sanitizeNonFinite(floats, n) {
  const keep = new Float32Array(n * 14);
  let m = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 14;
    let bad = false;
    for (let c = 0; c < 14; c++) {
      if (!Number.isFinite(floats[o + c])) {
        bad = true;
        break;
      }
    }
    if (bad) continue;
    keep.set(floats.subarray(o, o + 14), m * 14);
    m++;
  }
  return { floats: keep.subarray(0, m * 14), n: m, dropped: n - m };
}

function rangeOf(floats, n, base, count) {
  return Array.from({ length: count }, (_, c) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < n; i++) {
      const v = floats[i * 14 + base + c];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    if (!(hi > lo)) return [lo, lo + 1e-3];
    return [lo, hi];
  });
}

function quantize(floatsIn, nIn) {
  const { floats, n, dropped } = sanitizeNonFinite(floatsIn, nIn);
  if (dropped) console.log(`  修补 NaN/Inf 点 ${dropped} / ${nIn}`);
  if (!n) throw new Error('全部点都不可用');

  const ranges = {
    pos: rangeOf(floats, n, 0, 3),
    f_dc: rangeOf(floats, n, 3, 3),
    scale: rangeOf(floats, n, 7, 3),
    opacity: rangeOf(floats, n, 6, 1),
  };

  const q = (v, r, max) => {
    const t = (v - r[0]) / (r[1] - r[0]);
    return Math.max(0, Math.min(max, Math.round(t * max)));
  };

  const src = floats;
  const used = n;
  const P = new Uint16Array(used * 3);
  const S = new Uint8Array(used * 3);
  const C = new Uint8Array(used * 3);
  const R = new Int8Array(used * 4);
  const O = new Uint8Array(used);

  for (let i = 0; i < used; i++) {
    const o = i * 14;
    for (let c = 0; c < 3; c++) {
      P[i * 3 + c] = q(src[o + c], ranges.pos[c], 65535);
      C[i * 3 + c] = q(src[o + 3 + c], ranges.f_dc[c], 255);
      S[i * 3 + c] = q(src[o + 7 + c], ranges.scale[c], 255);
    }
    let len = 0;
    for (let c = 0; c < 4; c++) len += src[o + 10 + c] ** 2;
    len = Math.sqrt(len) || 1;
    for (let c = 0; c < 4; c++) R[i * 4 + c] = Math.round((src[o + 10 + c] / len) * 127);
    O[i] = q(src[o + 6], ranges.opacity[0], 255);
  }

  const meta = {
    n: used,
    pos: { min: ranges.pos.map((r) => r[0]), max: ranges.pos.map((r) => r[1]) },
    f_dc: { min: ranges.f_dc.map((r) => r[0]), max: ranges.f_dc.map((r) => r[1]) },
    scale: { min: ranges.scale.map((r) => r[0]), max: ranges.scale.map((r) => r[1]) },
    opacity: { min: ranges.opacity[0][0], max: ranges.opacity[0][1] },
  };

  return { n: used, meta, P, S, C, R, O };
}

const files = (await readdir(IN)).filter((f) => extname(f) === '.ply').sort();
if (!files.length) throw new Error(`${IN} 下没有 .ply`);

for (const f of files) {
  const src = join(IN, f);
  const st = await stat(src);
  if (st.size < 1 << 20) continue;

  const { n, floats } = await parsePly(src);
  const { meta, P, S, C, R, O } = quantize(floats, n);

  const header = Buffer.from(JSON.stringify(meta), 'utf8');
  const head = Buffer.alloc(8);
  head.write('GSQ1', 0, 'ascii');
  head.writeUInt32LE(header.length, 4);

  const outFile = join(OUT, basename(f, '.ply') + '.bin');
  await writeFile(outFile, Buffer.concat([head, header, u16(P), Buffer.from(S), Buffer.from(C), i8(R), Buffer.from(O)]));
  const outSize = (await stat(outFile)).size;
  console.log(`${f}: ${meta.n} 点  ${(st.size / 1048576).toFixed(1)} MB → ${(outSize / 1048576).toFixed(2)} MB (${(st.size / outSize).toFixed(1)}×)`);
}
