import s from './HtmlEmbed.module.css';

/**
 * 整屏嵌入一页自包含的 HTML
 *
 * 长文都放在 public/ 下（每篇一个目录，如 /ming/index.html、/xin2/index.html），
 * 各自内嵌样式与图片。这里只负责外壳：画布底色 + iframe，
 * 滚动与动效交给那页自己，不干扰站内的页面过渡。
 * 「返回首页」由页面外的 ReadBackLinks 负责（左上 + 右下两个角）。
 */
export default function HtmlEmbed({ src, title }) {
  return (
    <main className={s.wrap}>
      <iframe
        className={s.frame}
        src={src}
        title={title}
        loading="eager"
        data-read-frame
      />
    </main>
  );
}