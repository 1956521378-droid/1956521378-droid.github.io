/**
 * 主题阅读页数据
 *
 * 文章正文、配图与排版顺序尚未提供，因此这里先把结构留空：
 * - blocks 为空数组时，阅读页只渲染「返回首页」与占位提示
 * - 真实素材到位后按顺序往里加 block，page.js 不需要改路由逻辑
 *
 * block 约定（第四阶段按实际素材细化）：
 * { type: 'text',  html: '<p>…</p>' }
 * { type: 'image', src: '/images/…', alt: '…', ratio: '3/4' | '1/1' | … }
 */
export const READINGS = {
  'lily-of-the-valley': { blocks: [] },
  sakura: { blocks: [] },
  iris: { blocks: [] },
  tulip: { blocks: [] },
  camellia: { blocks: [] },
};

/** 按 slug 取阅读内容，未命中返回 null */
export function getReadingBySlug(slug) {
  return READINGS[slug] ?? null;
}
