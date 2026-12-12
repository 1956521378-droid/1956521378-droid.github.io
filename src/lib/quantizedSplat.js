/**
 * 量化高斯泼溅模型加载器（.bin，每点 17 字节）
 *
 * 为什么要有它：SHARP 导出的 .ply 每点 56 字节，单个花模型 63 MB，弱网要等 1 分钟以上。
 * 量化只降位宽、不改点的数量与分布，因此 measureSubject 量出的主体与机位完全不变
 * （减面方案会让 α² 直方图重心偏移、相机退远，构图会崩，已实测）。
 *
 * 格式（scripts/quantize-splat.mjs 生成）：
 *   magic 'GSQ1' | headerLen(uint32 LE) | header(JSON: {n, pos, f_dc, scale, opacity 的 min/max}) | body
 *   body 顺序：position uint16×3 | scale uint8×3 | f_dc uint8×3 | rot int8×4 | opacity uint8
 *
 * 反量化后的结果与 three 内置 GaussianSplatPLYLoader 的转换路径完全一致：
 * 都走 GaussianSplatUtils 的 writeCovariance / writeColorBytesFromSH0 / createGaussianSplatGeometry。
 */
import {
  createGaussianSplatGeometry,
  sigmoid,
  writeColorBytesFromSH0,
  writeCovariance,
} from 'three/addons/utils/GaussianSplatUtils.js';

const MAGIC = 'GSQ1';
const DEQ = (q, lo, hi, maxQ) => lo + (q / maxQ) * (hi - lo);

export function parseQuantizedSplat(buffer) {
  const view = new DataView(buffer);
  const magic = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  if (magic !== MAGIC) throw new Error(`不是量化模型文件（magic=${magic}）`);

  const headerLen = view.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, headerLen)));
  const { n, pos: posR, scale: sclR, f_dc: fdcR, opacity: opaR } = header;

  const base = 8 + headerLen;
  const posBytes = n * 3 * 2;
  const sclBytes = n * 3;
  const fdcBytes = n * 3;
  const rotBytes = n * 4;
  const bodyLen = posBytes + sclBytes + fdcBytes + rotBytes + n;

  // 头部长短不定，body 起点不保证对齐；复制成独立缓冲区后按类型视图读取
  const body = new Uint8Array(bodyLen);
  body.set(new Uint8Array(buffer, base, bodyLen));
  const bodyBuffer = body.buffer;

  const o = {
    pos: 0,
    scale: posBytes,
    fdc: posBytes + sclBytes,
    rot: posBytes + sclBytes + fdcBytes,
    opacity: posBytes + sclBytes + fdcBytes + rotBytes,
  };

  const pos = new Uint16Array(bodyBuffer, o.pos, n * 3);
  const scl = new Uint8Array(bodyBuffer, o.scale, n * 3);
  const fdc = new Uint8Array(bodyBuffer, o.fdc, n * 3);
  const rot = new Int8Array(bodyBuffer, o.rot, n * 4);
  const opa = new Uint8Array(bodyBuffer, o.opacity, n);

  const centers = new Float32Array(n * 3);
  const covariances = new Float32Array(n * 6);
  const colors = new Uint8ClampedArray(n * 4);

  const [px, py, pz] = posR.min;
  const [Px, Py, Pz] = posR.max;
  const [sx0, sy0, sz0] = sclR.min;
  const [Sx, Sy, Sz] = sclR.max;
  const [cx0, cy0, cz0] = fdcR.min;
  const [Cx, Cy, Cz] = fdcR.max;

  for (let i = 0; i < n; i++) {
    const i3 = i * 3;
    const i4 = i * 4;

    centers[i3] = DEQ(pos[i3], px, Px, 65535);
    centers[i3 + 1] = DEQ(pos[i3 + 1], py, Py, 65535);
    centers[i3 + 2] = DEQ(pos[i3 + 2], pz, Pz, 65535);

    const sx = Math.exp(DEQ(scl[i3], sx0, Sx, 255));
    const sy = Math.exp(DEQ(scl[i3 + 1], sy0, Sy, 255));
    const sz = Math.exp(DEQ(scl[i3 + 2], sz0, Sz, 255));

    // 四元数存储顺序与 PLY 一致：rot_0=w, rot_1=x, rot_2=y, rot_3=z
    const qw = rot[i4] / 127;
    const qx = rot[i4 + 1] / 127;
    const qy = rot[i4 + 2] / 127;
    const qz = rot[i4 + 3] / 127;

    writeCovariance(covariances, i * 6, sx, sy, sz, qx, qy, qz, qw);
    writeColorBytesFromSH0(
      colors,
      i4,
      DEQ(fdc[i3], cx0, Cx, 255),
      DEQ(fdc[i3 + 1], cy0, Cy, 255),
      DEQ(fdc[i3 + 2], cz0, Cz, 255),
      sigmoid(DEQ(opa[i], opaR.min, opaR.max, 255)),
    );
  }

  const geometry = createGaussianSplatGeometry(centers, covariances, colors, {});

  // 与 GaussianSplatPLYLoader 的 convertOpenCVToThreeAxes 保持一致：
  // PLY 走加载器时会就地翻转 y/z（位置取反、协方差对应分量取反），.bin 路径必须自己补上，
  // 否则模型会被从背面观察，取景与观感都会错。
  const posAttr = geometry.getAttribute('position');
  const covAttr = geometry.getAttribute('covariance');
  const pArr = posAttr.array;
  const cArr = covAttr.array;
  for (let i = 0, count = posAttr.count; i < count; i += 1) {
    const p = i * 3;
    pArr[p + 1] = -pArr[p + 1];
    pArr[p + 2] = -pArr[p + 2];
    const c = i * 6;
    cArr[c + 1] = -cArr[c + 1];
    cArr[c + 2] = -cArr[c + 2];
  }
  posAttr.needsUpdate = true;
  covAttr.needsUpdate = true;

  return geometry;
}

/** 带字节进度的下载 + 解析。onProgress(0..99 | null) */
export async function loadQuantizedSplat(url, onProgress) {
  const res = await fetch(url, { cache: 'force-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);

  // GitHub Pages(Fastly) 会对 .bin 启用 gzip：此时 content-length 是压缩后长度，
  // 而 reader 拿到的是解压后的字节，两者不能直接比较，进度也只能按"已收字节"显示。
  const encoding = (res.headers.get('content-encoding') || 'identity').toLowerCase();
  const compressed = encoding !== 'identity' && encoding !== '';
  const total = compressed ? 0 : Number(res.headers.get('content-length')) || 0;

  let buffer;
  if (res.body?.getReader) {
    const reader = res.body.getReader();
    const chunks = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      onProgress?.(total ? Math.min(99, Math.round((received / total) * 100)) : null);
    }
    const out = new Uint8Array(received);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    buffer = out.buffer;
  } else {
    buffer = await res.arrayBuffer();
    onProgress?.(null);
  }

  // 完整性校验：代理/弱网偶尔会给出截断的 200 响应，截断数据仍能解析，
  // 但只会剩下一小撮点，表现为「花很淡很小」——这里直接判错，由上层重试或提示。
  // 压缩传输时长度不可比（gzip 浏览器会自动解压，截断通常已由浏览器自身报错），
  // 退化为「点数太少即视为坏数据」的下限检查。
  if (total && buffer.byteLength !== total) {
    throw new Error(`模型下载不完整：${buffer.byteLength}/${total} 字节`);
  }
  // 正常模型都是 15 MB 以上；低于 1 MB 只可能是残缺数据（解析时若长度不足会自己抛错）
  if (buffer.byteLength < 1_000_000) {
    throw new Error(`模型数据过小：${buffer.byteLength} 字节`);
  }

  return parseQuantizedSplat(buffer);
}
