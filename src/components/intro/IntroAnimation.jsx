'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LETTERS, VIEWBOX } from './letterforms';
import { getGsap, prefersReducedMotion } from '@/lib/gsap';

/**
 * 开场动画 EXPIORE
 *
 * 结构：一层 fixed 全屏覆盖层，里面只有两样东西——首页同一张渐变底（.intro-sheet）
 * 与居中的字标（.intro-type）。首页本体仍然在下面正常渲染、提前加载图片，
 * 只是被 html.intro-pending 压成 opacity: 0，等到时间轴走到尾段再交叉淡入。
 *
 * 时间轴（总长约 7.1s，只播一次）：
 *   0.00 – 1.00  完整字体逐字升起
 *   1.10 – 3.00  字形解构：每个字母漂移、每段笔画分离错位
 *   2.60 – 4.00  线框化：实心收起、描边显形（按字母错开，形成一波由左至右的镂空）
 *   4.00 – 5.80  笔画回收、字母归位、描边重新填实
 *   5.80 – 6.08  完整字标短暂停稳
 *   6.08 – 7.10  开场层淡出，首页随后浮起（底色不变，只有字标消失）
 *
 * 只播一遍的保证：模块级 playedThisLoad 标记 + 组件卸载时回滚，
 * 这样 App Router 来回跳转重挂组件不会重播，而 StrictMode 的双挂载仍能正常播完。
 */

let playedThisLoad = false;

/**
 * 阅读页的「返回首页」会带 ?intro=1 回来，要求开场动画再放一遍。
 * 这个参数只当次有效：播起来后立刻从地址栏抹掉，刷新不会再重播。
 */
const REPLAY_KEY = 'intro-replay';

const wantsReplay = () => {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(REPLAY_KEY) === '1';
  } catch {
    return false;
  }
};

const clearReplay = () => {
  try {
    window.sessionStorage.removeItem(REPLAY_KEY);
  } catch {
    /* 隐私模式下 sessionStorage 不可写，忽略即可 */
  }
};

/**
 * 解构阶段各字母的漂移量（SVG 单位）。
 * 位移方向按「离心」排布：中间的字母往外散，最外侧两个 E 收着走，
 * 这样字标被拆开却不会顶出画框，I 也不会被 O 压住。
 */
const DRIFT_A = [
  { x: -6, y: -5, r: -1.8, s: 1.02 },
  { x: -10, y: 6, r: 2.4, s: 0.97 },
  { x: -8, y: 9, r: -1.5, s: 1.04 },
  { x: 3, y: -10, r: 3.4, s: 0.94 },
  { x: 11, y: 4, r: -2.4, s: 1.04 },
  { x: 9, y: -7, r: 2.0, s: 0.97 },
  { x: 6, y: 5, r: -1.6, s: 1.02 },
];

/** 线框阶段继续走的一小段形变，让「线框」不是一个静止画面 */
const DRIFT_B = [
  { x: -3, y: 4, r: 1.4, s: 1.0 },
  { x: 4, y: -3, r: -1.6, s: 1.02 },
  { x: -4, y: -2, r: 1.8, s: 0.99 },
  { x: 2, y: 5, r: -2.4, s: 1.03 },
  { x: -5, y: -4, r: 1.2, s: 0.98 },
  { x: 5, y: 3, r: -1.4, s: 1.01 },
  { x: -3, y: -5, r: 1.6, s: 1.0 },
];

/** 固定的伪随机：同一个笔画每次刷新都走同一条轨迹，方便调试与复现 */
const noise = (n) => {
  const v = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
};

const range = (n, spread) => (noise(n) * 2 - 1) * spread;

export default function IntroAnimation() {
  const rootRef = useRef(null);
  const scrimRef = useRef(null);
  const typeRef = useRef(null);

  const [active, setActive] = useState(() => !playedThisLoad || wantsReplay());

  // 首屏在 JS 起来之前就应该藏住首页：直接读 layout 里内联脚本打上的标记。
  // 若是客户端跳转回到首页（内联脚本不会重跑），这里补上，且发生在 paint 之前。
  useLayoutEffect(() => {
    const html = document.documentElement;
    if (!active) {
      html.classList.remove('intro-pending');
      return undefined;
    }
    html.classList.add('intro-pending');
    return undefined;
  }, [active]);

  const revealHome = useCallback(() => {
    const html = document.documentElement;
    html.classList.remove('intro-pending');
    html.classList.add('intro-settled');
  }, []);

  useEffect(() => {
    if (!active) {
      revealHome();
      return undefined;
    }

    let cancelled = false;
    let finished = false;
    let timeline = null;
    let gsapApi = null;
    let homeNode = null;

    playedThisLoad = true;

    // ?intro=1 只承担「这一次要播」的职责，播起来就从地址栏摘掉
    // 从阅读页带过来的「再播一次」标记：用掉就清掉，刷新不会再播
    if (wantsReplay()) {
      clearReplay();
    }

    (async () => {
      const mod = await getGsap();
      const root = rootRef.current;
      const type = typeRef.current;

      // GSAP 没能加载（极少数网络/打包异常）：别把首页按住不放，直接交出去
      if (!mod || !root || !type) {
        playedThisLoad = false;
        revealHome();
        setActive(false);
        return;
      }
      if (cancelled) return;

      const { gsap } = mod;
      gsapApi = gsap;
      homeNode = document.querySelector('.home');

      const letters = gsap.utils.toArray(root.querySelectorAll('.intro-letter'));
      const parts = gsap.utils.toArray(root.querySelectorAll('.intro-part'));

      // 窄屏收窄运动幅度：手机上字小，同样的位移会显得散架
      const w = window.innerWidth;
      const motion = w < 640 ? 0.55 : w < 1024 ? 0.78 : 1;
      const reduced = prefersReducedMotion();

      gsap.set(type, { transformOrigin: '50% 50%' });
      gsap.set(letters, { transformOrigin: '50% 50%' });
      gsap.set(parts, { transformOrigin: '50% 50%' });

      if (reduced) {
        // 减少动态：不拆不散，完整字标停一下就把首页交出来
        gsap.set(letters, { opacity: 1, y: 0, x: 0, rotate: 0, scale: 1 });
        gsap.set(scrimRef.current, { opacity: 1 });
        const calm = gsap.timeline({
          onComplete: () => {
            finished = true;
            revealHome();
            setActive(false);
          },
        });
        calm.call(revealHome, null, 0.55);
        calm.to(root, { opacity: 0, duration: 0.45, ease: 'power1.inOut' }, 0.55);
        calm.to(type, { scale: 1.015, duration: 1, ease: 'power1.inOut' }, 0.3);
        if (homeNode) {
          calm.fromTo(homeNode, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power1.inOut' }, 0.55);
        }
        timeline = calm;
        return;
      }

      // 起始态：字母整体压低、透明；字标略小一点，升起时有个"落定"的感觉
      gsap.set(letters, { opacity: 0, y: 30 });
      gsap.set(scrimRef.current, { opacity: 0 });

      const tl = gsap.timeline({
        defaults: { ease: 'power3.out' },
        onComplete: () => {
          finished = true;
          revealHome();
          setActive(false);
        },
      });
      timeline = tl;

      // ---------- 阶段 1：完整呈现（0 → 1.0s） ----------
      tl.to(letters, { opacity: 1, y: 0, duration: 0.7, stagger: 0.045 }, 0.05);
      tl.to(type, { scale: 1, duration: 1.1, ease: 'power2.out' }, 0);
      tl.to(scrimRef.current, { opacity: 1, duration: 0.9, ease: 'sine.out' }, 0.1);

      // ---------- 阶段 2：字形解构（1.1 → 3.0s） ----------
      letters.forEach((letter, i) => {
        const d = DRIFT_A[i % DRIFT_A.length];
        tl.to(
          letter,
          {
            x: d.x * motion,
            y: d.y * motion,
            rotate: d.r * motion,
            scale: d.s,
            duration: 1.5,
            ease: 'power2.inOut',
          },
          1.08 + i * 0.05,
        );
      });

      // 每段笔画单独分离：同一字母里的横竖不会一起走，字形才会"散开"而不是"平移"
      parts.forEach((part, i) => {
        tl.to(
          part,
          {
            x: range(i + 1.7, 7) * motion,
            y: range(i + 4.3, 6.5) * motion,
            rotate: range(i + 8.1, 5.5) * motion,
            scale: 1 + range(i + 2.9, 0.05),
            duration: 1.15,
            ease: 'power2.inOut',
          },
          1.16 + (i % 7) * 0.035,
        );
      });

      // ---------- 阶段 3：线框变化（2.6 → 4.0s） ----------
      letters.forEach((letter, i) => {
        const glyphParts = letter.querySelectorAll('.intro-part');
        const b = DRIFT_B[i % DRIFT_B.length];
        tl.to(glyphParts, { fillOpacity: 0, duration: 0.62, ease: 'sine.inOut' }, 2.62 + i * 0.075);
        tl.to(
          glyphParts,
          { strokeOpacity: 0.95, strokeWidth: 1.7, duration: 0.5, ease: 'sine.inOut' },
          2.74 + i * 0.075,
        );
        // 线框状态下继续缓慢变形：越靠后的字母走得越多
        tl.to(
          letter,
          {
            x: `+=${b.x * motion}`,
            y: `+=${b.y * motion}`,
            rotate: `+=${b.r * motion}`,
            duration: 1,
            ease: 'sine.inOut',
          },
          3.0 + i * 0.035,
        );
      });

      // ---------- 阶段 4：重新组合（4.0 → 6.0s） ----------
      tl.to(
        parts,
        { x: 0, y: 0, rotate: 0, scale: 1, duration: 1.35, stagger: 0.02, ease: 'power3.inOut' },
        4.02,
      );
      tl.to(
        letters,
        { x: 0, y: 0, rotate: 0, scale: 1, duration: 1.4, stagger: 0.045, ease: 'power3.inOut' },
        4.12,
      );
      tl.to(parts, { fillOpacity: 1, duration: 0.8, ease: 'sine.inOut' }, 4.86);
      tl.to(parts, { strokeOpacity: 0, strokeWidth: 0, duration: 0.7, ease: 'sine.inOut' }, 5.06);

      // ---------- 阶段 5：进入首页（6.08 → 7.1s） ----------
      // 首页在开场期间就已在下面渲染好（图片、字体、渐变全部就位），这里只做交叉淡入：
      // 先让字标退到后面去（≈0.2s 后首页才开始浮上来），底色自始至终没有变化。
      tl.call(revealHome, null, 6.28);
      if (homeNode) {
        tl.fromTo(
          homeNode,
          { opacity: 0, y: 26 },
          { opacity: 1, y: 0, duration: 0.82, ease: 'power2.out' },
          6.28,
        );
      }
      tl.to(root, { opacity: 0, duration: 0.62, ease: 'power2.inOut' }, 6.08);
      tl.to(type, { scale: 1.03, duration: 0.7, ease: 'power2.in' }, 6.08);

      // 整条时间轴压进 5 秒预算：内部所有相对时间、回调都会等比缩放
      const BUDGET = 5;
      const full = tl.duration();
      if (full > BUDGET) tl.timeScale(full / BUDGET);

      // 调试用：?introAt=3.2 把时间轴停在某一秒（只影响本地手动检查）
      const seek = new URLSearchParams(window.location.search).get('introAt');
      if (seek !== null && Number.isFinite(Number(seek))) {
        const at = Number(seek);
        tl.pause(at);
        if (at >= 6.28) revealHome();
      }
    })();

    return () => {
      cancelled = true;
      timeline?.kill();
      if (!finished) {
        // 中途卸载（StrictMode 双挂载 / 路由切走）：允许下次重新播，别留半个状态
        playedThisLoad = false;
        document.documentElement.classList.remove('intro-pending');
      }
      if (gsapApi && homeNode) gsapApi.set(homeNode, { clearProps: 'opacity,y' });
    };
  }, [active, revealHome]);

  if (!active) return null;

  return (
    <div className="intro" ref={rootRef} aria-hidden="true">
      <div className="intro-sheet" />
      <div className="intro-scrim" ref={scrimRef} />

      <svg
        ref={typeRef}
        className="intro-type"
        viewBox={`0 0 ${VIEWBOX.width} ${VIEWBOX.height}`}
        role="presentation"
        focusable="false"
      >
        {LETTERS.map((letter) => (
          <g key={`${letter.char}-${letter.x}`} transform={`translate(${letter.x} 0)`}>
            <g className="intro-letter">
              {letter.parts.map((part) => (
                <path
                  key={part.key}
                  className="intro-part"
                  d={part.d}
                  fillRule={part.evenOdd ? 'evenodd' : 'nonzero'}
                />
              ))}
            </g>
          </g>
        ))}
      </svg>
    </div>
  );
}
