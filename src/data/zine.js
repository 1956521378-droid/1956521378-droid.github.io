/**
 * 《爱》zine 数据
 *
 * 每一张图就是「打开的一整张纸」——左右两个版面并排，
 * 所以一个 leaf 等于一个跨页，翻页 = 翻一张纸。
 * 12 张纸 = 12 个跨页，按阅读顺序排列。
 */

export const ZINE = {
  title: '爱',
  titleEn: 'A I   ·   A   B O O K   O F   T E N D E R N E S S',
  lede: '无知的我们，来不及思索选择，便自混沌坠入尘世。',
  pull: '爱，是我们与人、与世界相处的方式。',
};

/** 每一张纸是一整张跨页（3300×2550，比例 1.294） */
export const LEAVES = [
  { n: 1, label: '封面' },
  { n: 2, label: '题记' },
  { n: 3, label: 'Ⅰ 混沌入世' },
  { n: 4, label: 'Ⅱ　所谓极大' },
  { n: 5, label: '' },
  { n: 6, label: '' },
  { n: 8, label: 'Ⅳ　爱的形状' },
  { n: 9, label: '' },
  { n: 11, label: '' },
  { n: 12, label: '' },
  { n: 13, label: '尾章' },
].map((p) => ({
  ...p,
  src: `/images/zine/p${String(p.n).padStart(2, '0')}.webp`,
}));
