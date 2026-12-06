'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getGsap, prefersReducedMotion } from '@/lib/gsap';
import s from './ReflectionCard.module.css';

/**
 * 阅读感想 · 纸质叠层卡片
 *
 * 结构（严格照参考图）：
 *   后方鼠尾草绿卡片（左上，轻微左倾）→ 前景暖米白输入卡片（右下，压住前者一角）。
 * 两张卡片的位置、尺寸、倾角全部用 stage 的百分比定位，缩放时叠层关系不变。
 *
 * 交互（全部是真实 DOM 元素，没有拿设计图当背景）：
 *   · 进入视口时 GSAP：绿卡先显影，米白卡随后滑入压上；
 *   · 悬停前景卡片轻微上浮；
 *   · textarea 受控输入、实时字数、硬上限 500；
 *   · 提交有内容校验，空内容不提交；
 *   · 提交成功后感想写进 localStorage，刷新页面仍在（"保留并支持后续展示"）。
 */

const MAX_LEN = 500;

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export default function ReflectionCard({ slug = 'reading', bleed = true, onSubmitted }) {
  const stageRef = useRef(null);
  const backRef = useRef(null);
  const frontRef = useRef(null);
  const areaRef = useRef(null);

  const [text, setText] = useState('');
  const [status, setStatus] = useState('idle'); // idle | saved
  const [error, setError] = useState('');

  const storageKey = `explore:reflection:${slug}`;

  /* ---------- 读回上一次留下的感想 ---------- */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved && typeof saved.text === 'string' && saved.text.trim()) {
        setText(saved.text.slice(0, MAX_LEN));
        setStatus('saved');
      }
    } catch {
      /* 无痕模式 / 存储被禁用：静默跳过，不影响正常输入 */
    }
  }, [storageKey]);

  /* ---------- 入场：绿卡先显影，米白卡随后滑入 ---------- */
  useIsoLayoutEffect(() => {
    const stage = stageRef.current;
    const back = backRef.current;
    const front = frontRef.current;
    if (!stage || !back || !front) return undefined;
    if (prefersReducedMotion()) return undefined;

    // 先自己压住，不等 gsap 动态 import 回来才藏，避免首帧闪一下
    back.style.opacity = '0';
    back.style.transform = 'translate3d(-14px, 22px, 0)';
    front.style.opacity = '0';
    front.style.transform = 'translate3d(18px, 32px, 0)';

    let alive = true;
    let timeline = null;
    let observer = null;

    const release = () => {
      back.style.opacity = '';
      back.style.transform = '';
      front.style.opacity = '';
      front.style.transform = '';
    };

    const play = async () => {
      const lib = await getGsap();
      if (!alive) return;
      if (!lib) {
        release();
        return;
      }
      const { gsap } = lib;
      timeline = gsap.timeline({ defaults: { ease: 'power2.out' }, onComplete: release });
      timeline.to(back, { opacity: 1, x: 0, y: 0, duration: 1.05 }, 0);
      timeline.to(front, { opacity: 1, x: 0, y: 0, duration: 1.1 }, 0.28);
    };

    const rect = stage.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92) {
      play();
    } else if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer.disconnect();
            observer = null;
            play();
          }
        },
        { rootMargin: '0px 0px -12% 0px', threshold: 0.12 },
      );
      observer.observe(stage);
    } else {
      play();
    }

    return () => {
      alive = false;
      if (observer) observer.disconnect();
      if (timeline) timeline.kill();
      release();
    };
  }, []);

  /* ---------- 输入 ---------- */
  const onChange = useCallback((event) => {
    setText(event.target.value.slice(0, MAX_LEN));
    setError('');
  }, []);

  /* ---------- 提交 ---------- */
  const onSubmit = useCallback(
    (event) => {
      event.preventDefault();
      if (status === 'saved') return;

      if (!text.trim()) {
        setError('先写下一点什么，再交给我。');
        areaRef.current?.focus();
        return;
      }

      setError('');
      setStatus('saved');
      const payload = { text, at: new Date().toISOString() };
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(payload));
      } catch {
        /* 存不了就只保留在页面上，不打断用户 */
      }
      // 交出去给页面决定下一步（首页用它切到结语）
      if (onSubmitted) onSubmitted(payload);
    },
    [status, text, storageKey, onSubmitted],
  );

  const startOver = useCallback(() => {
    setStatus('idle');
    setText('');
    setError('');
    window.requestAnimationFrame(() => areaRef.current?.focus());
  }, []);

  const onKeyDown = useCallback(
    (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.currentTarget.form?.requestSubmit();
      }
    },
    [],
  );

  const saved = status === 'saved';
  const count = text.length;

  return (
    <section className={s.band} data-bleed={bleed ? 'true' : 'false'} aria-labelledby="reflection-title">
      <div className={s.stage} ref={stageRef}>
        {/* ---------- 后方装饰卡片 ---------- */}
        <div className={`${s.slot} ${s.slotBack}`} ref={backRef} aria-hidden="true">
          <div className={s.card}>
            <div className={`${s.paper} ${s.back}`}>
              <BotanicalPrint className={s.print} />
              <p className={s.kicker}>A moment to remember</p>
              <p className={s.backTitle}>Thoughts &amp; Memories</p>
              <div className={s.backFoot}>
                <span className={s.backRule} />
                <span className={s.chapter}>02 / Reflection</span>
              </div>
            </div>
          </div>
        </div>

        {/* ---------- 前景输入卡片 ---------- */}
        <div className={`${s.slot} ${s.slotFront}`} ref={frontRef}>
          <div className={s.card}>
            <form className={`${s.paper} ${s.front}`} onSubmit={onSubmit} noValidate>
              <div className={s.head}>
                <h2 className={s.title} id="reflection-title">
                  留下你的阅读感想
                </h2>
                <p className={s.headLabel}>Write your reflection</p>
              </div>

              <p className={s.hint}>在这段文字中，什么让你停留得最久？</p>

              <div className={`${s.field} ${error ? s.fieldError : ''}`}>
                <textarea
                  ref={areaRef}
                  id="reflection-input"
                  className={s.area}
                  value={text}
                  onChange={onChange}
                  onKeyDown={onKeyDown}
                  readOnly={saved}
                  rows={5}
                  maxLength={MAX_LEN}
                  placeholder="写下此刻的感受……"
                  aria-label="阅读感想"
                  aria-describedby="reflection-count"
                  spellCheck={false}
                />
                <span className={s.count} id="reflection-count" aria-live="polite">
                  {count} / {MAX_LEN}
                </span>
                {error ? (
                  <p className={s.errNote} role="alert">
                    {error}
                  </p>
                ) : null}
              </div>

              <div className={s.foot}>
                {saved ? (
                  <p className={s.savedNote} role="status">
                    <CheckIcon className={s.savedIcon} />
                    已存下这一刻
                  </p>
                ) : (
                  <p className={s.mark}>
                    <LeafSprig className={s.markIcon} />
                    <span className={s.markRule} />
                  </p>
                )}

                {saved ? (
                  <button type="button" className={`${s.submit} ${s.submitGhost}`} onClick={startOver}>
                    再写一段
                  </button>
                ) : (
                  <button type="submit" className={s.submit}>
                    提交感想
                    <ArrowIcon className={s.submitIcon} />
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- 装饰图形（内联 SVG，不额外请求资源） ---------- */

function BotanicalPrint({ className }) {
  return (
    <svg className={className} viewBox="0 0 200 200" aria-hidden="true" focusable="false">
      <g fill="currentColor">
        {/* 叶片：小片、留缝、随茎扭转 */}
        <ellipse cx="90" cy="190" rx="15" ry="7" transform="rotate(-36 90 190)" />
        <ellipse cx="121" cy="190" rx="15" ry="7" transform="rotate(30 121 190)" />
        <ellipse cx="94" cy="172" rx="16" ry="7.4" transform="rotate(-34 94 172)" />
        <ellipse cx="125" cy="172" rx="16" ry="7.4" transform="rotate(30 125 172)" />
        <ellipse cx="103" cy="146" rx="16" ry="7.2" transform="rotate(-32 103 146)" />
        <ellipse cx="133" cy="146" rx="16" ry="7.2" transform="rotate(28 133 146)" />
        <ellipse cx="112" cy="120" rx="15.5" ry="7" transform="rotate(-30 112 120)" />
        <ellipse cx="142" cy="120" rx="15.5" ry="7" transform="rotate(26 142 120)" />
        <ellipse cx="120" cy="95" rx="14.5" ry="6.6" transform="rotate(-28 120 95)" />
        <ellipse cx="150" cy="95" rx="14.5" ry="6.6" transform="rotate(24 150 95)" />
        <ellipse cx="128" cy="70" rx="13" ry="6" transform="rotate(-26 128 70)" />
        <ellipse cx="158" cy="70" rx="13" ry="6" transform="rotate(22 158 70)" />
        <ellipse cx="136" cy="46" rx="11" ry="5.2" transform="rotate(-24 136 46)" />
        <ellipse cx="166" cy="46" rx="11" ry="5.2" transform="rotate(20 166 46)" />
      </g>
      {/* 主茎：细线，不是块面 */}
      <path
        d="M100 202C104 172 112 146 124 122 136 98 152 70 170 34"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        fill="none"
      />
      {/* 叶脉：只勾几条，保持"压印"而不是线描 */}
      <g stroke="currentColor" strokeWidth="0.7" strokeLinecap="round" opacity="0.45">
        <path d="M86 176c7 1 14 0 18-4" />
        <path d="M110 170c7 1 14 0 18-4" />
        <path d="M96 150c7 1 13 0 17-4" />
        <path d="M120 144c7 1 13 0 17-4" />
        <path d="M105 124c6 1 12 0 16-4" />
        <path d="M130 118c6 1 12 0 16-4" />
      </g>
    </svg>
  );
}

function LeafSprig({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 30" fill="none" aria-hidden="true" focusable="false">
      <g stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7 29c1-11 3-19 8-26" />
        <path d="M13 16c-5-1-8-4-9-8 4 0 7 3 9 8z" fill="currentColor" fillOpacity="0.55" />
        <path d="M15 12c4-2 6-5 6-9-4 1-6 4-6 9z" fill="currentColor" fillOpacity="0.55" />
        <path d="M10 23c-4-1-6-3-7-7 3 1 6 3 7 7z" fill="currentColor" fillOpacity="0.4" />
      </g>
    </svg>
  );
}

function ArrowIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
      <g stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4.6 11.4 11.4 4.6" />
        <path d="M5.5 4.6h5.9v5.9" />
      </g>
    </svg>
  );
}

function CheckIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
      <path
        d="M2.6 8.4 6.3 12l7.1-7.9"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
