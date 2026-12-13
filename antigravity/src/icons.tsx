import type { CSSProperties } from 'react';

export interface ChurchIconDef {
  id: string;
  name: string;
  viewBox: string;
  render: (color: string) => JSX.Element;
}

/** 주보 디자인에 바로 배치해서 색상을 바꿀 수 있는 벡터 장식 요소 */
export const CHURCH_ICONS: ChurchIconDef[] = [
  {
    id: 'cross-thin',
    name: '심플 십자가',
    viewBox: '0 0 64 64',
    render: (c) => (
      <g fill="none" stroke={c} strokeWidth="3.2" strokeLinecap="round">
        <line x1="32" y1="6" x2="32" y2="58" />
        <line x1="15" y1="22" x2="49" y2="22" />
      </g>
    ),
  },
  {
    id: 'cross-serif',
    name: '클래식 십자가',
    viewBox: '0 0 64 64',
    render: (c) => (
      <g fill={c}>
        <path d="M29 6h6v15h14v6H35v31h-6V27H15v-6h14V6z" />
        <rect x="26" y="4" width="12" height="2.5" rx="1" />
        <rect x="26" y="57.5" width="12" height="2.5" rx="1" />
        <rect x="13" y="18" width="2.5" height="12" rx="1" />
        <rect x="48.5" y="18" width="2.5" height="12" rx="1" />
      </g>
    ),
  },
  {
    id: 'cross-badge',
    name: '원형 십자가 엠블럼',
    viewBox: '0 0 64 64',
    render: (c) => (
      <g fill="none" stroke={c} strokeWidth="2.4">
        <circle cx="32" cy="32" r="27" />
        <circle cx="32" cy="32" r="22" strokeDasharray="2 3" opacity="0.55" />
        <line x1="32" y1="15" x2="32" y2="49" strokeWidth="3" strokeLinecap="round" />
        <line x1="21" y1="26" x2="43" y2="26" strokeWidth="3" strokeLinecap="round" />
      </g>
    ),
  },
  {
    id: 'olive-branch',
    name: '올리브 가지',
    viewBox: '0 0 80 40',
    render: (c) => (
      <g fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 32 C 26 28, 48 18, 72 10" />
        <path d="M20 28 C 16 18, 22 12, 28 16 C 26 22, 23 26, 20 28 Z" fill={c} fillOpacity="0.22" />
        <path d="M35 23 C 31 12, 39 7, 45 12 C 42 18, 39 21, 35 23 Z" fill={c} fillOpacity="0.22" />
        <path d="M51 17 C 48 8, 56 4, 62 9 C 58 14, 55 16, 51 17 Z" fill={c} fillOpacity="0.22" />
        <path d="M30 25 C 36 33, 45 33, 47 26 C 41 24, 35 24, 30 25 Z" fill={c} fillOpacity="0.22" />
        <path d="M48 18 C 54 26, 62 25, 64 19 C 58 17, 53 17, 48 18 Z" fill={c} fillOpacity="0.22" />
      </g>
    ),
  },
  {
    id: 'dove',
    name: '평화의 비둘기',
    viewBox: '0 0 64 64',
    render: (c) => (
      <g fill="none" stroke={c} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 42 C 22 44, 38 40, 48 28 C 51 24, 54 22, 57 22 C 54 20, 52 17, 49 17 C 45 17, 43 21, 41 24 C 35 16, 24 10, 14 12 C 19 19, 24 25, 29 29 C 22 28, 15 26, 9 23 C 12 31, 16 36, 21 39 L 12 42 Z" fill={c} fillOpacity="0.14" />
        <path d="M44 36 C 48 42, 53 46, 56 50" />
      </g>
    ),
  },
  {
    id: 'bible',
    name: '펼친 성경',
    viewBox: '0 0 64 64',
    render: (c) => (
      <g fill="none" stroke={c} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M32 18 C 24 13, 14 13, 8 16 V 48 C 14 45, 24 45, 32 50 C 40 45, 50 45, 56 48 V 16 C 50 13, 40 13, 32 18 Z" fill={c} fillOpacity="0.1" />
        <line x1="32" y1="18" x2="32" y2="50" />
        <line x1="14" y1="24" x2="26" y2="26" opacity="0.7" />
        <line x1="14" y1="31" x2="26" y2="33" opacity="0.7" />
        <line x1="14" y1="38" x2="24" y2="39" opacity="0.7" />
        <line x1="50" y1="24" x2="38" y2="26" opacity="0.7" />
        <line x1="50" y1="31" x2="38" y2="33" opacity="0.7" />
        <line x1="50" y1="38" x2="40" y2="39" opacity="0.7" />
      </g>
    ),
  },
  {
    id: 'star',
    name: '베들레헴 별',
    viewBox: '0 0 64 64',
    render: (c) => (
      <g fill={c}>
        <path d="M32 4 L 35.5 26.5 L 58 32 L 35.5 37.5 L 32 60 L 28.5 37.5 L 6 32 L 28.5 26.5 Z" />
        <path d="M32 18 L 33.8 29.2 L 45 32 L 33.8 34.8 L 32 46 L 30.2 34.8 L 19 32 L 30.2 29.2 Z" fill="#ffffff" opacity="0.35" />
      </g>
    ),
  },
  {
    id: 'ichthys',
    name: '익투스 (물고기)',
    viewBox: '0 0 80 40',
    render: (c) => (
      <g fill="none" stroke={c} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 20 C 24 4, 52 4, 72 28" />
        <path d="M10 20 C 24 36, 52 36, 72 12" />
        <circle cx="24" cy="18" r="1.8" fill={c} />
      </g>
    ),
  },
  {
    id: 'divider-ornament',
    name: '장식 구분선',
    viewBox: '0 0 180 24',
    render: (c) => (
      <g fill="none" stroke={c} strokeWidth="1.5" strokeLinecap="round">
        <line x1="4" y1="12" x2="72" y2="12" opacity="0.6" />
        <line x1="108" y1="12" x2="176" y2="12" opacity="0.6" />
        <path d="M90 4 L 98 12 L 90 20 L 82 12 Z" fill={c} fillOpacity="0.2" />
        <circle cx="90" cy="12" r="2.2" fill={c} />
        <circle cx="76" cy="12" r="1.5" fill={c} opacity="0.7" />
        <circle cx="104" cy="12" r="1.5" fill={c} opacity="0.7" />
      </g>
    ),
  },
  {
    id: 'corner-frame',
    name: '코너 장식 프레임',
    viewBox: '0 0 100 100',
    render: (c) => (
      <g fill="none" stroke={c} strokeWidth="2" strokeLinecap="round">
        <path d="M6 26 V 6 H 26" />
        <path d="M74 6 H 94 V 26" />
        <path d="M94 74 V 94 H 74" />
        <path d="M26 94 H 6 V 74" />
        <rect x="12" y="12" width="76" height="76" strokeWidth="0.9" opacity="0.45" />
      </g>
    ),
  },
  {
    id: 'candle',
    name: '대림절 촛불',
    viewBox: '0 0 64 64',
    render: (c) => (
      <g fill="none" stroke={c} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M32 8 C 36 14, 38 19, 32 24 C 26 19, 28 14, 32 8 Z" fill={c} fillOpacity="0.3" />
        <rect x="24" y="28" width="16" height="28" rx="2" fill={c} fillOpacity="0.1" />
        <line x1="32" y1="24" x2="32" y2="28" />
        <line x1="16" y1="56" x2="48" y2="56" />
      </g>
    ),
  },
  {
    id: 'church',
    name: '교회당 일러스트',
    viewBox: '0 0 64 64',
    render: (c) => (
      <g fill="none" stroke={c} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
        <line x1="32" y1="6" x2="32" y2="16" />
        <line x1="28" y1="10" x2="36" y2="10" />
        <path d="M12 32 L 32 16 L 52 32" />
        <path d="M16 29 V 56 H 48 V 29" fill={c} fillOpacity="0.08" />
        <path d="M26 56 V 43 C 26 39, 38 39, 38 43 V 56" />
        <circle cx="32" cy="29" r="3.5" />
      </g>
    ),
  },
];

export function ChurchIcon({ id, color, style }: { id: string; color: string; style?: CSSProperties }) {
  const def = CHURCH_ICONS.find((x) => x.id === id) ?? CHURCH_ICONS[0];
  return (
    <svg viewBox={def.viewBox} style={{ width: '100%', height: '100%', display: 'block', ...style }} preserveAspectRatio="xMidYMid meet">
      {def.render(color)}
    </svg>
  );
}

/* ---------- Studio UI Icons (Crisp 18px line icons) ---------- */

const S = ({ children, size = 18 }: { children: JSX.Element | JSX.Element[]; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

export const UiIcon = {
  Template: () => (
    <S>
      <rect x="3" y="3" width="18" height="18" rx="2.5" />
      <line x1="9" y1="3" x2="9" y2="21" />
      <line x1="15" y1="3" x2="15" y2="21" />
    </S>
  ),
  Shapes: () => (
    <S>
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <circle cx="17" cy="7" r="4" />
      <path d="M7 13 L 12 21 H 2 Z" />
      <rect x="13" y="14" width="8" height="7" rx="1.5" />
    </S>
  ),
  Text: () => (
    <S>
      <polyline points="4 7 4 4 20 4 20 7" />
      <line x1="12" y1="4" x2="12" y2="20" />
      <line x1="9" y1="20" x2="15" y2="20" />
    </S>
  ),
  Database: () => (
    <S>
      <ellipse cx="12" cy="6" rx="8" ry="3" />
      <path d="M4 6v6c0 1.66 3.58 3 8 3s8-1.34 8-3V6" />
      <path d="M4 12v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" />
    </S>
  ),
  Upload: () => (
    <S>
      <rect x="3" y="3" width="18" height="18" rx="2.5" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <polyline points="21 15 16 10 5 21" />
    </S>
  ),
  Layers: () => (
    <S>
      <polygon points="12 2 2 7 12 12 22 7 12 2" />
      <polyline points="2 12 12 17 22 12" />
      <polyline points="2 17 12 22 22 17" />
    </S>
  ),
  Undo: () => (
    <S size={16}>
      <path d="M3 7v6h6" />
      <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
    </S>
  ),
  Redo: () => (
    <S size={16}>
      <path d="M21 7v6h-6" />
      <path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7" />
    </S>
  ),
  Print: () => (
    <S size={16}>
      <polyline points="6 9 6 2 18 2 18 9" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="8" />
    </S>
  ),
  Phone: () => (
    <S size={16}>
      <rect x="6" y="2" width="12" height="20" rx="2.5" />
      <line x1="12" y1="18" x2="12.01" y2="18" />
    </S>
  ),
  EditDoc: () => (
    <S size={16}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="8" y1="13" x2="16" y2="13" />
      <line x1="8" y1="17" x2="13" y2="17" />
    </S>
  ),
  Download: () => (
    <S size={16}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </S>
  ),
  Eye: ({ off }: { off?: boolean }) =>
    off ? (
      <S size={14}>
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </S>
    ) : (
      <S size={14}>
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
        <circle cx="12" cy="12" r="3" />
      </S>
    ),
  Lock: ({ locked }: { locked?: boolean }) =>
    locked ? (
      <S size={14}>
        <rect x="4" y="11" width="16" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      </S>
    ) : (
      <S size={14}>
        <rect x="4" y="11" width="16" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 7.4-2" />
      </S>
    ),
  Trash: () => (
    <S size={14}>
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </S>
  ),
  Copy: () => (
    <S size={14}>
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </S>
  ),
  Group: () => (
    <S size={14}>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
      <path d="M10 6h4v4" />
      <path d="M14 18h-4v-4" />
    </S>
  ),
};
