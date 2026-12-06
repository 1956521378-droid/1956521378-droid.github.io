'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { LEAVES } from '@/data/zine';
import s from './FlipBook.module.css';

const TOTAL = LEAVES.length;
const MAX_DEG = 180;

/**
 * 纸质翻页阅读器
 *
 * 每个 leaf 是一整张打开的对开纸（左右两个版面并排），
 * 翻页时整张绕左边缘向左掀走，露出下一页。
 * 交互：点右侧/拖拽向左 = 翻下一页，点左侧/拖拽向右 = 上一页，
 * 键盘 ← → 同样可用，左下角/右下角各有一个按钮。
 */
export default function FlipBook() {
  const [index, setIndex] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [deg, setDeg] = useState(0);

  // 支持 ?p=3 这样的深链，直接打开某一跨页
  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get('p');
    const p = Number(raw);
    if (Number.isFinite(p) && p >= 1 && p <= TOTAL) setIndex(p - 1);
  }, []);

  const bookRef = useRef(null);
  const drag = useRef({ active: false, startX: 0, width: 0, moved: false });

  const goNext = useCallback(() => setIndex((v) => Math.min(v + 1, TOTAL - 1)), []);
  const goPrev = useCallback(() => setIndex((v) => Math.max(v - 1, 0)), []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goNext, goPrev]);

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const el = bookRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    drag.current = { active: true, startX: e.clientX, width: rect.width, moved: false };
    setDragging(true);
    el.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e) => {
    if (!drag.current.active) return;
    const dx = e.clientX - drag.current.startX;
    if (Math.abs(dx) > 4) drag.current.moved = true;
    const progress = Math.max(0, Math.min(1, -dx / (drag.current.width * 0.45)));
    setDeg(-MAX_DEG * progress);
  };

  const endDrag = () => {
    if (!drag.current.active) return;
    const progress = Math.abs(deg) / MAX_DEG;
    const flipped = progress > 0.32;
    drag.current.active = false;
    setDragging(false);
    setDeg(0);
    if (flipped) goNext();
  };

  const onClick = (e) => {
    if (drag.current.moved) return;
    const rect = bookRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (x > rect.width / 2) goNext();
    else goPrev();
  };

  return (
    <div className={s.stage}>
      <div
        className={s.book}
        ref={bookRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={onClick}
      >
        {LEAVES.map((leaf, i) => {
          const isCurrent = i === index;
          const isTurned = i < index;
          const isBelow = i > index;
          const z = isTurned ? 0 : TOTAL - i + 1;
          const style = { zIndex: z, '--i': i };
          if (isCurrent && dragging) {
            style.transform = `rotateY(${deg}deg)`;
            style.transition = 'none';
          }
          return (
            <div
              key={leaf.n}
              className={[s.leaf, isTurned ? s.turned : '', isCurrent ? s.current : '', isBelow ? s.below : ''].join(' ')}
              style={style}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={leaf.src} alt={`第 ${leaf.n} 张`} draggable={false} />
              <span className={s.spine} aria-hidden="true" />
              <span className={s.curl} aria-hidden="true" />
            </div>
          );
        })}
        <span className={s.edges} aria-hidden="true" />
      </div>

      <button
        type="button"
        className={s.navLeft}
        onClick={goPrev}
        disabled={index === 0}
        aria-label="上一页"
      >
        ←
      </button>

      <span className={s.counter} aria-live="polite">
        {String(index + 1).padStart(2, '0')} <i>/ {TOTAL}</i>
      </span>

      <button
        type="button"
        className={s.navRight}
        onClick={goNext}
        disabled={index === TOTAL - 1}
        aria-label="下一页"
      >
        →
      </button>
    </div>
  );
}
