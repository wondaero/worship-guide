import type { SectionId, SectionStyle, Theme } from './types';

export const SECTION_LABELS: Record<SectionId, string> = {
  cover: '앞표지',
  announce: '뒷표지 · 교회소식',
  guide: '접는 면 · 예배안내/섬김/청소',
  vision: '안쪽 왼쪽 · 교회비전',
  order: '안쪽 가운데 · 예배 순서',
  message: '안쪽 오른쪽 · 말씀 에세이',
};
export const SECTION_ORDER: SectionId[] = ['cover', 'announce', 'guide', 'vision', 'order', 'message'];

export const FONTS = [
  'Nanum Gothic',
  'Noto Sans KR',
  'Gowun Dodum',
  'Nanum Myeongjo',
  'Noto Serif KR',
  'Gowun Batang',
  'Nanum Pen Script',
  'Nanum Brush Script',
  'Gaegu',
  'Do Hyeon',
];

const SANS = ['Nanum Gothic', 'Noto Sans KR', 'Gowun Dodum', 'Do Hyeon'];
const HAND = ['Nanum Pen Script', 'Nanum Brush Script', 'Gaegu'];
export const fontStack = (f: string) =>
  `'${f}', ${SANS.includes(f) ? 'sans-serif' : HAND.includes(f) ? 'cursive' : 'serif'}`;

const st = (o: Partial<SectionStyle> = {}): SectionStyle => ({
  bg: '#ffffff',
  fg: '#2b2a28',
  accent: '#8c8455',
  accent2: '#a8887b',
  soft: '#f3efe9',
  titleFont: 'Nanum Gothic',
  titleSize: 10,
  frame: 'none',
  bgImage: '',
  bgImageOpacity: 0.3,
  ...o,
});

/** 올리브 = o, 모브 = m */
function make(id: string, name: string, o: string, m: string, soft: string, extra: Partial<Record<SectionId, Partial<SectionStyle>>> = {}): Theme {
  const olive = { accent: o, accent2: m, soft };
  const mauve = { accent: m, accent2: o, soft };
  const base: Record<SectionId, SectionStyle> = {
    cover: st({ ...mauve }),
    announce: st({ ...olive }),
    guide: st({ ...mauve }),
    vision: st({ ...olive }),
    order: st({ ...mauve }),
    message: st({ ...olive }),
  };
  for (const k of Object.keys(extra) as SectionId[]) Object.assign(base[k], extra[k]);
  return { id, name, bodyFont: 'Nanum Gothic', handFont: 'Nanum Pen Script', brushFont: 'Nanum Brush Script', sections: base };
}

export const PRESET_THEMES: Theme[] = [
  make('basic', '기본 (올리브·모브)', '#8c8455', '#a8887b', '#f3efe9'),
  make('advent', '대림절', '#5b4a7a', '#9a7fa8', '#f2eef6'),
  make('christmas', '성탄', '#2f5d4a', '#a33a3a', '#f4efe6', { cover: { bg: '#fbf6ee' } }),
];
