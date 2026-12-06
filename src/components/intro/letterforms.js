/**
 * 开场字体 EXPIORE 的矢量骨架
 *
 * 为什么不用现成字体：开场的核心是「每个字母、每一段笔画都能单独动」。
 * 直接排版文字只能整词位移，做不出 PIXEL 那种笔画分离／错位／线框重组的质感，
 * 所以这里用几何无衬线的构造方式手写每一个字母，并把它们拆成独立笔画：
 *
 * - 行高 100（y = 0 顶线，y = 100 基线），笔画厚度 15，属于偏重的 grotesque 比例；
 * - E / X / P / I / O / R / E 各自是 <g>，内部再由若干 <path>（笔画）组成；
 * - 实心与描边共用同一批 path：实心时用 fill，线框时把 fill 收起、让 stroke 显形，
 *   于是「实心 → 线框」不需要两套图形，也就不会在变形中途对不上；
 * - 所有坐标都是 0–100 的抽象单位，实际尺寸交给 CSS 的 width 决定（见 globals.css）。
 */

/** 大写高度（SVG 用户单位） */
export const LETTER_HEIGHT = 100;

/** 字间距：几何无衬线要紧凑，但不能粘在一起 */
const TRACKING = 6;

/** 笔画厚度，用于校对各部位的宽度 */
const STEM = 15;

const rect = (x, y, w, h) => `M${x} ${y}H${x + w}V${y + h}H${x}Z`;

/**
 * P / R 共用的「碗」：外轮廓右上、右下为圆角，内部挖空成字怀。
 * 单条 path + evenodd，线框化时内外两条轮廓一起被描出来，不会被拆成三条杠。
 */
const BOWL = {
  d:
    'M0 0H41A17 17 0 0 1 58 17V40A17 17 0 0 1 41 57H0Z ' +
    'M15 15H38A5 5 0 0 1 43 20V37A5 5 0 0 1 38 42H15Z',
  evenOdd: true,
};

const GLYPHS = {
  E: {
    width: 62,
    parts: [
      rect(0, 0, STEM, LETTER_HEIGHT), // 竖干
      rect(0, 0, 62, STEM), // 上横
      rect(0, 42.5, 46, STEM), // 中横（略短）
      rect(0, 85, 62, STEM), // 下横
    ],
  },
  X: {
    width: 66,
    parts: [
      'M0 0H17L66 100H49Z', // 左上 → 右下
      'M66 0H49L0 100H17Z', // 右上 → 左下
    ],
  },
  P: {
    width: 58,
    parts: [rect(0, 0, STEM, LETTER_HEIGHT), BOWL],
  },
  I: {
    width: 16,
    parts: [rect(0, 0, 16, LETTER_HEIGHT)],
  },
  O: {
    width: 76,
    parts: [
      // 外椭圆 + 内椭圆，evenodd 挖空成环
      {
        d:
          'M38 0A38 50 0 1 1 38 100A38 50 0 1 1 38 0Z ' +
          'M38 15A23 35 0 1 1 38 85A23 35 0 1 1 38 15Z',
        evenOdd: true,
      },
    ],
  },
  R: {
    width: 68,
    parts: [
      rect(0, 0, STEM, LETTER_HEIGHT),
      BOWL,
      'M26 57H43L68 100H50Z', // 右腿
    ],
  },
};

/** 词序：严格 EXPIORE，不做任何拼写校正 */
const WORD = ['E', 'X', 'P', 'I', 'O', 'R', 'E'];

const TOTAL_WIDTH =
  WORD.reduce((sum, char) => sum + GLYPHS[char].width, 0) + TRACKING * (WORD.length - 1);

export const VIEWBOX = { width: TOTAL_WIDTH, height: LETTER_HEIGHT };

/** 组装成可直接渲染的字母表：每个字母带自己的 x 偏移与已经拍平的笔画数组 */
export const LETTERS = (() => {
  let cursor = 0;
  let seed = 0;

  return WORD.map((char, letterIndex) => {
    const glyph = GLYPHS[char];
    const letter = {
      char,
      index: letterIndex,
      x: cursor,
      width: glyph.width,
      parts: glyph.parts.map((part, partIndex) => {
        const shape = typeof part === 'string' ? { d: part } : part;
        return {
          key: `${letterIndex}-${partIndex}`,
          seed: seed++,
          d: shape.d,
          evenOdd: Boolean(shape.evenOdd),
        };
      }),
    };

    cursor += glyph.width + TRACKING;
    return letter;
  });
})();
