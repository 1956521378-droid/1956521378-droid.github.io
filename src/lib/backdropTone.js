/**
 * 探文章页那一层底是深是浅，好决定「返回首页」用墨字还是纸白字。
 *
 * 阅读页整屏嵌的是 public/ 下自包含的 HTML（同源 iframe），顶上是整幅照片，
 * 角落里的按键必须跟着底色换墨色：浅纸上用墨、深照片上用纸白，否则要么
 * 字陷进照片，要么得给按键糊一块底板——那样就不是书页的语气了。
 *
 * 取样路径（越靠前越准）：
 *   1. 落点上/附近的 <img>，按 cover 比例反解出「这一点」在原图上的位置，
 *      只取那一小块算平均色——整图平均会把深色星空的亮星压掉、把浅色纸面
 *      的暗角吃掉，落到字上就偏了；
 *   2. 该元素（含 ::before）或者祖先上的 background-image，同样反解后取样；
 *   3. 都没有，就退回去读落点那层自己的 background-color。
 * 全拿不到就回 'unknown'，交给 CSS 里那一缕同向微光兜底。
 */

const cache = new Map();

const loadImage = (url) => {
  if (!url) return Promise.resolve(null);
  if (cache.has(url)) return cache.get(url);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  cache.set(url, p);
  return p;
};

const urlFromBackground = (bg) => {
  if (!bg || bg === 'none') return null;
  const m = /url\((['"]?)(.*?)\1\)/.exec(bg);
  return m ? m[2] : null;
};

/** sRGB 相对亮度（WCAG） */
const luminance = (r, g, b) => {
  const lin = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};

/** 取图中一小块的平均色（返回 [r,g,b,a]） */
const averageOf = (img, sx, sy, size) => {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 12;
    canvas.height = 12;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const s = Math.max(8, Math.round(size));
    const x0 = Math.min(Math.max(sx - s / 2, 0), Math.max(0, img.naturalWidth - s));
    const y0 = Math.min(Math.max(sy - s / 2, 0), Math.max(0, img.naturalHeight - s));
    ctx.drawImage(img, x0, y0, s, s, 0, 0, 12, 12);
    const { data } = ctx.getImageData(0, 0, 12, 12);
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 8) continue;
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      n += 1;
    }
    if (!n) return null;
    return [r / n, g / n, b / n, 1];
  } catch {
    return null;
  }
};

/** cover 摆放：把视口里的一点反解回原图坐标 */
const sourcePoint = (rect, natural, point) => {
  const scale = Math.max(rect.width / natural.w, rect.height / natural.h) || 1;
  const offX = rect.left + (rect.width - natural.w * scale) / 2;
  const offY = rect.top + (rect.height - natural.h * scale) / 2;
  return { x: (point.x - offX) / scale, y: (point.y - offY) / scale };
};

const inside = (rect, point) =>
  point.x >= rect.left - 1 &&
  point.x <= rect.right + 1 &&
  point.y >= rect.top - 1 &&
  point.y <= rect.bottom + 1;

/* ---------------------------------------------------------------------------
   纯 CSS 渐变底（没有照片）也要能判：宿命论那页的整屏 hero 就是四五层渐变叠出来的。
   办法是把每层渐变按「取样点在这层上的位置」算出一个颜色，再从最底层往上叠。
   线性渐变按角度投影，径向/锥形退化成各停靠色按 alpha 加权，够用就好。
   --------------------------------------------------------------------------- */

const NAMED = {
  transparent: [0, 0, 0, 0],
  white: [255, 255, 255, 1],
  black: [0, 0, 0, 1],
};

const parseColor = (token) => {
  if (!token) return null;
  const t = token.trim().toLowerCase();
  if (NAMED[t]) return NAMED[t];

  const rgb = /^rgba?\(([^)]+)\)$/.exec(t);
  if (rgb) {
    const parts = rgb[1].split(/[,/\s]+/).filter(Boolean);
    const num = (v, max) =>
      v.endsWith('%') ? (parseFloat(v) / 100) * max : parseFloat(v);
    const r = num(parts[0], 255);
    const g = num(parts[1], 255);
    const b = num(parts[2], 255);
    const a = parts[3] === undefined ? 1 : num(parts[3], 1);
    if ([r, g, b].some((v) => Number.isNaN(v))) return null;
    return [r, g, b, Number.isNaN(a) ? 1 : a];
  }

  const hex = /^#([0-9a-f]{3,8})$/.exec(t);
  if (hex) {
    const h = hex[1];
    const pick = (i, len) => parseInt(h.slice(i, i + len).padEnd(len, h[i]), 16);
    if (h.length === 3 || h.length === 4) {
      return [pick(0, 1), pick(1, 1), pick(2, 1), h.length === 4 ? pick(3, 1) / 255 : 1];
    }
    if (h.length === 6 || h.length === 8) {
      return [pick(0, 2), pick(2, 2), pick(4, 2), h.length === 8 ? pick(6, 2) / 255 : 1];
    }
  }
  return null;
};

/** 顶层逗号切分（跳过括号内的逗号） */
const splitTop = (src, sep = ',') => {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const ch of src) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (ch === sep && depth === 0) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur);
  return out.map((s) => s.trim()).filter(Boolean);
};

const parseStops = (tokens) => {
  const stops = [];
  tokens.forEach((tok) => {
    const m = /^(.+?)(?:\s+(-?[\d.]+)(%|px|deg|turn)?)?$/.exec(tok.trim());
    if (!m) return;
    const color = parseColor(m[1].trim());
    if (!color) return;
    let pos = null;
    if (m[2] !== undefined) {
      const v = parseFloat(m[2]);
      if (m[3] === '%') pos = v / 100;
      else if (m[3] === 'px') pos = v / 100; // 粗略值，这类底几乎不用 px
      else pos = v;
    }
    stops.push({ color, pos });
  });
  if (!stops.length) return null;
  // 补位置：首尾 0/1，中间均分，再夹到单调
  if (stops[0].pos === null) stops[0].pos = 0;
  if (stops[stops.length - 1].pos === null) stops[stops.length - 1].pos = 1;
  for (let i = 0; i < stops.length; i += 1) {
    if (stops[i].pos === null) {
      let j = i;
      while (j < stops.length && stops[j].pos === null) j += 1;
      const from = stops[i - 1].pos;
      const to = stops[j].pos;
      for (let k = i; k < j; k += 1) {
        stops[k].pos = from + ((to - from) * (k - i + 1)) / (j - i + 1);
      }
      i = j - 1;
    }
  }
  return stops;
};

const lerpStops = (stops, t) => {
  const x = Math.min(1, Math.max(0, t));
  if (x <= stops[0].pos) return stops[0].color;
  for (let i = 1; i < stops.length; i += 1) {
    if (x <= stops[i].pos) {
      const a = stops[i - 1];
      const b = stops[i];
      const span = b.pos - a.pos || 1;
      const k = (x - a.pos) / span;
      return a.color.map((v, j) => v + (b.color[j] - v) * k);
    }
  }
  return stops[stops.length - 1].color;
};

const angleOf = (token) => {
  const t = token.trim().toLowerCase();
  const deg = /(-?[\d.]+)deg$/.exec(t);
  if (deg) return parseFloat(deg[1]);
  const turn = /(-?[\d.]+)turn$/.exec(t);
  if (turn) return parseFloat(turn[1]) * 360;
  const rad = /(-?[\d.]+)rad$/.exec(t);
  if (rad) return (parseFloat(rad[1]) * 180) / Math.PI;
  if (t.startsWith('to ')) {
    const dir = t.slice(3).trim();
    const map = {
      top: 0,
      right: 90,
      bottom: 180,
      left: 270,
      'top right': 45,
      'right top': 45,
      'bottom right': 135,
      'right bottom': 135,
      'bottom left': 225,
      'left bottom': 225,
      'top left': 315,
      'left top': 315,
    };
    return map[dir] ?? null;
  }
  return null;
};

/** 一层渐变在 (u,v) 上的颜色；u、v 是取样点在元素内的比例 */
const layerColor = (layer, u, v, w, h) => {
  const m = /^(linear|radial|conic)-gradient\((.*)\)$/is.exec(layer.trim());
  if (!m) return null;
  const kind = m[1];
  const tokens = splitTop(m[2]);
  if (!tokens.length) return null;

  let angle = null;
  let start = 0;
  if (kind === 'linear') {
    angle = angleOf(tokens[0]);
    if (angle !== null) start = 1;
    else angle = 180;
  } else {
    start = angleOf(tokens[0]) !== null || tokens[0].startsWith('at ') ? 1 : 0;
  }

  const stops = parseStops(tokens.slice(start));
  if (!stops) return null;

  if (kind !== 'linear') {
    // 径向/锥形：按 alpha 加权取平均，作为这一层的代表色
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;
    stops.forEach(({ color }) => {
      r += color[0] * color[3];
      g += color[1] * color[3];
      b += color[2] * color[3];
      a += color[3];
    });
    if (!a) return [0, 0, 0, 0];
    return [r / a, g / a, b / a, a / stops.length];
  }

  const rad = (angle * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  const lineLen = Math.abs(w * dx) + Math.abs(h * dy) || 1;
  const t = (((u - 0.5) * w * dx + (v - 0.5) * h * dy) / lineLen) + 0.5;
  return lerpStops(stops, t);
};

const over = (top, bottom) => {
  const a = top[3] + bottom[3] * (1 - top[3]);
  // 两层都全透明：结果还是「什么都没有」，不能变成一块黑
  if (a <= 0) return [0, 0, 0, 0];
  return [
    (top[0] * top[3] + bottom[0] * bottom[3] * (1 - top[3])) / a,
    (top[1] * top[3] + bottom[1] * bottom[3] * (1 - top[3])) / a,
    (top[2] * top[3] + bottom[2] * bottom[3] * (1 - top[3])) / a,
    a,
  ];
};

/** 整张 background-image 栈在这一点上的颜色 */
const backdropColor = (bg, baseColor, u, v, w, h) => {
  const layers = splitTop(bg || 'none');
  let acc = baseColor || [0, 0, 0, 0];
  let touched = !!baseColor;
  for (let i = layers.length - 1; i >= 0; i -= 1) {
    const color = layerColor(layers[i], u, v, w, h);
    if (!color) continue;
    touched = true;
    acc = over(color, acc);
  }
  return touched ? acc : null;
};

/**
 * 背景里的照片层（`background-image: url(...)`）：很多文章页顶的照片不是 <img>，
 * 而是 CSS 背景（爱丽丝那页就是 `linear-gradient(蒙层), url(照片)`）。
 * 按 background-size / background-position 反解到原图，再取字底下那一小块。
 */
const bgImageColor = async (url, rect, point, sizeToken, posToken) => {
  const img = await loadImage(url);
  if (!img || !img.naturalWidth) return null;
  const nw = img.naturalWidth;
  const nh = img.naturalHeight;
  const rw = rect.width || 1;
  const rh = rect.height || 1;
  const size = (sizeToken || 'auto').trim();
  let scale;
  if (size === 'cover' || size.endsWith('% cover')) scale = Math.max(rw / nw, rh / nh);
  else if (size === 'contain') scale = Math.min(rw / nw, rh / nh);
  else {
    const one = /^([\d.]+)px(?:\s+([\d.]+)px)?$/.exec(size);
    if (one) scale = Number(one[1]) / nw;
    else scale = 1;
  }
  if (!Number.isFinite(scale) || scale <= 0) scale = 1;

  const dw = nw * scale;
  const dh = nh * scale;
  const pos = (posToken || '50% 50%').trim().split(/\s+/);
  const pct = (token, fallback) => {
    if (!token) return fallback;
    if (token.endsWith('%')) return Number.parseFloat(token) / 100;
    if (token === 'left' || token === 'top') return 0;
    if (token === 'center') return 0.5;
    if (token === 'right' || token === 'bottom') return 1;
    return fallback;
  };
  const offX = rect.left + (rw - dw) * pct(pos[0], 0.5);
  const offY = rect.top + (rh - dh) * pct(pos[1], 0.5);

  const sx = (point.x - offX) / scale;
  const sy = (point.y - offY) / scale;
  if (sx < 0 || sy < 0 || sx > nw || sy > nh) return null;

  const patch = Math.min(nw, nh, Math.max(18, 190 / scale));
  return averageOf(img, sx, sy, patch);
};

/** 一层元素的"底色 + 渐变 + 背景照片"在这个点上的合成色 */
const paintOf = async (cs, rect, u, v, point) => {
  const layers = splitTop(cs.backgroundImage || 'none');
  const sizes = splitTop(cs.backgroundSize || 'auto');
  const positions = splitTop(cs.backgroundPosition || '50% 50%');
  let acc = parseColor(cs.backgroundColor) || [0, 0, 0, 0];
  for (let i = layers.length - 1; i >= 0; i -= 1) {
    const layer = layers[i];
    const url = urlFromBackground(layer);
    if (url) {
      const color = await bgImageColor(url, rect, point, sizes[i], positions[i]);
      if (color) acc = over(color, acc);
      continue;
    }
    const color = layerColor(layer, u, v, rect.width, rect.height);
    if (color) acc = over(color, acc);
  }
  return acc;
};

/**
 * ::before / ::after 盖在元素上的那层膜（文章照片常靠它压暗）。
 * 伪元素不会出现在 elementsFromPoint 里，只能单独读一遍样式；
 * 拿不到尺寸，就按「贴在元素上」算，position 不是覆盖式的一律不认。
 */
const pseudoLayer = (win, el, which, u, v, w, h) => {
  let cs;
  try {
    cs = win.getComputedStyle(el, which);
  } catch {
    return null;
  }
  if (!cs || cs.content === 'none' || cs.display === 'none') return null;
  if (!/^(absolute|fixed|relative|sticky)$/.test(cs.position)) return null;
  const color = backdropColor(cs.backgroundImage, parseColor(cs.backgroundColor), u, v, w, h);
  if (!color || color[3] <= 0.02) return null;
  const own = Number.parseFloat(cs.opacity);
  const a = color[3] * (Number.isFinite(own) ? own : 1);
  return a <= 0.02 ? null : [color[0], color[1], color[2], a];
};


/**
 * 探一点上的底色。
 *
 * 按「落点上真正叠了什么」来算：elementsFromPoint 给的是绘制顺序（最上面那个在前），
 * 从下往上把每一层的背景色 / 渐变 / 照片叠起来，某一层已经不透光就停手——
 * 再往下叠也看不见了。这样文末那条深色页脚压住大图时，取到的是页脚的墨色，
 * 而不是底下那张亮照片。
 *
 * @param {HTMLIFrameElement|null} frame 文章页 iframe（可为空：无 iframe 的阅读页）
 * @param {{x:number,y:number}} point 采样点（iframe 内视口坐标）
 * @returns {Promise<'dark'|'light'|'unknown'>}
 */
export async function probeBackdropTone(frame, point) {
  const win = frame && frame.contentWindow;
  const doc = win && win.document;
  if (!doc) return 'unknown';

  let stack = null;
  try {
    stack = doc.elementsFromPoint(point.x, point.y);
  } catch {
    return 'unknown';
  }
  if (!stack || !stack.length) return 'unknown';

  const colorOf = (rect, el) => ({
    u: (point.x - rect.left) / (rect.width || 1),
    v: (point.y - rect.top) / (rect.height || 1),
  });

  /** 元素里压在这一点上的照片（contain 的不用算，它没盖住字） */
  const imageLayer = async (el, rect) => {
    let best = null;
    const consider = (img) => {
      if (!img || !img.currentSrc || !img.naturalWidth) return;
      const r = img.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) return;
      if (!inside(r, point)) return;
      const area = r.width * r.height;
      if (!best || area > best.area) best = { img, rect: r, area };
    };
    if (el.tagName === 'IMG') consider(el);
    el.querySelectorAll('img').forEach(consider);
    if (!best) return null;
    const natural = { w: best.img.naturalWidth, h: best.img.naturalHeight };
    const src = sourcePoint(best.rect, natural, point);
    // 只取字底下那一小块：整张缩略图求平均会把远处的高光一起算进来，
    // 照片左上角明明是暗的，也会被「平均」成浅底
    const ratio =
      Math.max(best.rect.width / natural.w, best.rect.height / natural.h) || 1;
    const patch = Math.min(natural.w, natural.h, Math.max(18, 190 / ratio));
    return averageOf(best.img, src.x, src.y, patch);
  };

  let acc = [0, 0, 0, 0];

  // elementsFromPoint 是「最上面 → 最下面」：累积出上面那一坨，再往下垫；
  // 上面已经不透了就不用再往下看了
  for (let i = 0; i < stack.length; i += 1) {
    const el = stack[i];
    if (!el || el === doc.documentElement) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1 || !inside(rect, point)) continue;

    const cs = win.getComputedStyle(el);
    const { u, v } = colorOf(rect, el);

    // 这一层自己的背景（底色 / 渐变 / CSS 背景照片）在下，它体内的 <img> 在上
    const bg = (await paintOf(cs, rect, u, v, point)) || [0, 0, 0, 0];
    const img = await imageLayer(el, rect);
    let paint = img ? over(img, bg) : bg;
    // 压在照片上的那层膜（多半是伪元素）：照片之上、文字之下
    const before = pseudoLayer(win, el, '::before', u, v, rect.width, rect.height);
    const after = pseudoLayer(win, el, '::after', u, v, rect.width, rect.height);
    if (before) paint = over(before, paint);
    if (after) paint = over(after, paint);

    acc = over(acc, paint);
    if (acc[3] > 0.96) break;
  }

  // 一路都半透明，剩下的就是画布底色（浏览器默认白）：
  // 这种情况必须给个确定答案，留着上一次的判定反而会在纸面上留下白字
  const ground = over(acc, [255, 255, 255, 1]);
  // 0.26 是「墨 #403c34」与「纸白 #f4f1e8」对比度相等的那一点：
  // 比它亮就落墨，比它暗就落纸白，两边都不会掉到 3:1 以下太多
  return luminance(ground[0], ground[1], ground[2]) < 0.26 ? 'dark' : 'light';
}

