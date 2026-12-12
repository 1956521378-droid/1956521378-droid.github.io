/**
 * 五种花卉的统一数据配置
 *
 * 页面、卡片、3DGS 展示页、阅读页全部从这里读，避免文案硬编码错配。
 * 固定文案（中文名 / 英文名 / 引言）来自设计稿，不得修改、替换或重新创作。
 *
 * 字段：
 * - slug        路由标识，/flower/<slug> 与 /read/<slug> 共用
 * - nameZh      中文名称
 * - nameEn      英文名称（副标题）
 * - quote       中文引言（固定文案）
 * - image       首页图片路径（素材到位后替换，当前为占位路径）
 * - model       3DGS 模型路径（SHARP 输出的 Gaussian PLY，第二阶段接入）
 * - accent      占位配色，仅用于第一阶段占位块，正式视觉阶段会被图片替换
 */
export const FLOWERS = [
  {
    slug: 'lily-of-the-valley',
    nameZh: '铃兰',
    nameEn: 'Lily of the Valley',
    quote: '生于自然，归于本真。',
    image: '/images/lily-of-the-valley.jpg',
    model: '/models/lily-of-the-valley.bin',
    backdrop: '/backdrops/lily-of-the-valley.jpg',
    // .ply 实测取景距离 0.6514 会让垂铃显得偏小，这里压到 0.45 让花体占满右侧画幅
    framing: { distance: 0.22, offset: { y: 0.1 } },
    accent: '#E7E9D8',
  },
  {
    slug: 'sakura',
    nameZh: '樱花',
    nameEn: 'Sakura',
    quote: '花开有时，命定有期。',
    image: '/images/sakura.jpg',
    model: '/models/sakura.bin',
    backdrop: '/backdrops/sakura.jpg',
    framing: { distance: 0.65 },
    accent: '#D9C9C2',
  },
  {
    slug: 'iris',
    nameZh: '鸢尾',
    nameEn: 'Iris',
    quote: '言有所尽，意有所遗。',
    image: '/images/iris.jpg',
    model: '/models/iris.bin',
    framing: { distance: 0.195 },
    backdrop: '/backdrops/iris.jpg',
    accent: '#D1D9B7',
  },
  {
    slug: 'tulip',
    nameZh: '郁金香',
    nameEn: 'Tulip',
    quote: '欲以困己，爱以丰盈。',
    image: '/images/tulip.jpg',
    model: '/models/tulip.bin',
    framing: { distance: 0.25 },
    // 和其余四页一致：不做可视角限制，可以一路转到背面
    backdrop: '/backdrops/tulip.jpg',
    accent: '#ABBB78',
  },
  {
    slug: 'camellia',
    nameZh: '山茶',
    nameEn: 'Camellia',
    quote: '层层观心，步步知己。',
    image: '/images/camellia.jpg',
    model: '/models/camellia.bin',
    // 正面单视角重建：0.1626 太近，绕到侧后方会贴进花体，看起来像"转不动"；退到 0.30 留出环绕半径
    framing: { distance: 0.2, offset: { x: 0.05 } },
    orbit: { azimuth: Math.PI, polar: Math.PI / 2 },
    backdrop: '/backdrops/camellia.jpg',
    accent: '#F6F9F8',
  },
];

/** 首页五张图的排列顺序：铃兰、郁金香、樱花、鸢尾、山茶（按用户要求把后两张互换） */
export const HOME_ORDER = ['lily-of-the-valley', 'tulip', 'sakura', 'iris', 'camellia'];

/** 首页按固定顺序取花 */
export const HOME_FLOWERS = HOME_ORDER.map((slug) => FLOWERS.find((f) => f.slug === slug)).filter(Boolean);

/** 所有合法 slug，用于 generateStaticParams 与 404 判定 */
export const FLOWER_SLUGS = FLOWERS.map((f) => f.slug);

/** 按 slug 取花，未命中返回 null（由页面决定是否 notFound()） */
export function getFlowerBySlug(slug) {
  return FLOWERS.find((f) => f.slug === slug) ?? null;
}
