'use client';

/**
 * 展示台操作指南
 *
 * 常驻在左上角，两件事：怎么转、怎么缩放。
 * `pointer-events: none` 不挡拖动；不自动消失、也不随操作消失。
 * 缩放那条按设备分文案：鼠标环境说「滚轮缩放」，触屏说「双指缩放」，两条不会同时出现。
 */
const ICON_ROTATE = (
  <>
    <path d="M3.6 8.6a4.6 4.6 0 1 1 1.4 2.5" />
    <path d="M2.7 4.9v3.3h3.3" />
    <circle cx="8" cy="8" r="1.1" />
  </>
);

const ICON_ZOOM = (
  <>
    <circle cx="6.9" cy="6.9" r="4.1" />
    <path d="M9.9 9.9 13.6 13.6" />
  </>
);

function Glyph({ children }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

export default function StageHint() {
  return (
    <div className="stage-hint" role="note">
      <span className="stage-hint-item">
        <Glyph>{ICON_ROTATE}</Glyph>
        <span className="stage-hint-label">拖动旋转</span>
      </span>

      <span className="stage-hint-item stage-hint-fine">
        <Glyph>{ICON_ZOOM}</Glyph>
        <span className="stage-hint-label">滚轮缩放</span>
      </span>

      <span className="stage-hint-item stage-hint-coarse">
        <Glyph>{ICON_ZOOM}</Glyph>
        <span className="stage-hint-label">双指缩放</span>
      </span>
    </div>
  );
}