'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three/webgpu';
import { WebGPURenderer } from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GaussianSplat } from 'three/addons/objects/GaussianSplat.js';
import { GaussianSplatPLYLoader } from 'three/addons/loaders/GaussianSplatPLYLoader.js';
import { loadQuantizedSplat } from '@/lib/quantizedSplat';
import {
  applyMinimumScreenSize,
  convertOpenCVToThreeAxes,
  focalPxFromFov,
  measureSubject,
} from '@/lib/gaussianSplat';

/**
 * 花卉 3DGS 展示台
 *
 * 渲染链路：SHARP 导出的 Gaussian PLY
 *   → GaussianSplatPLYLoader（普通 PLYLoader 读不了高斯属性）
 *   → convertOpenCVToThreeAxes（OpenCV 轴系 → three 轴系）
 *   → applyMinimumScreenSize（亚像素高斯放大到 ≥1px，否则整片看不见）
 *   → GaussianSplat（three 的高斯泼溅对象，autoSort 保证遮挡正确）
 *   → WebGPURenderer（无 WebGPU 时 three 自动回退 WebGL2）
 *
 * 取景：不写死机位。从几何本身量出「最近一层」的包围盒（measureSubject），
 * 再按视口比例反算相机距离，主体稳定占满约七成画面高度、三分之四视角略偏一侧。
 *
 * 生命周期（踩过的坑）：
 * - 每个实例只建一个 renderer；React StrictMode 的「挂载→卸载→再挂载」会在
 *   await 之间触发卸载，所以每个 await 之后都要检查 disposed 并清理 canvas。
 * - 卸载时：停 rAF → 摘监听 → controls.dispose() → 几何/材质/renderer 释放 → 移除 canvas。
 */
const FOV = 42; // 度，植物特写偏自然的垂直视场

/**
 * 版面：模型铺满整屏，左侧一条竖栏留给中文名 / 英文副标题 / 引言。
 * 这里不让文字压在花朵上，而是用相机的 view offset 把主体整体推到竖栏右侧那片空场里，
 * 再按那片空场的尺寸反算取景比例——文字与模型各占一边，互不遮挡。
 */
const COPY_WIDE = 900; // 与 globals.css 的 @media (max-width: 900px) 对齐
const COPY_MAX = 520; // 与 .flower-copy 的 min(34vw, 520px) 对齐
const COPY_RATIO = 0.34;

const copyWidthFor = (w) => (w >= COPY_WIDE ? Math.min(w * COPY_RATIO, COPY_MAX) : 0);

/**
 * 带字节进度的模型下载。
 * 模型单文件 60 MB 级，弱网要几十秒；没有进度反馈时用户会以为「加载不出来」。
 * 返回 ArrayBuffer，交给 loader.parse() 解析（与 loadAsync 等价）。
 */
async function fetchWithProgress(url, onProgress) {
  const res = await fetch(url, { cache: 'force-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
  const total = Number(res.headers.get('content-length')) || 0;

  if (!res.body?.getReader) {
    const buf = await res.arrayBuffer();
    onProgress(null);
    return buf;
  }

  const reader = res.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    onProgress(total ? Math.min(99, Math.round((received / total) * 100)) : null);
  }

  const out = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out.buffer;
}

export default function GaussianSplatStage({ flower }) {
  const mountRef = useRef(null);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [message, setMessage] = useState('');
  const [progress, setProgress] = useState(null); // 0-99 下载百分比，null=未知

  useEffect(() => {
    let disposed = false;
    let cleanup = null;

    async function boot() {
      const mount = mountRef.current;
      if (!mount) return;

      mount.replaceChildren();
      setStatus('loading');
      setMessage('');
      setProgress(null);

      const width = mount.clientWidth;
      const height = mount.clientHeight;
      if (!width || !height) {
        setStatus('error');
        setMessage('展示区尺寸为 0，无法初始化渲染器。');
        return;
      }

      // 兼容性检查：GaussianSplat 需要 WebGPU；没有 WebGPU 时 three 会回退 WebGL2，
      // 实测（three 0.187 + SwiftShader）能正常出图，但仍是降级路径，
      // 所以在 DOM 上标出真实后端，并在控制台留痕，避免「以为走的是 WebGPU」。
      const hasWebGPU = typeof navigator !== 'undefined' && !!navigator.gpu;
      const hasWebGL2 = (() => {
        try {
          return !!document.createElement('canvas').getContext('webgl2');
        } catch {
          return false;
        }
      })();

      if (!hasWebGPU && !hasWebGL2) {
        setStatus('error');
        setMessage('当前浏览器不支持 WebGPU，也不支持 WebGL2，无法渲染高斯泼溅模型。');
        return;
      }

      const renderer = new WebGPURenderer({ antialias: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(width, height, false);
      renderer.setClearColor(0xffffff, 0); // 透明，交给版面色
      mount.appendChild(renderer.domElement);

      await renderer.init();
      if (disposed) {
        renderer.domElement.remove();
        renderer.dispose();
        return;
      }

      const isWebGPU = renderer.backend?.isWebGPUBackend !== false;
      mount.dataset.backend = isWebGPU ? 'webgpu' : 'webgl2';
      if (!isWebGPU) {
        console.warn('[3DGS] 未检测到可用 WebGPU，已回退 WebGL2 渲染。画面可能缺少部分高斯排序细节。');
      }

      const scene = new THREE.Scene();
      scene.background = null;

      const camera = new THREE.PerspectiveCamera(FOV, width / height, 0.005, 200);
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enablePan = false;
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.rotateSpeed = 0.42;
      controls.zoomSpeed = 0.5;
      controls.autoRotate = false; // 设计规范：不自动旋转
      controls.minPolarAngle = Math.PI * 0.18;
      controls.maxPolarAngle = Math.PI * 0.82;

      let geometry = null;
      let splat = null;

      try {
        const report = (pct) => {
          if (!disposed) setProgress(pct);
        };
        // 模型 URL 现在带内容指纹（…bin?v=xxxx），判断后缀前先剥掉查询串
        if (flower.model.split('?')[0].endsWith('.bin')) {
          // 量化格式：19 MB 级，点的数量与分布不变
          geometry = await loadQuantizedSplat(flower.model, report);
        } else {
          const loader = new GaussianSplatPLYLoader();
          const buffer = await fetchWithProgress(flower.model, report);
          if (disposed) return;
          geometry = loader.parse(buffer);
        }
        if (disposed) return;
      } catch (err) {
        if (disposed) {
          renderer.domElement.remove();
          renderer.dispose();
          return;
        }
        setStatus('error');
        setMessage(`模型加载失败：${flower.model}（${err?.message || '未知错误'}）`);
        renderer.domElement.remove();
        renderer.dispose();
        return;
      }

      if (disposed) {
        geometry.dispose();
        renderer.domElement.remove();
        renderer.dispose();
        return;
      }

      const subject = measureSubject(geometry);
      // 排序依赖整体包围盒（GaussianSplat 用它算深度分箱），必须显式计算
      geometry.computeBoundingBox();
      const center = new THREE.Vector3(subject.center.x, subject.center.y, subject.center.z);

      // 取景：主体要容纳的区域是「文字竖栏右边那一片」，不是整屏
      const copyW = copyWidthFor(width);
      const stageW = width - copyW;
      const fillW = (stageW / width) * 0.9; // 横向只占那片空场的九成，左右各留一点呼吸
      const fillH = copyW > 0 ? 0.92 : 0.64; // 竖屏时给底部文字留出空间，主体收到上半屏

      // 按视口宽高比反算距离：宽、高、进深三个方向都要容纳主体
      const tanV = Math.tan((FOV * Math.PI) / 360);
      const tanH = tanV * (width / height);
      const depthPad = subject.halfDepth ?? 0;
      const distV = (subject.halfHeight + depthPad) / (fillH * tanV);
      const distW = (subject.halfWidth + depthPad) / (fillW * tanH);
      const baseDistance = Math.max(distV, distW, subject.radius * 1.8);
      // 允许按花微调（个别高调白底原片需要更近的机位），默认不缩放
      // 默认把主体再推近一点（0.84），让花卉占得更满、背景板的接缝被推出画面；
      // 个别图（高调白底、主体偏小）在数据里用 framing.scale 单独覆盖。
      // ?d=0.24 / ?y=0.12 可在地址栏临时覆盖取景，用来快速挑构图（不影响源码默认值）
      const tuning = new URLSearchParams(window.location.search);
      const tunedD = Number(tuning.get('d'));
      const tunedY = Number(tuning.get('y'));
      const tunedX = Number(tuning.get('x'));
      const distance = Number.isFinite(tunedD) && tunedD > 0
        ? tunedD
        : (flower.framing?.distance ?? baseDistance * (flower.framing?.scale ?? 0.84));

    // 允许把取景中心在模型空间里平移（单位与模型一致），用于「只拍某一段」的构图，
    // 例如铃兰只拍上方垂铃，就让相机看向花球那一带。
    if (flower.framing?.offset) {
      center.x += flower.framing.offset.x ?? 0;
      center.y += flower.framing.offset.y ?? 0;
      center.z += flower.framing.offset.z ?? 0;
    }
    if (Number.isFinite(tunedY)) center.y += tunedY;
    if (Number.isFinite(tunedX)) center.x += tunedX;

    // ?debug=1 时在左下角输出取景与渲染环境的实测值，便于按设备排查构图差异
    if (new URLSearchParams(window.location.search).get('debug') === '1') {
      const box = document.createElement('pre');
      box.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:9999;margin:0;padding:8px 10px;'
        + 'border-radius:8px;background:rgba(0,0,0,.72);color:#fff;'
        + 'font:12px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre;pointer-events:none';
      box.textContent = [
        `backend   ${mount.dataset.backend ?? '?'}`,
        `viewport  ${window.innerWidth}x${window.innerHeight}  dpr=${window.devicePixelRatio}`,
        `stage     ${width}x${height}  canvas=${renderer.domElement.width}x${renderer.domElement.height}`,
        `radius    ${subject.radius.toFixed(4)}  halfW=${subject.halfWidth.toFixed(4)} `
          + `halfH=${subject.halfHeight.toFixed(4)} halfD=${(subject.halfDepth ?? 0).toFixed(4)}`,
        `splats    ${geometry.getAttribute('position').count}`,
        `distance  ${distance.toFixed(4)}  base=${baseDistance.toFixed(4)}`,
        `framing   ${JSON.stringify(flower.framing ?? null)}`,
      ].join('\n');
      document.body.appendChild(box);
      setTimeout(() => box.remove(), 30000);
    }

            // 三分之四视角：相机略偏到主体左前方，避免正对
      camera.position.set(center.x + distance * 0.16, center.y + distance * 0.06, center.z + distance);
      camera.lookAt(center);

      // 视图偏移：把主体挪到竖栏右侧空场的正中（宽屏）或上半屏（竖屏）。
      // three 的 view offset 是"从更大的画面里取一块"，正向偏移会把内容推向左/上，故取负。
      const applyView = (w, h) => {
        const cw = copyWidthFor(w);
        const shiftX = cw > 0 ? cw + (w - cw) / 2 - w / 2 : 0;
        const shiftY = cw > 0 ? 0 : h * 0.1;
        camera.setViewOffset(w, h, -shiftX, shiftY, w, h);
      };
      applyView(width, height);

      controls.target.copy(center);
      // 个别花是单张照片烘出的薄片模型，转到侧面会露出画幅边缘；
      // 数据里用 orbit 收窄可视角（弧度），默认不限制。
      if (flower.orbit) {
        const az = flower.orbit.azimuth ?? Math.PI;
        const po = flower.orbit.polar ?? Math.PI / 2;
        controls.minAzimuthAngle = -az;
        controls.maxAzimuthAngle = az;
        controls.minPolarAngle = Math.PI / 2 - po;
        controls.maxPolarAngle = Math.PI / 2 + po;
      }
      controls.minDistance = distance * 0.42;
      controls.maxDistance = distance * 2.1;
      controls.update();
      camera.updateMatrixWorld(true);


      const focalPx = focalPxFromFov(FOV, height * renderer.getPixelRatio());
      applyMinimumScreenSize(geometry, { depth: distance, focalPx, minPx: 1.0 });

      splat = new GaussianSplat(geometry, { autoSort: true });
      splat.renderOrder = 1;
      scene.add(splat);

      let raf = 0;
      const animate = () => {
        raf = requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
      };
      animate();
      setStatus('ready');

      const onResize = () => {
        const w = mount.clientWidth;
        const h = mount.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        // 只重算投影（含视图偏移），不改机位距离——避免用户刚转到的角度被 resize 拽回去
        applyView(w, h);
      };
      window.addEventListener('resize', onResize);

      cleanup = () => {
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', onResize);
        controls.dispose();
        scene.remove(splat);
        splat.material?.dispose?.();
        geometry.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    }

    boot().catch((err) => {
      if (disposed) return;
      setStatus('error');
      setMessage(err?.message || String(err));
    });

    return () => {
      disposed = true;
      cleanup?.();
      cleanup = null;
    };
  }, [flower]);

  return (
    <div className="splat-stage">
      <div ref={mountRef} className={`splat-canvas ${status === 'ready' ? 'is-ready' : ''}`} />

      {status === 'loading' && (
        <div className="splat-state">
          <span className="splat-spinner" aria-hidden="true" />
          正在展开…{progress ? ` ${progress}%` : ''}
        </div>
      )}

      {status === 'error' && <div className="splat-state splat-state-error">{message}</div>}

    </div>
  );
}


