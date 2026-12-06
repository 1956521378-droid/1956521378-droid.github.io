'use client';

import { useEffect } from 'react';

/**
 * 从阅读页点「返回首页」回来时，等开场动画收尾，把页面定位到五张卡片刚好铺满视口的位置。
 *
 * 只认一次性的 sessionStorage 标记（ReadBackLinks 点击时写入），用完即删：
 * 正常从地址栏进首页、刷新、或其它路径回首页都不受影响。
 *
 * 定位时机：必须等 <html> 摘掉 intro-pending（首页开始浮出来）——
 * 那之前 html 是 overflow:hidden，任何 scrollTo 都会被吞成 0。
 * 所以这里用 rAF 轮询到「可滚动」为止，落定后再校两次（图片解码可能改变行高）。
 *
 * 标记用模块级变量兜一层：开发环境 StrictMode 会把 effect 跑两遍，
 * 若第一次就把标记消费掉，第二次就再也读不到了。
 */
const LANDING_KEY = 'home-landing';

let landingPending = null;

const consumeFlag = () => {
  if (landingPending !== null) return landingPending;
  try {
    landingPending = window.sessionStorage.getItem(LANDING_KEY) === 'grid';
    if (landingPending) window.sessionStorage.removeItem(LANDING_KEY);
  } catch {
    landingPending = false;
  }
  return landingPending;
};

export default function HomeLanding() {
  useEffect(() => {
    if (!consumeFlag()) return undefined;

    const html = document.documentElement;
    let raf = 0;
    let done = false;

    const scrollable = () => !html.classList.contains('intro-pending');

    const align = () => {
      const grid = document.querySelector('.flower-grid');
      if (!grid) return false;

      const rect = grid.getBoundingClientRect();
      if (rect.height < 80) return false;

      const vh = window.innerHeight || document.documentElement.clientHeight;
      // 卡片墙比视口矮时上下均分余白；比视口高时贴着顶部
      const offset = Math.max(0, (vh - rect.height) / 2);
      const top = Math.max(0, Math.round(window.scrollY + rect.top - offset));
      window.scrollTo(0, top);
      done = true;
      landingPending = null;
      return true;
    };

    // 开场期间一直等：每帧只做一次 classList 判断，不量布局
    const waitForRelease = () => {
      if (done) return;
      if (scrollable()) {
        align();
        return;
      }
      raf = window.requestAnimationFrame(waitForRelease);
    };
    raf = window.requestAnimationFrame(waitForRelease);

    // 落定后再校两次：字体/图片解码、卡片图轮播首帧都可能改变行高
    const settle = () => {
      if (!scrollable()) return;
      align();
    };
    const t1 = window.setTimeout(settle, 900);
    const t2 = window.setTimeout(settle, 2200);
    window.addEventListener('load', settle);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('load', settle);
    };
  }, []);

  return null;
}
