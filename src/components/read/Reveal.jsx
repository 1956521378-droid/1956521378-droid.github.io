'use client';

import { useEffect, useRef, useState } from 'react';
import s from './Reveal.module.css';

/**
 * Reveal —— 滚动渐显
 *
 * 进入视口时加 .in，位移 + 淡入。
 * 首屏元素直接判定为可见（不依赖 IntersectionObserver 的异步回调），
 * 这样即使脚本环境里 IO 回调不及时，也不会出现整页空白。
 */
export default function Reveal({
  children,
  delay = 0,
  as: Tag = 'div',
  className = '',
  ...rest
}) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // 首屏直出
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.94) {
      setInView(true);
      return;
    }

    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setInView(true);
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -4% 0px' },
    );

    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Tag
      ref={ref}
      className={`${s.reveal} ${inView ? s.in : ''} ${className}`.trim()}
      style={{ '--d': `${delay}ms` }}
      {...rest}
    >
      {children}
    </Tag>
  );
}
