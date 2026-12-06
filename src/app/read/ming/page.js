import HtmlEmbed from '@/components/read/HtmlEmbed';
import ReadBackLinks from '@/components/read/ReadBackLinks';
import { READ_EMBEDS } from '@/lib/readEmbeds';

/**
 * /read/ming —— 「命」的阅读页
 *
 * 内容是 public/ming/index.html（《宿命论》，自包含单文件），
 * 由 HtmlEmbed 整屏挂载，保留它自己的滚动渐显与视差逻辑。
 */

export const metadata = {
  title: '命 · 宿命论 · explore',
  description: '一篇关于命运、选择与人的思考。',
};

export default function MingReadPage() {
  return (
    <>
      <HtmlEmbed {...READ_EMBEDS.ming} />
      <ReadBackLinks />
    </>
  );
}
