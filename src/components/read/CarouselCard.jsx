'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import s from './CarouselCard.module.css';

/** 每张图停留时长（ms）：3 秒后切下一张 */
const INTERVAL = 3000;

/**
 * 全页统一的时间原点。
 *
 * 挂在 window 上而不是模块作用域：客户端组件可能被拆进不同的 chunk，
 * 模块级常量会有多份，各张卡片算出的帧号就会参差。用 window 上的单例，
 * 无论打包成几个副本，拿到的都是同一个起点。
 */
function getOrigin() {
  if (typeof window === 'undefined') return 0;
  if (!window.__flowerCarouselOrigin) window.__flowerCarouselOrigin = Date.now();
  return window.__flowerCarouselOrigin;
}

/** 按全局时钟取当前帧序号，所有实例永远一致 */
function useSyncedIndex(total) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (total < 2) return undefined;
    const origin = getOrigin();
    const tick = () => {
      const step = Math.floor((Date.now() - origin) / INTERVAL);
      setIndex(((step % total) + total) % total);
    };
    tick();
    const id = window.setInterval(tick, 120);
    return () => window.clearInterval(id);
  }, [total]);

  return index;
}

/**
 * 花卉轮播卡片
 *
 * @param card    来自 CARDS 的一组数据
 * @param compact 首页用：不显示任何文字与控件，五张卡同步自动播放
 */
export default function CarouselCard({ card, compact = false }) {
  const total = card.images.length;
  const synced = useSyncedIndex(total);
  const [local, setLocal] = useState(0);
  const [paused, setPaused] = useState(false);
  const timer = useRef(null);
  const wrapRef = useRef(null);

  const index = compact ? synced : local;

  const show = useCallback(
    (n) => {
      if (compact) return;
      setLocal(((n % total) + total) % total);
    },
    [compact, total],
  );

  useEffect(() => {
    if (compact || paused || total < 2) return undefined;
    timer.current = window.setInterval(() => {
      setLocal((i) => (i + 1) % total);
    }, INTERVAL);
    return () => window.clearInterval(timer.current);
  }, [compact, paused, total]);

  /**
   * 用全局原点反推“动画已经跑到哪了”，写成负延迟塞给 CSS。
   * 这样即便某张卡的 img 比别的晚插入 DOM 几百毫秒，
   * 也会立刻追上同一相位，五张卡永远同框。
   */
  useEffect(() => {
    if (!compact || !wrapRef.current) return;
    const cycle = total * INTERVAL;
    const phase = -((Date.now() - getOrigin()) % cycle);
    wrapRef.current.style.setProperty('--phase', `${phase}ms`);
  }, [compact, total]);

  return (
    <div
      className={`${s.wrap} ${compact ? s.wrapCompact : ''}`}
      onMouseEnter={compact ? undefined : () => setPaused(true)}
      onMouseLeave={compact ? undefined : () => setPaused(false)}
      onFocusCapture={compact ? undefined : () => setPaused(true)}
      onBlurCapture={compact ? undefined : () => setPaused(false)}
    >
      {compact ? null : (
        <header className={s.heading}>
          <div className={s.eyebrow}>{card.eyebrow}</div>
          <h3 className={s.title}>{card.title}</h3>
        </header>
      )}

      <section
        className={`${s.card} ${compact ? s.cardCompact : ''}`}
        aria-label={`${card.title} 图片轮播`}
      >
        {card.images.map((img, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={img.src}
            className={`${s.slide} ${i === index ? s.active : ''}`}
            src={img.src}
            alt={img.alt}
            draggable={false}
          />
        ))}
        {compact ? null : <div className={s.shade} />}
        {compact ? null : <div className={s.caption}>{card.caption}</div>}
      </section>

      {compact ? null : (
        <nav className={s.controls} aria-label="轮播控制">
          <button type="button" className={s.arrow} onClick={() => show(index - 1)} aria-label="上一张">
            ‹
          </button>
          <div className={s.dots}>
            {card.images.map((img, i) => (
              <button
                key={img.src}
                type="button"
                className={`${s.dot} ${i === index ? s.dotActive : ''}`}
                onClick={() => show(i)}
                aria-label={`第${i + 1}张`}
              />
            ))}
          </div>
          <span className={s.count}>
            {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
          </span>
          <button type="button" className={s.arrow} onClick={() => show(index + 1)} aria-label="下一张">
            ›
          </button>
        </nav>
      )}
    </div>
  );
}
