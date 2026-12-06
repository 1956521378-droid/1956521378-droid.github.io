'use client';

import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { getGsap, prefersReducedMotion } from '@/lib/gsap';
import s from './Epilogue.module.css';

/**
 * 全屏结语（Epilogue）
 *
 * 作用：首页「提交感想」成功之后，整屏切到这一页，100dvh 一屏放完，不滚动。
 * 构图照参考图：《生命终章：拥抱无限可能》—— 16:9 杂志终章版式，
 *   顶部 EPILOGUE 细线 → 左栏两行标题 + 两段正文 → 右侧百合 → 下方大字号终句 + 手绘曲线 → 底部 A LETTER TO LIFE。
 *
 * 图片：public/images/epilogue/lily.webp
 *   原始照片 Pink Lily (Lilium sp.) —— Derek Ramsey，CC BY-SA 3.0，Wikimedia Commons；
 *   已做去茎、降饱和、向纸色抬亮处理，只作为版式里的花卉层使用。
 *   如要商用替换，直接替换同名文件即可（比例 ≈ 0.85 的竖构图最合适）。
 *
 * 动画：GSAP 时间线；ScrollTrigger 只用来做「进入即触发」的开关（这一页本身不滚动），
 * 组件卸载时 timeline.kill() + trigger.kill()。prefers-reduced-motion 下直接给终态。
 */

const TITLE_LINES = ['我们无法不老，', '但我们还有可能年轻。'];

const BODY = [
  ['我们仍然不敢对宏大的宇宙有什么祝祈，', '但希望我们能在往后的岁月中有一种', '苦涩后的回味，焦灼后的会心，冥思后的放松，苍老后的年轻。'],
  ['我们无法回溯时间，无法重构记忆，', '我们终将远行，终将与自己告别，', '但我们仍向生命示以爱、希冀、包容与祝福。'],
];

const CLIMAX = ['愿你我找到自我，从而拥抱充满无限可能的美好远方，', '拥抱生命的种种，去受伤，去悲痛，去体验。'];

export default function Epilogue({ open, onExit }) {
  const rootRef = useRef(null);
  const gsapRef = useRef(null);

  /* 打开时锁住底层页面滚动，关闭时还回去 */
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  /* Esc 退出（不加可见按钮，保持整屏只有内容） */
  useEffect(() => {
    if (!open || !onExit) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onExit]);

  /* 入场：先把各层压到初态，避免首帧闪一下完整页面 */
  useLayoutEffect(() => {
    if (!open) return;
    const root = rootRef.current;
    if (!root) return;
    const targets = root.querySelectorAll('[data-stage]');
    if (prefersReducedMotion()) return;
    targets.forEach((node) => {
      node.style.opacity = '0';
    });
    const lily = root.querySelector('[data-lily]');
    if (lily) lily.style.clipPath = 'inset(0% 0 100% 0)';
  }, [open]);

  const play = useCallback(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    const reduced = prefersReducedMotion();
    const q = (sel) => root.querySelectorAll(sel);

    if (reduced) {
      q('[data-stage], [data-lily]').forEach((n) => {
        n.style.opacity = '1';
        n.style.clipPath = 'none';
      });
      return undefined;
    }

    let alive = true;
    let timeline;
    let trigger;

    getGsap().then(({ gsap, ScrollTrigger }) => {
      if (!alive) return;

      const lily = root.querySelector('[data-lily]');
      const curve = root.querySelector('[data-curve] path');

      timeline = gsap.timeline({ defaults: { ease: 'power2.out' } });

      // 0. 整屏纸面淡入
      timeline.fromTo(
        root.querySelector('[data-paper]'),
        { opacity: 0 },
        { opacity: 1, duration: 0.5, ease: 'power1.out' },
        0,
      );

      // 1. 顶部 EPILOGUE 与两条细线
      timeline.to('[data-mast]', { opacity: 1, duration: 0.65 }, 0.28);
      timeline.fromTo('[data-rule]', { scaleX: 0 }, { scaleX: 1, duration: 0.9, ease: 'power3.inOut' }, 0.3);

      // 2. 标题逐行
      timeline.to(
        '[data-title-line]',
        { opacity: 1, y: 0, duration: 0.7, stagger: 0.14 },
        0.55,
      );

      // 3. 正文两段依次渐显
      timeline.to('[data-body]', { opacity: 1, y: 0, duration: 0.75, stagger: 0.2 }, 1.0);

      // 4. 百合：自上而下的遮罩揭示（只作用在图片容器上，不碰文字层）
      if (lily) {
        timeline.fromTo(
          lily,
          { clipPath: 'inset(0% 0 100% 0)', scale: 1.06 },
          { clipPath: 'inset(0% 0 0% 0)', scale: 1, duration: 1.5, ease: 'power2.inOut' },
          0.9,
        );
      }

      // 5. 终句逐行
      timeline.to('[data-climax-line]', { opacity: 1, y: 0, duration: 0.85, stagger: 0.18 }, 1.75);

      // 6. 手绘曲线：描边生长
      if (curve) {
        const len = curve.getTotalLength ? curve.getTotalLength() : 600;
        gsap.set(curve, { strokeDasharray: len, strokeDashoffset: len });
        timeline.to(curve, { strokeDashoffset: 0, duration: 1.2, ease: 'power2.inOut' }, 2.25);
      }

      // 7. 底部
      timeline.to('[data-foot]', { opacity: 1, duration: 0.7 }, 2.5);
      timeline.fromTo(
        root.querySelector('[data-foot-rule]'),
        { scaleX: 0 },
        { scaleX: 1, duration: 1.1, ease: 'power3.inOut' },
        2.5,
      );

      // 8. 清掉行内初值，避免和后续样式打架
      timeline.call(() => {
        root.querySelectorAll('[data-stage]').forEach((n) => {
          n.style.opacity = '';
          n.style.transform = '';
        });
        if (lily) lily.style.clipPath = '';
      });
    });

    return () => {
      alive = false;
      timeline?.kill();
      trigger?.kill();
    };
  }, []);

  /* 这一页不滚动，用 ScrollTrigger 做「挂载即播」的开关，并负责清理 */
  useEffect(() => {
    if (!open) return undefined;

    let alive = true;
    let started = false;
    let playCleanup;
    let trigger;

    // 只播一次：ScrollTrigger 与兜底计时器共用这个守卫
    const start = () => {
      if (!alive || started) return;
      started = true;
      playCleanup = play();
    };

    getGsap().then(({ gsap, ScrollTrigger }) => {
      if (!alive || started) return;

      trigger = ScrollTrigger.create({
        trigger: rootRef.current,
        start: 'top top',
        end: 'bottom top',
        onEnter: start,
        onRefresh: () => {},
      });

      // 固定定位的层没有滚动距离，ScrollTrigger 的 onEnter 可能等不到，
      // 这里再补一帧，保证「提交后自动播」，用户不需要再点或滚动。
      gsap.delayedCall(0.04, start);
    });

    return () => {
      alive = false;
      playCleanup?.();
      trigger?.kill();
    };
  }, [open, play]);

  if (!open) return null;

  return (
    <section className={s.root} ref={rootRef} aria-label="结语" data-open="true">
      <div className={s.paper} data-paper aria-hidden="true" />

      {/* 右侧百合：独立一层，只做遮罩揭示，不覆盖文字 */}
      <div className={s.lilyLayer} aria-hidden="true">
        <div className={s.lily} data-lily>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className={s.lilyImg}
            src="/images/epilogue/lily.webp"
            alt="浅粉色百合的花瓣与花蕊"
            loading="eager"
            decoding="async"
          />
        </div>
      </div>

      <div className={s.stage}>
        {/* 顶部标识 */}
        <header className={s.masthead} data-mast data-stage>
          <span className={s.ruleShort} data-rule />
          <span className={s.mastWord}>Epilogue</span>
          <span className={s.ruleLong} data-rule />
          <span className={s.mastTail}>终章</span>
        </header>

        <div className={s.copy}>
          <h1 className={s.title}>
            {TITLE_LINES.map((line) => (
              <span className={s.titleLine} data-title-line data-stage key={line}>
                {line}
              </span>
            ))}
          </h1>

          <div className={s.body}>
            {BODY.map((lines, index) => (
              <p className={s.para} data-body data-stage key={index}>
                {lines.map((line) => (
                  <span className={s.paraLine} key={line}>
                    {line}
                  </span>
                ))}
              </p>
            ))}
          </div>
        </div>

        {/* 终句：整块的视觉高潮 */}
        <div className={s.climax}>
          <p className={s.climaxText}>
            {CLIMAX.map((line) => (
              <span className={s.climaxLine} data-climax-line data-stage key={line}>
                {line}
              </span>
            ))}
          </p>
          <svg
            className={s.curve}
            data-curve
            viewBox="0 0 700 108"
            fill="none"
            aria-hidden="true"
            focusable="false"
          >
            <path
              d="M6 82C96 46 206 34 314 44c90 8 158 32 244 28 46-2 80-20 98-42 12-15-10-26-34-18-21 7-27 25-17 36"
              stroke="currentColor"
              strokeWidth="1"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* 底部 */}
        <footer className={s.footer} data-foot data-stage>
          <span className={s.footWord}>A letter to life</span>
          <span className={s.footRule} data-foot-rule />
          <button type="button" className={s.back} onClick={onExit}>
            返回首页
            <svg className={s.backArrow} viewBox="0 0 18 18" fill="none" aria-hidden="true" focusable="false">
              <path d="M3.4 9h11M10 4.6 14.4 9 10 13.4" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </footer>
      </div>
    </section>
  );
}
