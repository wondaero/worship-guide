import type { SectionId, SectionStyle, Theme } from './types';

export const SECTION_LABELS: Record<SectionId, string> = {
  cover: '앞표지',
  info: '뒷표지 (교회 정보)',
  news: '교회 소식',
  worship: '예배 순서',
  sermon: '말씀',
  servants: '섬기는 이',
};

export const SECTION_ORDER: SectionId[] = ['cover', 'info', 'news', 'worship', 'sermon', 'servants'];

export const FONTS = [
  'Noto Serif KR',
  'Nanum Myeongjo',
  'Gowun Batang',
  'Noto Sans KR',
  'Gowun Dodum',
  'Do Hyeon',
];

export const fontStack = (f: string) =>
  `'${f}', ${f.includes('Sans') || f.includes('Dodum') || f.includes('Hyeon') ? 'sans-serif' : 'serif'}`;

const base = (o: Partial<SectionStyle> = {}): SectionStyle => ({
  bg: '#ffffff',
  fg: '#1f2230',
  accent: '#7a1f2b',
  titleFont: 'Noto Serif KR',
  titleSize: 15,
  frame: 'none',
  bgImage: '',
  bgImageOpacity: 0.35,
  ...o,
});

const all = (o: Partial<SectionStyle>, cover: Partial<SectionStyle>): Record<SectionId, SectionStyle> => ({
  cover: base({ ...o, ...cover }),
  info: base(o),
  news: base(o),
  worship: base(o),
  sermon: base(o),
  servants: base(o),
});

export const PRESET_THEMES: Theme[] = [
  {
    id: 'basic',
    name: '기본',
    bodyFont: 'Noto Sans KR',
    sections: all(
      { accent: '#7a1f2b' },
      { bg: '#f4efe6', fg: '#2a1e18', titleFont: 'Nanum Myeongjo', titleSize: 26 },
    ),
  },
  {
    id: 'advent',
    name: '대림절',
    bodyFont: 'Noto Sans KR',
    sections: {
      ...all(
        { accent: '#4b2a6b', titleFont: 'Noto Serif KR' },
        { bg: '#2e1a47', fg: '#f3ecff', accent: '#d9c27a', titleFont: 'Noto Serif KR', titleSize: 26 },
      ),
      sermon: base({ bg: '#f6f2fb', fg: '#24182f', accent: '#4b2a6b', frame: 'line' }),
    },
  },
  {
    id: 'christmas',
    name: '성탄',
    bodyFont: 'Gowun Dodum',
    sections: {
      ...all(
        { accent: '#8b1e2d', titleFont: 'Gowun Batang' },
        { bg: '#8b1e2d', fg: '#fff7ea', accent: '#e2b857', titleFont: 'Gowun Batang', titleSize: 28 },
      ),
      worship: base({ accent: '#8b1e2d', titleFont: 'Gowun Batang', frame: 'double' }),
    },
  },
];
