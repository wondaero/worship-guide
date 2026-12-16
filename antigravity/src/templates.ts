import {
  createEl,
  defaultBulletinData,
  extractChurchInfo,
  extractWeeklyBulletin,
  SHEET_H,
  SHEET_W,
} from './store';
import type { BulletinData, StudioDoc, StudioEl, StudioPage } from './types';
import { createDefaultRotations, formatSlugFromDate, snapshotRotationVars } from './vars';

export interface TemplatePreset {
  id: string;
  name: string;
  tag: string;
  description: string;
  palette: [string, string, string, string, string]; // [bg, ink, primary, secondary, soft]
  previewBg: string;
  build: (data: BulletinData) => { pages: StudioPage[]; palette: string[] };
}

interface ThemeSpec {
  id: string;
  bg: string;
  coverBg: string;
  ink: string;
  primary: string;
  secondary: string;
  soft: string;
  bodyFont: string;
  titleFont: string;
  handFont: string;
  brushFont: string;
  coverIcon: string;
  headerStyle: 'pill' | 'editorial' | 'card' | 'underline';
  coverFrame?: boolean;
  topAccentBar?: boolean;
  cleanCover?: boolean;
  integratedAccounts?: boolean;
}

function makeHeader(
  spec: ThemeSpec,
  x: number,
  y: number,
  w: number,
  ko: string,
  en: string,
  useSecondary = false,
): StudioEl[] {
  const accent = useSecondary ? spec.secondary : spec.primary;
  if (spec.headerStyle === 'editorial') {
    return [
      createEl('text', {
        name: `제목: ${ko}`,
        x,
        y,
        w,
        h: 7.5,
        text: `${ko}   ${en}`,
        font: spec.titleFont,
        fontSize: 9.5,
        fontWeight: 700,
        color: accent,
        letterSpacing: 0.08,
        valign: 'middle',
      }),
      createEl('line', {
        name: `구분선: ${ko}`,
        x,
        y: y + 7.2,
        w,
        h: 2,
        stroke: accent,
        strokeWidth: 0.4,
      }),
    ];
  }
  if (spec.headerStyle === 'underline') {
    return [
      createEl('rect', {
        name: `강조바: ${ko}`,
        x,
        y: y + 1,
        w: 2.2,
        h: 5.5,
        fill: accent,
        radius: 1,
      }),
      createEl('text', {
        name: `제목: ${ko}`,
        x: x + 4.2,
        y,
        w: w - 4.2,
        h: 7.5,
        text: `${ko}  ${en}`,
        font: spec.titleFont,
        fontSize: 9.5,
        fontWeight: 700,
        color: spec.ink,
        valign: 'middle',
      }),
    ];
  }
  if (spec.headerStyle === 'card') {
    return [
      createEl('text', {
        name: `제목: ${ko}`,
        x,
        y,
        w,
        h: 7.5,
        text: `${ko}  ${en}`,
        font: spec.titleFont,
        fontSize: 9,
        fontWeight: 700,
        color: '#ffffff',
        fill: accent,
        radius: 2,
        padX: 3.5,
        valign: 'middle',
      }),
    ];
  }
  // pill
  return [
    createEl('text', {
      name: `제목 띠: ${ko}`,
      x,
      y,
      w,
      h: 7.4,
      text: `${ko}  ${en}`,
      font: spec.titleFont,
      fontSize: 9.2,
      fontWeight: 700,
      color: '#ffffff',
      fill: accent,
      radius: 20,
      padX: 4,
      valign: 'middle',
    }),
  ];
}

function buildTrifoldFromSpec(spec: ThemeSpec, data: BulletinData): { pages: StudioPage[]; palette: string[] } {
  const palette = [spec.primary, spec.secondary, spec.soft, spec.ink, spec.bg, '#ffffff'];

  const frontEls: StudioEl[] = [];

  // Optional cover panel tinted background
  if (spec.coverBg !== spec.bg) {
    frontEls.push(
      createEl('rect', {
        name: '앞표지 배경',
        x: 197,
        y: 0,
        w: 100,
        h: SHEET_H,
        fill: spec.coverBg,
        radius: 0,
        locked: true,
      }),
    );
  }

  if (spec.topAccentBar) {
    frontEls.push(
      createEl('rect', {
        name: '상단 포인트 띠',
        x: 0,
        y: 0,
        w: SHEET_W,
        h: 3.2,
        fill: spec.primary,
        radius: 0,
        locked: true,
      }),
    );
  }

  // --- PANEL 0: 접는 면 (0..97mm -> usable x:7, w:83) ---
  frontEls.push(
    ...makeHeader(spec, 7, 10, 83, '예배 안내', 'WORSHIP', true),
    createEl('data', {
      name: '예배 시간표',
      x: 7,
      y: 20,
      w: 83,
      h: 65,
      dataKind: 'worship-times',
      font: spec.bodyFont,
      fontSize: 8.1,
      color: spec.ink,
      accentColor: spec.secondary,
      accent2Color: spec.primary,
      softColor: spec.soft,
      autoFit: true,
    }),
    ...makeHeader(spec, 7, 89, 83, '다음주 섬김안내', 'NOTICE', true),
    createEl('data', {
      name: '다음주 섬김안내',
      x: 7,
      y: 99,
      w: 83,
      h: 44,
      dataKind: 'serve-next',
      font: spec.bodyFont,
      fontSize: 8.2,
      color: spec.ink,
      accentColor: spec.secondary,
      accent2Color: spec.primary,
      softColor: spec.soft,
      autoFit: true,
    }),
    ...makeHeader(spec, 7, 148, 83, '청소 안내', 'SERVICE', false),
    createEl('data', {
      name: '청소 안내 표',
      x: 7,
      y: 158,
      w: 83,
      h: 42,
      dataKind: 'cleaning',
      font: spec.bodyFont,
      fontSize: 8.1,
      color: spec.ink,
      accentColor: spec.secondary,
      accent2Color: spec.primary,
      softColor: spec.soft,
      autoFit: true,
    }),
  );

  // --- PANEL 1: 뒷표지 (97..197mm -> usable x:104, w:86) ---
  if (spec.integratedAccounts) {
    frontEls.push(
      ...makeHeader(spec, 104, 10, 86, '교회소식', 'ANNOUNCEMENT', false),
      createEl('data', {
        name: '교회소식 · 통장안내',
        x: 104,
        y: 21,
        w: 86,
        h: 179,
        dataKind: 'news',
        font: spec.bodyFont,
        fontSize: 8.1,
        color: spec.ink,
        accentColor: spec.primary,
        accent2Color: spec.secondary,
        softColor: spec.soft,
        autoFit: true,
      }),
    );
  } else {
    frontEls.push(
      ...makeHeader(spec, 104, 10, 86, '교회소식', 'ANNOUNCEMENT', false),
      createEl('data', {
        name: '교회소식 목록',
        x: 104,
        y: 21,
        w: 86,
        h: 132,
        dataKind: 'news',
        font: spec.bodyFont,
        fontSize: 8.2,
        color: spec.ink,
        accentColor: spec.primary,
        accent2Color: spec.secondary,
        softColor: spec.soft,
        autoFit: true,
      }),
      ...makeHeader(spec, 104, 158, 86, '헌금 계좌 안내', 'OFFERING', true),
      createEl('data', {
        name: '헌금 계좌 표',
        x: 104,
        y: 168,
        w: 86,
        h: 32,
        dataKind: 'accounts',
        font: spec.bodyFont,
        fontSize: 8,
        color: spec.ink,
        accentColor: spec.primary,
        accent2Color: spec.secondary,
        softColor: spec.soft,
        autoFit: true,
      }),
    );
  }

  // --- PANEL 2: 앞표지 (197..297mm -> usable x:204, w:86) ---
  if (spec.coverFrame) {
    frontEls.push(
      createEl('rect', {
        name: '표지 테두리 프레임',
        x: 202.5,
        y: 6.5,
        w: 89,
        h: 197,
        fill: 'transparent',
        stroke: spec.primary,
        strokeWidth: 0.35,
        radius: spec.headerStyle === 'pill' ? 4 : 0,
        opacity: 0.55,
      }),
    );
  }

  frontEls.push(
    createEl('data', {
      name: '표지 호수 · 날짜',
      x: spec.cleanCover ? 197 : 205,
      y: spec.cleanCover ? 9 : 10.5,
      w: spec.cleanCover ? 100 : 84,
      h: 8,
      dataKind: 'cover-meta',
      font: spec.bodyFont,
      fontSize: 7.5,
      color: spec.ink,
      accentColor: spec.primary,
      accent2Color: spec.secondary,
      softColor: spec.soft,
    }),
  );

  if (!spec.cleanCover && spec.coverIcon) {
    frontEls.push(
      createEl('icon', {
        name: '표지 장식 아이콘',
        x: 237,
        y: 23,
        w: 20,
        h: 16,
        iconId: spec.coverIcon,
        color: spec.primary,
        opacity: 0.85,
      }),
    );
  }

  frontEls.push(
    createEl('text', {
      name: '올해 주제',
      x: 205,
      y: spec.cleanCover ? 24 : 42,
      w: 84,
      h: spec.cleanCover ? 12 : 14,
      text: data.yearTitle,
      dataField: 'yearTitle',
      font: spec.handFont,
      fontSize: spec.handFont === 'Nanum Pen Script' ? 21 : 14.5,
      fontWeight: 700,
      color: spec.ink,
      align: 'center',
      valign: 'middle',
      lineHeight: 1.15,
    }),
    createEl('text', {
      name: '표어 부제',
      x: 205,
      y: spec.cleanCover ? 37 : 56,
      w: 84,
      h: 7,
      text: data.yearLead,
      dataField: 'yearLead',
      font: spec.bodyFont,
      fontSize: 7.8,
      color: spec.secondary,
      align: 'center',
      valign: 'middle',
    }),
    createEl('text', {
      name: '표지 말씀 캘리',
      x: 205,
      y: spec.cleanCover ? 46 : 67,
      w: 84,
      h: spec.cleanCover ? 50 : 44,
      text: data.coverVerse,
      dataField: 'coverVerse',
      font: spec.brushFont,
      fontSize: spec.brushFont === 'Nanum Brush Script' ? 26 : 16,
      fontWeight: 700,
      color: spec.cleanCover ? spec.ink : spec.primary,
      align: 'center',
      valign: 'middle',
      lineHeight: 1.25,
      autoFit: true,
    }),
    createEl('text', {
      name: '표지 말씀 장절',
      x: 205,
      y: spec.cleanCover ? 97 : 112,
      w: 84,
      h: 7,
      text: data.coverVerseRef,
      dataField: 'coverVerseRef',
      font: spec.titleFont,
      fontSize: 8.2,
      color: spec.ink,
      align: 'center',
      valign: 'middle',
      letterSpacing: 0.08,
    }),
  );

  if (!spec.cleanCover) {
    frontEls.push(
      createEl('icon', {
        name: '표지 구분 장식',
        x: 215,
        y: 121,
        w: 64,
        h: 7,
        iconId: 'divider-ornament',
        color: spec.secondary,
        opacity: 0.7,
      }),
    );
  }

  frontEls.push(
    createEl('data', {
      name: '교회 기본정보',
      x: 205,
      y: spec.cleanCover ? 114 : 131,
      w: 84,
      h: spec.cleanCover ? 52 : 39,
      dataKind: 'church-info',
      font: spec.bodyFont,
      fontSize: 8,
      color: spec.ink,
      accentColor: spec.primary,
      accent2Color: spec.secondary,
      softColor: spec.soft,
      autoFit: true,
    }),
    createEl('qr', {
      name: '유튜브 QR',
      x: 221,
      y: 173,
      w: 20,
      h: 25,
      qrUrl: data.youtubeUrl,
      qrLabel: '유튜브',
      color: spec.ink,
      accentColor: spec.primary,
      fontSize: 7,
    }),
    createEl('qr', {
      name: '카카오톡 QR',
      x: 253,
      y: 173,
      w: 20,
      h: 25,
      qrUrl: '',
      qrLabel: '카카오톡',
      color: spec.ink,
      accentColor: spec.secondary,
      fontSize: 7,
    }),
  );

  // --- BACK PAGE: 안쪽면 (교회비전 0..100 | 예배순서 100..200 | 말씀에세이 200..297) ---
  const backEls: StudioEl[] = [];

  if (spec.topAccentBar) {
    backEls.push(
      createEl('rect', {
        name: '상단 포인트 띠',
        x: 0,
        y: 0,
        w: SHEET_W,
        h: 3.2,
        fill: spec.primary,
        radius: 0,
        locked: true,
      }),
    );
  }

  backEls.push(
    // 안쪽 왼쪽: 교회비전 (x:7, w:86)
    ...makeHeader(spec, 7, 10, 86, '교회비전', 'VISION', false),
    createEl('data', {
      name: '교회비전 · 목표',
      x: 7,
      y: 21,
      w: 86,
      h: 178,
      dataKind: 'vision',
      font: spec.bodyFont,
      fontSize: 8.3,
      color: spec.ink,
      accentColor: spec.primary,
      accent2Color: spec.secondary,
      softColor: spec.soft,
      autoFit: true,
    }),

    // 안쪽 가운데: 예배 순서 (x:107, w:86)
    ...makeHeader(spec, 107, 10, 86, '예배 순서', 'WORSHIP ORDER', true),
    createEl('text', {
      name: '예배 표어',
      x: 107,
      y: 19,
      w: 86,
      h: 10,
      text: data.orderMotto,
      dataField: 'orderMotto',
      font: spec.handFont,
      fontSize: spec.handFont === 'Nanum Pen Script' ? 14 : 9.5,
      lineHeight: 1.15,
      color: spec.secondary,
      align: 'center',
      valign: 'middle',
      autoFit: true,
    }),
    createEl('data', {
      name: '예배 순서표',
      x: 107,
      y: 30,
      w: 86,
      h: 170,
      dataKind: 'services',
      font: spec.bodyFont,
      fontSize: 8.3,
      color: spec.ink,
      accentColor: spec.secondary,
      accent2Color: spec.primary,
      softColor: spec.soft,
      autoFit: true,
    }),

    // 안쪽 오른쪽: 말씀 에세이 (x:207, w:83)
    ...makeHeader(spec, 207, 10, 83, '말씀 에세이', 'MESSAGE', false),
    createEl('data', {
      name: '말씀 에세이 본문',
      x: 207,
      y: 21,
      w: 83,
      h: 178,
      dataKind: 'essay',
      font: spec.bodyFont,
      fontSize: 8.4,
      color: spec.ink,
      accentColor: spec.primary,
      accent2Color: spec.secondary,
      softColor: spec.soft,
      lineHeight: 1.72,
      autoFit: true,
    }),
  );

  return {
    palette,
    pages: [
      {
        id: 'front',
        name: '바깥면',
        subtitle: '접는면 · 뒷표지 · 앞표지',
        bg: spec.bg,
        elements: frontEls,
      },
      {
        id: 'back',
        name: '안쪽면',
        subtitle: '교회비전 · 예배순서 · 말씀',
        bg: spec.bg,
        elements: backEls,
      },
    ],
  };
}

const SPECS: Array<{
  meta: Omit<TemplatePreset, 'build'>;
  spec: ThemeSpec;
}> = [
  {
    meta: {
      id: 'olive-classic',
      name: '올리브 클래식',
      tag: '인기 · 기본',
      description: '따뜻한 미색 종이에 올리브·테라코타 포인트와 붓글씨 표지',
      palette: ['#fbfaf6', '#2b2a28', '#6f7548', '#a87d6f', '#f1ece2'],
      previewBg: '#fbfaf6',
    },
    spec: {
      id: 'olive-classic',
      bg: '#fbfaf6',
      coverBg: '#f7f3ea',
      ink: '#2b2a28',
      primary: '#6f7548',
      secondary: '#a87d6f',
      soft: '#f0ebe0',
      bodyFont: 'Nanum Gothic',
      titleFont: 'Noto Sans KR',
      handFont: 'Nanum Pen Script',
      brushFont: 'Nanum Brush Script',
      coverIcon: 'olive-branch',
      headerStyle: 'pill',
      coverFrame: false,
      cleanCover: true,
      integratedAccounts: true,
    },
  },
  {
    meta: {
      id: 'editorial-serif',
      name: '모던 에디토리얼',
      tag: '명조 · 고급',
      description: '매거진 감성의 명조 타이포그래피와 차콜·골드 헤어라인',
      palette: ['#ffffff', '#1f2329', '#1f2937', '#a68246', '#f4f2ec'],
      previewBg: '#ffffff',
    },
    spec: {
      id: 'editorial-serif',
      bg: '#ffffff',
      coverBg: '#faf8f4',
      ink: '#1f2329',
      primary: '#1f2937',
      secondary: '#a68246',
      soft: '#f4f2ec',
      bodyFont: 'Nanum Myeongjo',
      titleFont: 'Noto Serif KR',
      handFont: 'Gowun Batang',
      brushFont: 'Nanum Myeongjo',
      coverIcon: 'cross-thin',
      headerStyle: 'editorial',
      coverFrame: true,
    },
  },
  {
    meta: {
      id: 'christmas-pine',
      name: '성탄 · 절기 스페셜',
      tag: '절기 · 감사',
      description: '깊은 소나무 녹색과 버건디 와인의 격조 있는 절기 주보',
      palette: ['#fcf9f3', '#2a2420', '#234d3e', '#99373d', '#f3ebe0'],
      previewBg: '#fcf9f3',
    },
    spec: {
      id: 'christmas-pine',
      bg: '#fcf9f3',
      coverBg: '#f7efe3',
      ink: '#2a2420',
      primary: '#234d3e',
      secondary: '#99373d',
      soft: '#f2eadc',
      bodyFont: 'Gowun Batang',
      titleFont: 'Noto Serif KR',
      handFont: 'Nanum Pen Script',
      brushFont: 'Nanum Brush Script',
      coverIcon: 'star',
      headerStyle: 'card',
      coverFrame: true,
      topAccentBar: true,
    },
  },
  {
    meta: {
      id: 'minimal-navy',
      name: '미니멀 생츄어리',
      tag: '가독성 · 현대',
      description: '네이비와 쿨그레이 기반의 깔끔한 현대적 그리드 디자인',
      palette: ['#ffffff', '#1e293b', '#1d3b5c', '#5b7c99', '#f1f5f9'],
      previewBg: '#ffffff',
    },
    spec: {
      id: 'minimal-navy',
      bg: '#ffffff',
      coverBg: '#f6f9fc',
      ink: '#1e293b',
      primary: '#1d3b5c',
      secondary: '#5b7c99',
      soft: '#f1f5f9',
      bodyFont: 'Noto Sans KR',
      titleFont: 'Noto Sans KR',
      handFont: 'Gowun Dodum',
      brushFont: 'Noto Serif KR',
      coverIcon: 'cross-badge',
      headerStyle: 'underline',
      topAccentBar: true,
    },
  },
  {
    meta: {
      id: 'warm-calli',
      name: '따뜻한 손글씨',
      tag: '감성 · 공동체',
      description: '부드러운 린넨 바탕과 앰버·세이지 컬러의 따뜻한 공동체 주보',
      palette: ['#faf6ef', '#332c25', '#9c663b', '#5d7a63', '#f2e9db'],
      previewBg: '#faf6ef',
    },
    spec: {
      id: 'warm-calli',
      bg: '#faf6ef',
      coverBg: '#f5ecdf',
      ink: '#332c25',
      primary: '#9c663b',
      secondary: '#5d7a63',
      soft: '#efe5d6',
      bodyFont: 'Gowun Dodum',
      titleFont: 'Gowun Dodum',
      handFont: 'Nanum Pen Script',
      brushFont: 'Nanum Brush Script',
      coverIcon: 'dove',
      headerStyle: 'pill',
    },
  },
  {
    meta: {
      id: 'easter-spring',
      name: '부활 · 봄 은혜',
      tag: '부활절 · 봄',
      description: '산뜻한 세이지 그린과 로즈 골드 포인트의 부활절·봄 절기 주보',
      palette: ['#fafcf9', '#243028', '#3c6e57', '#b57b6c', '#ebf3ee'],
      previewBg: '#fafcf9',
    },
    spec: {
      id: 'easter-spring',
      bg: '#fafcf9',
      coverBg: '#f2f7f3',
      ink: '#243028',
      primary: '#3c6e57',
      secondary: '#b57b6c',
      soft: '#ebf3ee',
      bodyFont: 'Gowun Batang',
      titleFont: 'Noto Serif KR',
      handFont: 'Nanum Pen Script',
      brushFont: 'Nanum Brush Script',
      coverIcon: 'cross-serif',
      headerStyle: 'editorial',
      coverFrame: true,
    },
  },
];

export const TEMPLATES: TemplatePreset[] = SPECS.map(({ meta, spec }) => ({
  ...meta,
  build: (data: BulletinData) => buildTrifoldFromSpec(spec, data),
}));

/**
 * 배치·도형·커스텀 사진·텍스트는 100% 유지하면서 시즌 색감(배경·강조색·보조색·연한카드·글자색)만 교체한다.
 */
export function swapSeasonPalette(doc: StudioDoc, targetTemplateId: string): StudioDoc {
  const target = SPECS.find((s) => s.meta.id === targetTemplateId);
  if (!target) return doc;

  const currentSpec = SPECS.find((s) => s.meta.id === doc.templateId)?.spec;
  const oldPalette = doc.palette; // [primary, secondary, soft, ink, bg, '#ffffff']
  const newSpec = target.spec;
  const newPalette = [newSpec.primary, newSpec.secondary, newSpec.soft, newSpec.ink, newSpec.bg, '#ffffff'];

  const colorMap = new Map<string, string>();
  const register = (from: string | undefined, to: string) => {
    if (!from) return;
    colorMap.set(from.toLowerCase(), to);
  };

  register(oldPalette[0], newSpec.primary);
  register(oldPalette[1], newSpec.secondary);
  register(oldPalette[2], newSpec.soft);
  register(oldPalette[3], newSpec.ink);
  register(oldPalette[4], newSpec.bg);
  if (currentSpec) {
    register(currentSpec.bg, newSpec.bg);
    register(currentSpec.coverBg, newSpec.coverBg);
    register(currentSpec.primary, newSpec.primary);
    register(currentSpec.secondary, newSpec.secondary);
    register(currentSpec.soft, newSpec.soft);
    register(currentSpec.ink, newSpec.ink);
  }
  for (const p of doc.pages) {
    register(p.bg, newSpec.bg);
  }

  const remap = (c: string | undefined): string => {
    if (!c || c === 'transparent') return c ?? 'transparent';
    return colorMap.get(c.toLowerCase()) ?? c;
  };

  const remapEl = (el: StudioEl): StudioEl => ({
    ...el,
    fill: remap(el.fill),
    stroke: remap(el.stroke),
    color: remap(el.color),
    accentColor: el.accentColor ? remap(el.accentColor) : el.accentColor,
    accent2Color: el.accent2Color ? remap(el.accent2Color) : el.accent2Color,
    softColor: el.softColor ? remap(el.softColor) : el.softColor,
    children: el.children?.map(remapEl),
  });

  const pages: StudioPage[] = doc.pages.map((p) => ({
    ...p,
    bg: newSpec.bg,
    elements: p.elements.map(remapEl),
  }));

  return {
    ...doc,
    templateId: target.meta.id,
    palette: newPalette,
    pages,
  };
}

/** 빈 도화지(A4 3단 2면) 생성 — 새로 디자인을 시작할 때 사용 */
export function createBlankPages(): { pages: StudioPage[]; palette: string[] } {
  const palette = ['#6f7548', '#a87d6f', '#f0ebe0', '#2b2a28', '#fbfaf6', '#ffffff'];
  const pages: StudioPage[] = [
    {
      id: 'page-front',
      name: '바깥면',
      subtitle: '접는면 · 뒷표지 · 앞표지',
      bg: '#ffffff',
      elements: [],
    },
    {
      id: 'page-inside',
      name: '안쪽면',
      subtitle: '교회비전 · 예배순서 · 말씀',
      bg: '#ffffff',
      elements: [],
    },
  ];
  return { pages, palette };
}

export function createInitialDoc(templateId = 'olive-classic'): StudioDoc {
  const baseData = defaultBulletinData();
  const rotations = createDefaultRotations();
  const vars = snapshotRotationVars(rotations);
  const data: BulletinData = { ...baseData, vars };
  const tpl = TEMPLATES.find((t) => t.id === templateId) ?? TEMPLATES[0];
  const { pages, palette } = tpl.build(data);
  const now = Date.now();
  const firstId = 'b-1';
  const church = extractChurchInfo(data);
  const firstDesignId = 'custom-default-1';
  const yearPrefix = data.date.slice(0, 4) || String(new Date().getFullYear());
  const initialCustomTemplate = {
    id: firstDesignId,
    name: `${yearPrefix} ${tpl.name}`,
    season: '일반주일',
    palette: [...palette],
    pages: structuredClone(pages),
    baseTemplateId: tpl.id,
    createdAt: now,
    updatedAt: now,
  };
  const firstBulletin = extractWeeklyBulletin(data, firstId, now, {
    slug: formatSlugFromDate(data.date),
    status: 'published',
    vars,
    publishedAt: now,
  });
  return {
    version: 1,
    title: `${data.date} 주일예배 주보`,
    templateId: firstDesignId,
    format: 'trifold-a4',
    foldWidths: [97, 100, 100],
    safeMargin: 5,
    backOffsetX: 0,
    backOffsetY: 0,
    palette,
    pages,
    church,
    rotations,
    bulletins: [firstBulletin],
    activeBulletinId: firstId,
    data,
    uploads: [],
    customTemplates: [initialCustomTemplate],
    updatedAt: now,
  };
}
