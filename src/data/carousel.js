// 15 张图分三轮，五张卡片每轮各取一张，同步切换：
//   第一轮：1 2 3 4 5
//   第二轮：6 7 8 9 10
//   第三轮：11 12 13 14 15
const img = (n, alt, extra) => ({
  src: `/images/carousel3/${n}.webp`,
  alt,
  ...extra,
});

export const CARDS = [
  {
    slug: 'col-1',
    flower: 'lily-of-the-valley',
    title: '铃兰清歌',
    eyebrow: 'FLOWER STUDY · 01—03',
    caption: '铃兰清歌',
    images: [
      img(1, '浅蓝背景上的铃兰花'),
      img(6, '铃兰与绿叶'),
      // 原图 11.webp 是横幅（1000×667），塞进 1:3.5 的竖条里 cover 只能留住中间一小截，
      // 整枝铃兰会被裁断。这张改用 11-card.webp：以 11.webp 裁出竖幅，
      // 上下用同图虚化铺满并羽化，等于把整株花完整放进了竖条。
      img('11-card', '绿意中的铃兰'),
    ],
  },
  {
    slug: 'col-2',
    flower: 'tulip',
    title: '春日郁金香',
    eyebrow: 'FLOWER STUDY · 01—03',
    caption: '春日郁金香',
    images: [img(2, '粉色花枝与花苞'), img(7, '黄绿背景上的粉色郁金香'), img(12, '紫色郁金香特写')],
  },
  {
    slug: 'col-3',
    flower: 'sakura',
    title: '樱色时节',
    eyebrow: 'FLOWER STUDY · 01—03',
    caption: '樱色时节',
    images: [img(3, '浅橙背景上的粉色兰花'), img(8, '粉色兰花特写'), img(13, '蓝天下的一枝樱')],
  },
  {
    slug: 'col-4',
    flower: 'iris',
    title: '紫色鸢尾',
    eyebrow: 'FLOWER STUDY · 01—03',
    caption: '紫色鸢尾',
    images: [img(4, '花瓣拼成的紫色鸢尾'), img(9, '浅粉背景上的一枝鸢尾'), img(14, '雨后的紫红色郁金香')],
  },
  {
    slug: 'col-5',
    flower: 'camellia',
    title: '春日花笺',
    eyebrow: 'FLOWER STUDY · 01—03',
    caption: '春日花笺',
    images: [img(5, '花瓣拼成的粉色山茶'), img(10, '纸面上的粉色山茶'), img(15, '蓝天背景下的山茶特写')],
  },
];

export const CARD_BY_FLOWER = Object.fromEntries(
  CARDS.filter((c) => c.flower).map((c) => [c.flower, c]),
);
