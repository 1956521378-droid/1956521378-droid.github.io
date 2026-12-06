import Script from 'next/script';
import '@/styles/globals.css';
import PageTransition from '@/components/transitions/PageTransition';

export const metadata = {
  title: 'explore',
  description: '以花为题的文学探索。',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#f6f9f8',
};

/**
 * 首屏绘制前先给 <html> 打上 intro-pending：
 * 首页内容已经在 DOM 里、图片照常预加载，但不会被用户先看到一帧再被开场盖住。
 *
 * <html> 上的 intro-pending 是服务端就写好的（避免首页先闪一帧），所以这段脚本同时负责
 * 「不是首页就摘掉」——否则其它路由会带着 `overflow:hidden` 落地，滚动被锁死、
 * 首屏以下的内容（阅读页正文、翻页器）永远翻不出来。
 */
const INTRO_BOOT = `(function(){try{var p=location.pathname.replace(/\\/+$/,'');var d=document.documentElement;if(p===''||p==='/'){d.classList.add('intro-pending');}else{d.classList.remove('intro-pending');}}catch(e){}})();`;

/**
 * 根布局：字体、全局样式、全站页面过渡。
 * PageTransition 是 client 组件，包在 children 外层，按 pathname 重挂以重放淡入。
 */
export default function RootLayout({ children }) {
  return (
    <html lang="zh-CN" className="intro-pending">
      <body>
        <script dangerouslySetInnerHTML={{ __html: INTRO_BOOT }} />
        {/* 没有 JS 时开场动画永远等不到 GSAP：直接把覆盖层摘掉，首页照常可读 */}
        <noscript>
          <style>{'.intro{display:none !important}html.intro-pending .home{opacity:1 !important}html.intro-pending{overflow:auto !important}'}</style>
        </noscript>
        <PageTransition>{children}</PageTransition>
        {/* 全站文字滚动渐显：只处理此刻在视口下方的文字块，见 public/reveal.js */}
        <Script src="/reveal.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
