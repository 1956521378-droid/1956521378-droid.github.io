/**
 * 3DGS 显示用几何工具（从已验证的樱花项目中移植，逻辑未改）
 *
 * 背景知识（踩过的坑，改动前请先读）：
 * 1) Apple SHARP 导出的 PLY 沿用「OpenCV 相机约定」：x 向右、y 向下、z 向前。
 *    three.js 用「OpenGL 约定」：x 向右、y 向上、z 向后（相机看向 -z）。
 *    两者之间是绕 x 轴 180° 的**旋转** diag(1, -1, -1)（det = +1）。
 *    ⚠ 不要用 `group.scale.y = -1`：那是镜像（det = -1），会让 GaussianSplat 的
 *    四边形绕序翻转、被背面剔除，结果就是「一片空白」。
 *
 * 2) SHARP 的高斯常常只有亚像素量级，three 的 GaussianSplat 用
 *    `alphaScale = sqrt(detBase / det)` 做能量守恒，亚像素高斯会把 α 压到接近 0，
 *    所以载入后要把协方差各向同性地放大到至少 minPx 像素。
 */

/** 屏幕上一个高斯至少要有这么大的 σ（像素）才稳定可见 */
export const DEFAULT_MIN_PX = 1.0;

/** 把 PLY 几何从 OpenCV 轴系旋转到 three 轴系（就地修改） */
export function convertOpenCVToThreeAxes(geometry) {
  const position = geometry.getAttribute('position');
  const covariance = geometry.getAttribute('covariance');
  if (!position || !covariance) return geometry;

  const pa = position.array;
  const ca = covariance.array;

  for (let i = 0, n = position.count; i < n; i += 1) {
    const p = 3 * i;
    pa[p + 1] = -pa[p + 1];
    pa[p + 2] = -pa[p + 2];

    // 协方差 6 分量 [c00, c01, c02, c11, c12, c22]
    // F·Σ·Fᵀ（F = diag(1,-1,-1)）⇒ c01、c02 变号，c12 与对角项不变
    const c = 6 * i;
    ca[c + 1] = -ca[c + 1];
    ca[c + 2] = -ca[c + 2];
  }

  position.needsUpdate = true;
  covariance.needsUpdate = true;
  return geometry;
}

/**
 * 按「最小屏幕尺寸」放大每个高斯的协方差。
 * σ_target = minPx * depth / focalPx；当前 σ 更小就把整个协方差乘 (σ_target/σ)²。
 */
export function applyMinimumScreenSize(geometry, { depth, focalPx, minPx = DEFAULT_MIN_PX }) {
  const position = geometry.getAttribute('position');
  const covariance = geometry.getAttribute('covariance');
  if (!position || !covariance || !(focalPx > 0) || !(depth > 0)) {
    return { changed: 0, meanK: 1, target: 0 };
  }

  const target = (minPx * depth) / focalPx;
  const ca = covariance.array;
  let changed = 0;
  let sumK = 0;

  for (let i = 0, n = position.count; i < n; i += 1) {
    const c = 6 * i;
    const c00 = ca[c];
    const c01 = ca[c + 1];
    const c02 = ca[c + 2];
    const c11 = ca[c + 3];
    const c12 = ca[c + 4];
    const c22 = ca[c + 5];

    // 3×3 对称阵最大特征值（闭式解），开方即最大 σ
    const p1 = c01 * c01 + c02 * c02 + c12 * c12;
    const q = (c00 + c11 + c22) / 3;
    const p2 = (c00 - q) ** 2 + (c11 - q) ** 2 + (c22 - q) ** 2 + 2 * p1;
    const p = Math.sqrt(p2 / 6);
    let maxEig;
    if (p < 1e-12) {
      maxEig = q;
    } else {
      const b00 = (c00 - q) / p;
      const b11 = (c11 - q) / p;
      const b22 = (c22 - q) / p;
      const b01 = c01 / p;
      const b02 = c02 / p;
      const b12 = c12 / p;
      const detB = b00 * (b11 * b22 - b12 * b12) - b01 * (b01 * b22 - b12 * b02) + b02 * (b01 * b12 - b11 * b02);
      const r = Math.max(-1, Math.min(1, detB / 2));
      const phi = Math.acos(r) / 3;
      maxEig = q + 2 * p * Math.cos(phi);
    }

    const sigma = Math.sqrt(Math.max(maxEig, 1e-20));
    if (sigma >= target) continue;

    const k = target / sigma;
    const k2 = k * k;
    for (let j = 0; j < 6; j += 1) ca[c + j] *= k2;
    changed += 1;
    sumK += k;
  }

  if (changed > 0) covariance.needsUpdate = true;
  return { changed, meanK: changed ? sumK / changed : 1, target };
}

/**
 * 估算「主体」的范围，用于自动取景。
 *
 * SHARP 的产物是 2.5D 壳：花在最近处，背景虚化斑块落在很后面（可能相差 5–10 倍深度），
 * 而且背景常常是**一整片**比花还大的幕布。直接对全部点求包围盒会被背景撑大，
 * 相机被推得很远、主体缩成一小团；用「最近 N% 的点」也会把大片背景一起捞进来。
 *
 * 这里改成三步：
 *   1. 以 α（sigmoid(opacity)）为权重做 z 直方图 —— 淡的、毛发状的散点权重低。
 *   2. 从近端往远端找**第一个显著峰**（这就是花的表面层），只在这一层取薄板。
 *   3. 薄板内用 α 加权均值 + 加权标准差定范围（±2.2σ ≈ 95% 覆盖），
 *      稀疏离群点不会再把包围盒撑大。
 *
 * @param {import('three/webgpu').BufferGeometry} geometry
 * @returns {{ center: {x:number,y:number,z:number}, radius: number,
 *             halfWidth: number, halfHeight: number, halfDepth: number, used: number }}
 */
export function measureSubject(geometry) {
  const position = geometry.getAttribute('position');
  const a = position.array;
  const n = position.count;
  const opacity = geometry.getAttribute('opacity');

  // α² 加权：花体（α 接近 1）权重远大于虚化背景（α 偏低），
  // 这样"主体重心"不会被大片背景拉走，画面中心才会落在花上。
  const alphaAt = opacity
    ? (i) => {
        const a = 1 / (1 + Math.exp(-opacity.getX(i)));
        return a * a;
      }
    : () => 1;

  let zmin = Infinity;
  let zmax = -Infinity;
  for (let i = 0; i < n; i += 1) {
    const z = a[3 * i + 2];
    if (z < zmin) zmin = z;
    if (z > zmax) zmax = z;
  }

  // three 轴系：相机在 +z，看向 -z ⇒ 主体是 z 最大的一段
  const BINS = 512;
  const span = Math.max(zmax - zmin, 1e-6);
  const binOf = (z) => {
    const b = Math.floor(((z - zmin) / span) * BINS);
    return b < 0 ? 0 : b >= BINS ? BINS - 1 : b;
  };

  const hist = new Float64Array(BINS);
  for (let i = 0; i < n; i += 1) hist[binOf(a[3 * i + 2])] += alphaAt(i);

  let peak = -1;
  let peakVal = 0;
  for (let b = BINS - 1; b >= 0; b -= 1) {
    if (hist[b] > peakVal) {
      peakVal = hist[b];
      peak = b;
    }
    // 已经找到"够显著"的峰就停（避免一路扫到背景大幕布）
    if (peak >= 0 && peakVal > 0 && hist[b] < peakVal * 0.35) break;
  }
  if (peak < 0) peak = BINS - 1;

  const peakZ = zmin + ((peak + 0.5) / BINS) * span;

  // 薄板厚度自适应：从 ±12% 起，若这一层只抓到一小撮高斯（花体被切成局部，
  // 相机就会被推得过近、整屏只剩花瓣），就一路加宽，直到这层里含有足够的 α 质量。
  // 上限定在总深度的 40%，避免把远处背景幕布也吞进来。
  let totalMass = 0;
  for (let b = 0; b < BINS; b += 1) totalMass += hist[b];
  const wantMass = totalMass * 0.12;
  const maxHalf = span * 0.1;

  let slabHalf = Math.max(Math.abs(peakZ) * 0.12, span * 0.02);
  const massInSlab = (half) => {
    const l = binOf(peakZ - half);
    const h = binOf(peakZ + half);
    let m = 0;
    for (let b = l; b <= h; b += 1) m += hist[b];
    return m;
  };
  while (slabHalf < maxHalf && massInSlab(slabHalf) < wantMass) {
    slabHalf = Math.min(slabHalf * 1.4, maxHalf);
  }

  const lo = peakZ - slabHalf;
  const hi = peakZ + slabHalf;

  let wsum = 0;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  let bx0 = Infinity;
  let bx1 = -Infinity;
  let by0 = Infinity;
  let by1 = -Infinity;
  let bz0 = Infinity;
  let bz1 = -Infinity;

  for (let i = 0; i < n; i += 1) {
    const z = a[3 * i + 2];
    if (z < lo || z > hi) continue;
    const w = alphaAt(i);
    const x = a[3 * i];
    const y = a[3 * i + 1];
    wsum += w;
    cx += x * w;
    cy += y * w;
    cz += z * w;
    if (x < bx0) bx0 = x;
    if (x > bx1) bx1 = x;
    if (y < by0) by0 = y;
    if (y > by1) by1 = y;
    if (z < bz0) bz0 = z;
    if (z > bz1) bz1 = z;
  }

  if (!(wsum > 0)) {
    return {
      center: { x: 0, y: 0, z: 0 },
      radius: 1,
      halfWidth: 0.5,
      halfHeight: 0.5,
      halfDepth: 0.5,
      used: 0,
    };
  }

  cx /= wsum;
  cy /= wsum;
  cz /= wsum;

  // 加权标准差（第二遍），再按 ±2.2σ 取范围，最后夹在实际包围盒内
  let vx = 0;
  let vy = 0;
  let vz = 0;
  for (let i = 0; i < n; i += 1) {
    const z = a[3 * i + 2];
    if (z < lo || z > hi) continue;
    const w = alphaAt(i);
    const dx = a[3 * i] - cx;
    const dy = a[3 * i + 1] - cy;
    const dz = z - cz;
    vx += dx * dx * w;
    vy += dy * dy * w;
    vz += dz * dz * w;
  }

  const sx = Math.sqrt(vx / wsum);
  const sy = Math.sqrt(vy / wsum);
  const sz = Math.sqrt(vz / wsum);

  const halfWidth = Math.min(Math.max(2.2 * sx, 1e-4), Math.max((bx1 - bx0) / 2, 1e-4));
  const halfHeight = Math.min(Math.max(2.2 * sy, 1e-4), Math.max((by1 - by0) / 2, 1e-4));
  const halfDepth = Math.min(Math.max(2.2 * sz, 1e-4), Math.max((bz1 - bz0) / 2, 1e-4));
  const radius = Math.max(halfWidth, halfHeight, halfDepth) * 1.1;

  return { center: { x: cx, y: cy, z: cz }, radius, halfWidth, halfHeight, halfDepth, used: Math.round(wsum) };
}

/** 由垂直视场角与渲染像素高度换算像素焦距 */
export function focalPxFromFov(fovDeg, pixelHeight) {
  if (!(fovDeg > 0) || !(pixelHeight > 0)) return 1;
  return pixelHeight / 2 / Math.tan((fovDeg * Math.PI) / 360);
}
