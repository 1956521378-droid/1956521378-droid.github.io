'use client';

import { useEffect, useState } from 'react';
import TransitionLink from '@/components/transitions/TransitionLink';
import { probeBackdropTone } from '@/lib/backdropTone';

/**
 * 阅读页的「返回首页」——左上角一个、右下角一个，分时出现：
 *   停在页面顶部（刚进来 / 滚回顶部）→ 只露左上角那个；
 *   翻到正文末尾（真的到底了）      → 只露右下角那个；
 *   中间阅读时                      → 两个都收起来，不压正文。
 *
 * 内嵌长文的滚动发生在 iframe 里，所以优先把监听挂到同源的 iframe.contentWindow，
 * 取不到就退回本站 window，兜底是「左上角常显」，不会出现哪也点不到的情况。
 *
 * 点击时先在 sessionStorage 留一个一次性的重播标记，再走正常的站内跳转：
 * 首页的 IntroAnimation 读到标记就无视「本次已播过」，把开场动画再放一遍，
 * 放完标记即被清掉，所以之后刷新不会重复播。
 */

const REPLAY_KEY = 'intro-replay';
/* 首页读到这个标记，会在开场动画收尾时把页面定位到五张卡片铺满视口的位置 */
const LANDING_KEY = 'home-landing';

const markReplay = () => {
  try {
    window.sessionStorage.setItem(REPLAY_KEY, '1');
    window.sessionStorage.setItem(LANDING_KEY, 'grid');
  } catch {
    /* 隐私模式下写不进去，退化成直接返回首页 */
  }
};

const TOP_EDGE = 48;
const END_EDGE = 80;

export default function ReadBackLinks() {
  const [showTop, setShowTop] = useState(true);
  const [showEnd, setShowEnd] = useState(false);
  /* 落点底色深浅：照片页顶太亮太暗都有，墨色得跟着换 */
  const [onDark, setOnDark] = useState(false);
  /* 右下角被页面自己的页脚（「BACK TO TOP」那种）占住时，文末链接抬高一点躲开 */
  const [lift, setLift] = useState(false);

  useEffect(() => {
    let raf = 0;
    let detach = () => {};
    let frame = null;
    let onFrameLoad = null;
    let visible = 'tl';
    let probeStamp = 0;
    let probeTimer = 0;
    let alive = true;

    /* 取一次「字压着的那层是什么色」：颜色不对就不改，宁可留上一轮的结果。
       节流到 320ms；被节流挡下的那一次补一个尾随调用，否则滚动停住时
       最后那次判断会丢掉（例如刚翻到底、右下角那个还没来得及量）。 */
    const sampleTone = async (force) => {
      const now = Date.now();
      const wait = 320 - (now - probeStamp);
      if (!force && wait > 0) {
        if (!probeTimer) {
          probeTimer = window.setTimeout(() => {
            probeTimer = 0;
            sampleTone(true);
          }, wait);
        }
        return;
      }
      probeStamp = now;

      const node = document.querySelector(
        visible === 'br' ? '.read-home-link--br' : '.read-home-link--tl',
      );
      if (!node) return;

      const box = node.getBoundingClientRect();
      let point = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      const frameEl = document.querySelector('iframe[data-read-frame]');
      if (frameEl) {
        const outer = frameEl.getBoundingClientRect();
        point = { x: point.x - outer.left, y: point.y - outer.top };
      }

      const tone = await probeBackdropTone(frameEl, point);
      if (!alive) return;
      setOnDark(tone === 'dark');
    };

    /* 右下角那一小块是不是被页面自己的页脚/固定栏占了 */
    const cornerOccupied = (win) => {
      const doc = win.document;
      if (!doc || !doc.elementFromPoint) return false;
      const el = doc.elementFromPoint(win.innerWidth - 40, win.innerHeight - 26);
      if (!el || el === doc.body || el === doc.documentElement) return false;
      return Boolean(el.closest('footer, .site-footer, .colophon, [class*="footer"], [class*="foot-"]'));
    };

    const measure = (win) => {
      const root = win.document?.documentElement;
      if (!root) return;

      const top = win.scrollY || win.pageYOffset || 0;
      const view = win.innerHeight || window.innerHeight;
      const full = root.scrollHeight;

      const scrollable = full - view > 2 * END_EDGE;
      const nextTop = top <= TOP_EDGE;
      const nextEnd = scrollable && top + view >= full - END_EDGE;
      const nextSide = !nextTop && nextEnd ? 'br' : 'tl';
      const sideChanged = nextSide !== visible;

      visible = nextSide;
      setShowTop(nextTop);
      setShowEnd(nextEnd);

      setLift(nextEnd ? cornerOccupied(win) : false);
      sampleTone(sideChanged);
    };

    const bindTo = (win) => {
      detach();
      if (!win) return;

      let ticking = false;
      let burst = [];
      const clearBurst = () => {
        burst.forEach((t) => window.clearTimeout(t));
        burst = [];
      };

      const onScroll = () => {
        if (ticking) return;
        ticking = true;
        raf = window.requestAnimationFrame(() => {
          ticking = false;
          measure(win);
        });
        // 平滑滚动要跑一屏多，滚停那一刻量的才作数：
        // 每隔一阵补量一次，落点定下来时底色一定是最后一次量的结果
        clearBurst();
        [260, 620, 1000, 1500].forEach((ms) => {
          burst.push(window.setTimeout(() => sampleTone(true), ms));
        });
      };

      win.addEventListener('scroll', onScroll, { passive: true });
      win.addEventListener('resize', onScroll, { passive: true });
      detach = () => {
        clearBurst();
        win.removeEventListener('scroll', onScroll);
        win.removeEventListener('resize', onScroll);
      };

      measure(win);
    };

    frame = document.querySelector('iframe[data-read-frame]');

    /* 首帧时照片常常还没解码完，稍后再量两次，把最初的误判掰回来 */
    const timers = [
      window.setTimeout(() => sampleTone(true), 480),
      window.setTimeout(() => sampleTone(true), 1500),
    ];

    if (!frame) {
      bindTo(window);
    } else {
      // iframe 还在加载时 contentDocument 可能是空的，load 之后再挂一次
      onFrameLoad = () => {
        try {
          bindTo(frame.contentWindow);
        } catch {
          bindTo(null);
        }
        timers.push(window.setTimeout(() => sampleTone(true), 480));
      };
      frame.addEventListener('load', onFrameLoad);
      try {
        bindTo(frame.contentWindow);
      } catch {
        bindTo(null);
      }
    }

    return () => {
      alive = false;
      if (probeTimer) window.clearTimeout(probeTimer);
      timers.forEach((t) => window.clearTimeout(t));
      window.cancelAnimationFrame(raf);
      detach();
      if (frame && onFrameLoad) frame.removeEventListener('load', onFrameLoad);
    };
  }, []);

  const cls = (visible, side) =>
    `read-home-link read-home-link--${side}${visible ? '' : ' is-hidden'}${
      onDark ? ' is-on-dark' : ''
    }${side === 'br' && lift ? ' is-lifted' : ''}`;

  /* 版式与页脚一致：宋体正文 + 细笔画箭头，箭头在字后、向右指出「回去」的方向 */
  const body = (
    <>
      <span className="read-home-text">返回首页</span>
      <svg
        className="read-home-arrow"
        viewBox="0 0 18 18"
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M2.8 9h12.2M10.7 4.5 15.2 9l-4.5 4.5"
          stroke="currentColor"
          strokeWidth="1.05"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </>
  );

  return (
    <>
      <TransitionLink
        href="/"
        className={cls(showTop, 'tl')}
        onNavigate={markReplay}
        aria-hidden={showTop ? undefined : 'true'}
        tabIndex={showTop ? undefined : -1}
      >
        {body}
      </TransitionLink>
      <TransitionLink
        href="/"
        className={cls(showEnd, 'br')}
       
        onNavigate={markReplay}
        aria-hidden={showEnd ? undefined : 'true'}
        tabIndex={showEnd ? undefined : -1}
      >
        {body}
      </TransitionLink>
    </>
  );
}
