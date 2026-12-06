/**
 * 各主题阅读页对应的长文
 *
 * 每篇长文都是 public/ 下的一个自包含 HTML（一个目录一份 index.html），
 * 由 components/read/HtmlEmbed 整屏嵌入。新增一篇：把文件放进 public/<dir>/index.html，
 * 再在这里加一条即可；没写进这张表的 slug 会退回 DEFAULT_READ_EMBED。
 */
export const READ_EMBEDS = {
  // 「命」——《宿命论》
  ming: { src: '/ming/index.html', title: '宿命论 · 阅读' },
  // 山茶 ——《飞龙与亢龙 · 心2》
  camellia: { src: '/xin2/index.html', title: '飞龙与亢龙 · 阅读' },
  // 鸢尾 ——《世界是连续的，语言是离散的》（寻找那个最接近真实的词）
  iris: { src: '/iris/index.html', title: '世界是连续的，语言是离散的 · 阅读' },
  // 铃兰 ——《天地之间 · 山水与生命》
  'lily-of-the-valley': { src: '/tiandi/index.html', title: '天地之间 · 阅读' },
};

export const DEFAULT_READ_EMBED = READ_EMBEDS.ming;

/** 按 slug 取长文，未配置则退回默认那篇 */
export function getReadEmbed(slug) {
  return READ_EMBEDS[slug] ?? DEFAULT_READ_EMBED;
}
