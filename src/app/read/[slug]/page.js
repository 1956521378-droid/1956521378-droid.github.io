import { notFound } from 'next/navigation';
import { FLOWER_SLUGS, getFlowerBySlug } from '@/data/flowers';
import { ZINE } from '@/data/zine';
import FlipBook from '@/components/read/FlipBook';
import Reveal from '@/components/read/Reveal';
import HtmlEmbed from '@/components/read/HtmlEmbed';
import ReadBackLinks from '@/components/read/ReadBackLinks';
import { getReadEmbed } from '@/lib/readEmbeds';
import s from '@/components/read/read.module.css';

/**
 * /read/[slug] —— 主题阅读页
 *
 * 结构：标题 → 图文交错（滚动渐显）→ 纸质翻页阅读器 → 尾章。
 * 阅读器里每一张纸，都是 Affinity 排好的一整张对开版面。
 */

export function generateStaticParams() {
  return FLOWER_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const flower = getFlowerBySlug(slug);
  if (!flower) return { title: '未找到 · explore' };
  return { title: `${flower.nameZh} · 阅读 · explore` };
}

const INTERLUDE = [
  {
    src: '/images/reading/leaf-veins.webp',
    side: 'left',
    alt: '逆光下透亮的花瓣，脉络清晰',
    cap: '',
    lead: '在某个缱绻的午后，在某个潮湿的雨季，',
    rest: '在相逢的那一刻，在对视的那一瞬，我听到了人世间的词穷。',
  },
  {
    src: '/images/reading/dew-flower.webp',
    side: 'left',
    alt: '蓝灰色花瓣上的露珠与花蕊',
    cap: '',
    lead: '在某一个夜晚，我们坐在开满烟花的天幕下。',
    rest:
      '烟花如蝉，居高声远；烟花如昙，即绽即凋。流云散如星，烟花坠如雨。繁华之极，也虚妄之至。',
  },
  {
    src: '/images/reading/dark-rose.webp',
    side: 'full',
    alt: '暗调中的干玫瑰',
    cap: '',
    lead: '在某个深秋，落叶哀蝉，睹物思人。',
    rest:
      '虽此花非彼花，此城非彼城，却仍是美景良辰。虽风吹柳絮，花粉乱舞，却终是飘不到你那里。',
  },
];

export default async function ReadPage({ params }) {
  const { slug } = await params;
  const flower = getFlowerBySlug(slug);

  if (!flower) notFound();

  // 仅郁金香保留自己的翻页阅读器；其余主题先挂对应长文（见 lib/readEmbeds）
  if (slug !== 'tulip') {
    return (
      <>
        <HtmlEmbed {...getReadEmbed(slug)} />
        <ReadBackLinks />
      </>
    );
  }

  return (
    <main className={s.page} data-read-page>
      <ReadBackLinks />

      <header className={s.head}>
        <Reveal>
          <p className={s.kicker}>{flower.nameEn} · Reading</p>
        </Reveal>
        <Reveal delay={90}>
          <h1 className={s.title}>{ZINE.title}</h1>
        </Reveal>
        <Reveal delay={180}>
          <p className={s.titleEn}>{ZINE.titleEn}</p>
        </Reveal>
        <Reveal delay={260}>
          <p className={s.lede}>{ZINE.lede}</p>
        </Reveal>
      </header>

      <section className={s.interlude} aria-label="文中片段">
        {INTERLUDE.map((item, i) => (
          <div key={item.src + i} className={`${s.row} ${i % 2 === 1 ? s.flip : ''}`}>
            <Reveal className={s.figureCol}>
              <figure className={s.figure}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className={s.photo} src={item.src} alt={item.alt} />
                {item.cap ? <figcaption className={s.figcap}>{item.cap}</figcaption> : null}
              </figure>
            </Reveal>
            <Reveal delay={170} className={s.noteCol}>
              <p className={s.note}>
                <strong className={s.noteLead}>{item.lead}</strong>
                {item.rest}
              </p>
            </Reveal>
          </div>
        ))}
      </section>

      <div className={s.readerHead}>
        <h2 className={s.readerTitle}>翻开</h2>
        <p className={s.readerHint}>点击右侧翻页 · 拖拽纸边 · ← → 键</p>
      </div>

      <div className={s.bookWrap} id="book">
        <Reveal>
          <FlipBook />
        </Reveal>
      </div>

      <footer className={s.tail}>
        <Reveal>
          <p className={s.pull}>{ZINE.pull}</p>
        </Reveal>
        <Reveal delay={120}>
          <p className={s.pullEn}>{flower.quote}</p>
        </Reveal>
      </footer>
    </main>
  );
}
