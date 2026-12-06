/**
 * 全站文字滚动渐显
 * ------------------------------------------------------------
 * 一个文件同时服务两种文档：
 *   1) Next 应用本体（app/layout.js 用 <Script src="/reveal.js"> 引入）
 *   2) public/ 下的独立长页（ming / xin2 / tiandi / iris，iframe 加载，
 *      各自在 </body> 前引一份）
 *
 * 规则：只挑「文字叶子块」——自己带文字节点、且没有块级子元素的那种盒子。
 * 只处理「此刻整体在视口下方」的元素：进视口时从「下沉 14px + 淡 + 轻微失焦」
 * 回到原位；首屏本来就在的元素保持原样，避免先可见、再被藏起来、再淡入的闪烁。
 * 系统开了「减少动态效果」就整体跳过。
 *
 * 豁免：给任何祖先加 data-rv-skip 即整块退出（.intro / .marquee / 阅读页返回链接
 * 等已内置豁免）。
 */
(() => {
  'use strict';

  if (window.__siteRevealReady) return;
  window.__siteRevealReady = true;

  const doc = document;
  const win = window;
  const reduced =
    typeof win.matchMedia === 'function' &&
    win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return;

  /* ---------- 样式注入 ---------- */
  const STYLE_ID = 'site-reveal-style';
  const CSS = `
[data-rv] {
  transition:
    opacity 0.78s cubic-bezier(0.22, 0.61, 0.36, 1),
    transform 0.82s cubic-bezier(0.22, 0.61, 0.36, 1),
    filter 0.7s ease;
  will-change: opacity, transform;
}
[data-rv='0'] {
  opacity: 0;
  transform: translate3d(0, 14px, 0);
  filter: blur(1.2px);
}
[data-rv='1'] {
  opacity: 1;
  transform: none;
  filter: none;
}
[data-mask] {
  clip-path: inset(0 100% 0 0);
  transition: clip-path 1.05s cubic-bezier(0.22, 0.61, 0.36, 1);
}
[data-mask][data-mask-state='1'] {
  clip-path: inset(0 0 0% 0);
}
@media (prefers-reduced-motion: reduce) {
  [data-mask],
  [data-mask][data-mask-state='1'] {
    clip-path: none !important;
    transition: none !important;
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-rv],
  [data-rv='0'] {
    opacity: 1 !important;
    transform: none !important;
    filter: none !important;
    transition: none !important;
  }
}`;

  if (!doc.getElementById(STYLE_ID)) {
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(style);
  }

  /* ---------- 挑选规则 ---------- */
  const SKIP_TAGS = new Set([
    'SCRIPT',
    'STYLE',
    'NOSCRIPT',
    'TEMPLATE',
    'SVG',
    'CANVAS',
    'IFRAME',
    'VIDEO',
    'AUDIO',
    'TEXTAREA',
    'INPUT',
    'SELECT',
    'OPTION',
    'OPTGROUP',
    'CODE',
    'PRE',
    'KBD',
    'SAMP',
    'BUTTON',
  ]);

  const SKIP_SELECTOR = [
    '[data-rv-skip]',
    '.intro',
    '.marquee',
    '.reader-bar',
    '.read-home-link',
    '.skip-link',
    '.grain',
    '.noise',
    '[aria-hidden="true"]',
    '[hidden]',
  ].join(',');

  const BLOCK_DISPLAY =
    /^(block|flex|grid|flow-root|list-item|table|table-row|table-cell|table-row-group|table-header-group|table-footer-group)$/;

  const nearFixedOverlay = (el) => {
    let node = el;
    for (let i = 0; i < 6 && node && node !== doc.body; i += 1) {
      const pos = win.getComputedStyle(node).position;
      if (pos === 'fixed' || pos === 'sticky') return true;
      node = node.parentElement;
    }
    return false;
  };

  const isTextLeaf = (el) => {
    if (!el.isConnected) return false;
    if (el.dataset.rv !== undefined) return false;
    if (SKIP_TAGS.has(el.tagName)) return false;
    if (el.closest(SKIP_SELECTOR)) return false;

    let hasOwnText = false;
    for (let i = 0; i < el.childNodes.length; i += 1) {
      const node = el.childNodes[i];
      if (node.nodeType === 3 && node.nodeValue && node.nodeValue.trim()) {
        hasOwnText = true;
        break;
      }
    }
    if (!hasOwnText) return false;

    for (let i = 0; i < el.children.length; i += 1) {
      const child = el.children[i];
      if (SKIP_TAGS.has(child.tagName)) continue;
      if (BLOCK_DISPLAY.test(win.getComputedStyle(child).display)) return false;
    }

    return true;
  };

  /* ---------- 观察与入场 ---------- */
  const observer = new IntersectionObserver(
    (entries) => {
      let step = 0;
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        observer.unobserve(el);
        // 同一帧里进来的一批，按顺序错开，读起来像一句句亮起
        if (!el.hasAttribute('data-mask')) {
          if (!el.hasAttribute('data-rv-manual')) el.style.transitionDelay = `${Math.min(step * 55, 220)}ms`;
          step += 1;
        }
        if (el.hasAttribute('data-mask')) {
          el.dataset.maskState = '1';
        } else {
          el.dataset.rv = '1';
        }
        win.setTimeout(() => {
          el.style.willChange = '';
          el.style.transitionDelay = '';
        }, 1100);
      });
    },
    { root: null, rootMargin: '0px 0px -6% 0px', threshold: 0 },
  );

  const consider = (el, viewport) => {
    if (el.hasAttribute('data-mask')) {
      if (nearFixedOverlay(el)) return;
      const mrect = el.getBoundingClientRect();
      if (mrect.width < 4 || mrect.height < 4) return;
      if (el.hasAttribute('data-mask-state')) return;
      // 首屏里的直接显出来，不遮
      el.dataset.maskState = mrect.top < viewport * 0.94 ? '1' : '0';
      if (el.dataset.maskState === '0') observer.observe(el);
      return;
    }
    if (!isTextLeaf(el)) return;
    if (nearFixedOverlay(el)) return;

    const rect = el.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return;
    // 首屏内的保持原样：不做「先可见再藏再淡入」的闪烁
    if (rect.top < viewport * 0.94) return;

    el.dataset.rv = '0';
    observer.observe(el);
  };

  const scan = (root) => {
    if (!doc.body) return;
    const viewport = win.innerHeight || 800;

    if (root && root.nodeType === 1) {
      consider(root, viewport);
      const nodes = root.querySelectorAll('*');
      for (let i = 0; i < nodes.length; i += 1) consider(nodes[i], viewport);
      return;
    }

    const nodes = doc.body.querySelectorAll('*');
    for (let i = 0; i < nodes.length; i += 1) consider(nodes[i], viewport);
  };

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', scan, { once: true });
  } else {
    scan();
  }
  win.addEventListener('load', scan, { once: true });

  /* ---------- SPA 换页 / 追加内容 ---------- */
  let pendingRoots = [];
  let scheduled = false;
  const schedule = (roots) => {
    if (roots && roots.length) pendingRoots = pendingRoots.concat(roots);
    if (scheduled) return;
    scheduled = true;
    win.requestAnimationFrame(() => {
      scheduled = false;
      const batch = pendingRoots;
      pendingRoots = [];
      if (!batch.length) {
        scan(null);
        return;
      }
      batch.forEach((root) => scan(root));
    });
  };

  if (typeof MutationObserver === 'function') {
    const boot = () => {
      new MutationObserver((records) => {
        const roots = [];
        for (let i = 0; i < records.length; i += 1) {
          const added = records[i].addedNodes;
          for (let j = 0; j < added.length; j += 1) {
            if (added[j].nodeType === 1) roots.push(added[j]);
          }
        }
        if (roots.length) schedule(roots);
      }).observe(doc.body, { childList: true, subtree: true });
    };
    if (doc.body) boot();
    else doc.addEventListener('DOMContentLoaded', boot, { once: true });
  }
})();
