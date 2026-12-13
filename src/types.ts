/** 인쇄 6칸 = 디자인 영역 6개 */
export type SectionId = 'cover' | 'announce' | 'guide' | 'vision' | 'order' | 'message';

/* ---------- 매주 바뀌는 것 (주보) ---------- */

export interface OrderRow {
  id: string;
  kind: 'row' | 'sermon'; // sermon: 이 위치에 설교 블록(시리즈/제목/본문)을 넣는다
  label: string; // 예배시작기도
  person: string; // 강OO 집사
  note: string; // (1부: 정OO 집사)
}

export interface Service {
  id: string;
  name: string; // 주일 낮 예배
  rows: OrderRow[];
}

export interface NewsGroup {
  id: string;
  kind: 'text' | 'accounts'; // accounts: 설정의 통장 목록을 보여준다
  title: string;
  /** 한 줄에 하나. numbered면 번호를 붙이고, '-'로 시작하는 줄은 앞 항목에 이어 붙는다 */
  body: string;
  numbered: boolean;
}

export interface Pair {
  id: string;
  a: string; // 역할/구역
  b: string; // 이름/담당
}

export interface Bulletin {
  id: string;
  date: string; // YYYY-MM-DD
  issue: string; // 호수. 비면 날짜로 자동 (2026-50)
  status: 'draft' | 'published';
  themeId: string;
  sermon: { series: string; title: string; scripture: string; preacher: string };
  services: Service[];
  news: NewsGroup[];
  serveNext: Pair[]; // 다음주 섬김안내
  cleaning: Pair[]; // 청소 안내
  message: { title: string; body: string }; // 말씀 에세이
  updatedAt: number;
}

/* ---------- 가끔 바뀌는 것 (설정) ---------- */

export interface WorshipTime {
  id: string;
  name: string;
  time: string;
  place: string;
}

export interface Account {
  id: string;
  purpose: string; // 건축헌금
  bank: string; // 국민
  number: string;
  holder: string;
}

export interface Staff {
  id: string;
  role: string;
  name: string;
  phone: string;
}

export interface LinkQr {
  id: string;
  label: string; // 유튜브
  url: string; // 비우면 모바일 주보 주소
}

export type HeadingKey = 'worship' | 'notice' | 'service' | 'announce' | 'vision' | 'order' | 'message';

export interface Settings {
  churchName: string;
  denomination: string;
  staff: Staff[];
  address: string;
  website: string;
  fax: string;
  links: LinkQr[];
  publicUrl: string;

  yearTitle: string; // 2026 하나님의 부르심
  yearLead: string; // 공의를 심고 인애를 거두라. 마침내
  coverVerse: string; // 붓글씨 말씀 (이미지가 없을 때 글자로)
  coverVerseRef: string;
  coverImage: string; // 붓글씨 이미지 data URL

  orderMotto: string; // 신령과 진정으로 예배할지니라 (요 4:24)

  vision: { heading: string; intro: string; goals: string };
  worshipTimes: WorshipTime[];
  accounts: Account[];
  headings: Record<HeadingKey, { ko: string; en: string }>;

  print: {
    outer: [number, number, number]; // 바깥면 왼쪽→오른쪽 칸 폭(mm)
    offsetX: number;
    offsetY: number;
    guides: boolean;
    /** 프린터가 못 찍는 가장자리(mm). 화면에 안전선으로만 표시 */
    safe?: number;
  };
}

/* ---------- 디자인 ---------- */

export type Frame = 'none' | 'line' | 'dashed' | 'rounded';

export interface SectionStyle {
  bg: string;
  fg: string;
  accent: string; // 제목 띠 색
  accent2: string; // 보조 띠/번호 색
  soft: string; // 흐린 상자 배경
  titleFont: string;
  titleSize: number; // pt (제목 띠 글자)
  frame: Frame;
  bgImage: string;
  bgImageOpacity: number;
}

/* ---------- 자유 배치 (PPT식) ---------- */

export type ElType = 'rect' | 'ellipse' | 'line' | 'text' | 'image' | 'field' | 'block' | 'qr' | 'frame' | 'group';
/** fixed: 고정 크기 / hug: 내용에 맞춤 / fill: 남는 공간 채움 (프레임 안에서만) */
export type SizeMode = 'fixed' | 'hug' | 'fill';

/** 시트 위 요소. 위치·크기 단위는 mm (A4 가로 297×210) */
export interface El {
  id: string;
  type: ElType;
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  opacity: number;
  locked: boolean;
  // 도형
  fill: string; // 'transparent' 가능
  stroke: string;
  strokeW: number; // mm
  radius: number; // mm
  // 이미지
  src: string;
  // 글자 (text: 직접 입력 / field: 데이터 / block: 데이터 목록)
  text: string;
  key: string; // field·block 데이터 키, qr이면 링크 id (비면 모바일 주보)
  font: string;
  size: number; // pt
  color: string;
  align: 'left' | 'center' | 'right';
  bold: boolean;
  lh: number; // 줄 간격 배수
  ls: number; // 자간 em
  fit: boolean; // 넘치면 글자 자동 축소
  // 오토 레이아웃 (frame)
  children?: El[]; // frame, group
  dir: 'v' | 'h';
  gap: number; // mm
  padX: number; // mm (frame, 글상자 안쪽 여백)
  padY: number;
  alignItems: 'start' | 'center' | 'end' | 'stretch';
  justify: 'start' | 'center' | 'end' | 'between';
  // 프레임 안에 있을 때 크기 방식
  wMode: SizeMode;
  hMode: SizeMode;
  valign: 'top' | 'middle' | 'bottom';
  /** '@accent' 같은 테마 색을 어느 영역 색으로 풀지 */
  sec?: SectionId;
}

export interface FreeLayout {
  front: El[]; // 바깥면
  back: El[]; // 안쪽면
}

export interface Theme {
  id: string;
  name: string;
  /** panels: 고정 6칸 / free: 자유 배치 */
  layout?: 'panels' | 'free';
  free?: FreeLayout;
  bodyFont: string;
  handFont: string; // 손글씨 (비전, 표어)
  brushFont: string; // 표지 말씀 (이미지 없을 때)
  sections: Record<SectionId, SectionStyle>;
}

export interface Db {
  version: 2;
  settings: Settings;
  themes: Theme[];
  bulletins: Bulletin[];
}
