'use client';

import { useEffect, useState } from 'react';

/**
 * 订阅 prefers-reduced-motion。
 * 组件里需要按状态决定「跑不跑动画」时用；纯 CSS 降级请写在 globals.css 的媒体查询里。
 */
export default function useReducedMotion() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return reduced;
}
