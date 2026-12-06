/**
 * GSAP 统一入口（为第二阶段的 3DGS 页动效预留）
 *
 * 第一阶段只搭框架、不跑任何 GSAP 动画，所以这里不 import gsap 本体：
 * 需要时再动态 import，避免首页/阅读页无谓地把 GSAP 打进首屏。
 *
 * 用法（第二阶段）：
 *   const { gsap } = await getGsap();
 *   const tl = gsap.timeline();
 *
 * 约定：
 * 1) 只在这里 registerPlugin，避免多处重复注册导致 ScrollTrigger 行为异常。
 * 2) 组件卸载时必须 tl.kill() / ScrollTrigger.kill()，并清掉 inline style。
 * 3) prefers-reduced-motion 命中时，调用方直接跳过动画，不要指望 GSAP 自己降级。
 */
let cache = null;

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export async function getGsap() {
  if (typeof window === 'undefined') return null;
  if (cache) return cache;

  const [{ gsap }, { ScrollTrigger }] = await Promise.all([import('gsap'), import('gsap/ScrollTrigger')]);
  gsap.registerPlugin(ScrollTrigger);
  cache = { gsap, ScrollTrigger };
  return cache;
}
