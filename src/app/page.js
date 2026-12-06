import { HOME_FLOWERS } from '@/data/flowers';
import { ROUTES } from '@/lib/routes';
import TransitionLink from '@/components/transitions/TransitionLink';
import HomeReflection from '@/components/home/HomeReflection';
import HomeLanding from '@/components/home/HomeLanding';
import IntroAnimation from '@/components/intro/IntroAnimation';
import CarouselCard from '@/components/read/CarouselCard';
import { CARD_BY_FLOWER } from '@/data/carousel';

/**
 * 首页
 *
 * 内容自上而下：英文标题 explore → 两段固定引言 → 五张花卉图 → 感想输入区。
 * 图片不显示编号、名称、说明或按钮，整块图片即链接，点击进入对应 /flower/<slug>。
 * 感想输入区已统一成阅读页那张纸质叠层卡片（ReflectionCard），
 * 旧的「留下你的思考」简约表单（ThoughtForm）已移除，全站只保留这一套感想区。
 *
 * 开场动画只加在这一层：IntroAnimation 是一层全屏覆盖，首页本身的结构、文案、图片
 * 都没有改动；它播完就自行卸载，并把 opacity 交还给首页。
 */
export default function Home() {
  return (
    <>
      <IntroAnimation />
      <HomeLanding />

      <main className="home">
        <h1 className="home-title enter">explore</h1>

        <div className="home-lines enter enter-2">
          <p>
            沉浮于世，我们追逐奔跑，
            <br />
            却忘记了欣赏花怎么开，水怎么流。
          </p>
          <p>现在，选择一个你感兴趣的话题，开始探索吧。</p>
        </div>

        <nav className="flower-grid" aria-label="花卉">
          {HOME_FLOWERS.map((flower, index) => {
            const card = CARD_BY_FLOWER[flower.slug];
            return (
              <TransitionLink
                key={flower.slug}
                href={ROUTES.flower(flower.slug)}
                className={`flower-tile enter enter-f${index + 1}`}
                aria-label={flower.nameZh}
              >
                {card ? (
                  <CarouselCard card={card} compact />
                ) : (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    className="flower-tile-img"
                    src={flower.image}
                    alt={flower.nameZh}
                    loading="eager"
                    decoding="async"
                  />
                )}
              </TransitionLink>
            );
          })}
        </nav>
      </main>

      {/* 感想区 + 全屏结语：单独占下一屏，不挤压首屏的卡片区 */}
      <HomeReflection />
    </>
  );
}

