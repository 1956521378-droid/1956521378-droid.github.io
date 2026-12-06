/**
 * 路由拼接集中在这里，页面里不写死字符串。
 * slug 一律来自 src/data/flowers.js，保证 /flower/<slug> 与 /read/<slug> 永远同源。
 */
export const ROUTES = {
  home: '/',
  flower: (slug) => `/flower/${slug}`,
  read: (slug) => `/read/${slug}`,
};
