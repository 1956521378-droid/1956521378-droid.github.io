'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

/**
 * 全站页面过渡的统一出口。
 *
 * 做法：以 pathname 作 key 渲染一层包装元素，路由一变就重挂，淡入动画随之重放。
 * - 用 key 而不是「手动重启动画」，可避免 App Router 下动画重复执行、多个图层叠加。
 * - 淡出由 TransitionLink 负责（给 <html> 加 is-leaving），这里只负责落地后的淡入。
 * - 第二阶段接 GSAP 时，把 CSS 动画换成 gsap.timeline()，其余结构不动。
 */
export default function PageTransition({ children }) {
  const pathname = usePathname();

  useEffect(() => {
    // 兜底：上一页淡出后导航被取消（或直接改地址）时，别留下半透明壳子
    document.documentElement.classList.remove('is-leaving');

    // 开场锁（overflow:hidden 等）只属于首页；从首页跳到别的路由时确保它被摘掉，
    // 否则目标页会继承「不能滚动」，首屏以下的内容看起来像丢了。
    if (pathname !== '/') document.documentElement.classList.remove('intro-pending');
  }, [pathname]);

  return (
    <div key={pathname} className="page-fade">
      {children}
    </div>
  );
}
