import { notFound } from 'next/navigation';
import { FLOWER_SLUGS, getFlowerBySlug } from '@/data/flowers';
import { ROUTES } from '@/lib/routes';
import TransitionLink from '@/components/transitions/TransitionLink';
import GaussianSplatStage from '@/components/flower/GaussianSplatStage';
import StageHint from '@/components/flower/StageHint';

/**
 * /flower/[slug] —— 花卉 3DGS 展示页
 *
 * 布局：铺满 100vw × 100svh 的两层。下层是铺满整屏的 3DGS 舞台（含「阅读」按钮），
 * 上层是浮在左侧的一条文字竖栏（宽度 min(34vw, 520px) + 纸白光晕）。
 * 文字不压在花上——相机用 view offset 把主体推到竖栏右侧那片空场（见 GaussianSplatStage），
 * 竖屏则改成文字压在底部的渐隐带上、主体收到上半屏。
 * 左侧严格只有中文名、英文副标题、中文引言三样，全部来自 src/data/flowers.js。
 * 右侧严格只有 3DGS 模型与「阅读」按钮。
 *
 * 入场动效按设计规范分四层错时：整体淡入（layout 的 PageTransition）→ 左侧文字
 * → 英文副标题（delay）→ 引言（delay），右侧展示台稍后淡入；模型本体在加载成功后
 * 由 .splat-canvas.is-ready 单独淡入。全部走 CSS，prefers-reduced-motion 下归零。
 */
export function generateStaticParams() {
  return FLOWER_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const flower = getFlowerBySlug(slug);
  if (!flower) return { title: '未找到 · explore' };
  return { title: `${flower.nameZh} · explore`, description: `${flower.nameEn}　${flower.quote}` };
}

export default async function FlowerPage({ params }) {
  // Next.js 16：params 是 Promise
  const { slug } = await params;
  const flower = getFlowerBySlug(slug);
  if (!flower) notFound();

  return (
    // --flower-tint 挂在整页上：底色是一整张连续的渐变，左右两栏共用，分界处不再有颜色台阶
    <main className="flower-page" style={{ '--flower-tint': flower.accent }}>
      <section className="flower-copy">
        <h1 className="flower-name-zh enter enter-1">{flower.nameZh}</h1>
        <p className="flower-name-en enter enter-2">{flower.nameEn}</p>
        <p className="flower-quote enter enter-3">{flower.quote}</p>
      </section>

      <section
        className="flower-stage enter enter-4"
        style={{
          '--backdrop': `url(${flower.backdrop})`,
        }}
      >
        <GaussianSplatStage flower={flower} />

        <StageHint />

        <TransitionLink href={ROUTES.read(flower.slug)} className="read-button">
          阅读
        </TransitionLink>
      </section>
    </main>
  );
}
