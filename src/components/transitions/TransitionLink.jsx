'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useRef } from 'react';

/**
 * 带淡出过渡的站内链接。
 *
 * - 点击后先让当前页淡出（给 <html> 加 is-leaving，见 globals.css），再 router.push。
 * - 命中 prefers-reduced-motion 时不做延迟，直接把跳转交回 Link 原生行为。
 * - 修饰键点击 / 中键 / target="_blank" 一律放行，保留「新标签页打开」的原生体验。
 * - 用 ref 防止连点重复 push。
 */
const LEAVE_MS = 240;

export default function TransitionLink({ href, children, className, onNavigate, ...rest }) {
  const router = useRouter();
  const navigating = useRef(false);

  const handleClick = useCallback(
    (event) => {
      onNavigate?.(event);
      if (event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      if (rest.target && rest.target !== '_self') return;
      if (typeof window === 'undefined') return;

      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduced) return; // 交给 Link 默认行为，无动画

      event.preventDefault();
      if (navigating.current) return;
      navigating.current = true;

      document.documentElement.classList.add('is-leaving');
      window.setTimeout(() => {
        router.push(href);
        navigating.current = false;
      }, LEAVE_MS);
    },
    [href, onNavigate, rest.target, router],
  );

  return (
    <Link href={href} className={className} onClick={handleClick} {...rest}>
      {children}
    </Link>
  );
}
