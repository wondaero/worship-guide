/* 주보 스튜디오 · Claude — 데이터 모델
 * 원칙: "디자인은 절기마다 한 번, 매주는 글만"
 *  - Content: 매주 바뀌는 글 (주보 1호 = Bulletin)
 *  - Church: 거의 안 바뀌는 교회 정보
 *  - Design: 배경 이미지 + 칸(slot) 배치 + 스킨(반복 이미지) + 테마 색
 */

export type Mm = number;

export interface OrderRow { id: string; label: string; value: string; note?: string }
export interface Service { id: string; name: string; rows: OrderRow[] }
export interface NewsItem { id: string; title: string; body: string }
export interface Pair { id: string; a: string; b: string; c?: string }

export interface Bulletin {
  id: string;
  date: string; // YYYY-MM-DD
  issue: string;
  season: string; // 예: 대림절 셋째 주일
  verse: { text: string; ref: string };
  sermon: { series: string; title: string; scripture: string; preacher: string };
  services: Service[];
  news: NewsItem[];
  serve: Pair[]; // a=역할, b=이름
  cleaning: Pair[]; // a=구역, b=담당
  essay: { title: string; body: string };
}

export interface Church {
  name: string;
  nameSub: string;
  yearTitle: string;
  yearLead: string;
  staff: Pair[]; // a=직분, b=이름, c=연락처
  address: string;
  web: string;
  times: Pair[]; // a=예배, b=시간, c=장소
  vision: { heading: string; intro: string; goals: Pair[] }; // goals: a=머리말, b=본문
  links: Pair[]; // a=이름, b=URL
  viewerUrl: string;
}

export type Tok = string; // '#hex' 또는 '@accent' 같은 테마 토큰

export interface Theme {
  paper: string;
  ink: string;
  accent: string;
  accent2: string;
  soft: string;
  head: FontKey;
  body: FontKey;
  hand: FontKey;
}

export type FontKey = 'sans' | 'serif' | 'batang' | 'myeongjo' | 'pen' | 'brush' | 'dodum';

/** 9조각 스킨: 이미지 한 장을 모서리는 그대로, 가운데만 늘여서 항목마다 깐다 */
export interface Skin {
  id: string;
  name: string;
  src: string;
  /** 자르는 선 (원본 이미지 px 기준) 위·오른쪽·아래·왼쪽 */
  slice: [number, number, number, number];
  /** 종이에서 모서리 두께 (mm) */
  edge: Mm;
  /** 안쪽 여백 (mm) */
  pad: Mm;
  repeat: 'stretch' | 'round';
  /** 이 스킨 위에 올라가는 글자 색 (비우면 칸 글자색) */
  ink?: string;
}

export type BlockKind = 'times' | 'serve' | 'cleaning' | 'news' | 'order' | 'essay' | 'vision' | 'church' | 'sermon';
export type HeadStyle = 'pill' | 'rule' | 'plain' | 'none';

interface Base {
  id: string;
  name?: string;
  x: Mm;
  y: Mm;
  w: Mm;
  h: Mm;
  rot?: number;
  locked?: boolean;
  hidden?: boolean;
  opacity?: number;
}

export interface SlotEl extends Base {
  type: 'slot';
  block: BlockKind;
  title: string; // 영역 제목 (빈 칸이면 제목 없음)
  head: HeadStyle;
  headSkin?: string; // 제목 스킨
  itemSkin?: string; // 항목(줄·카드) 스킨
  font: FontKey;
  size: number; // pt
  color: Tok;
  accent: Tok;
  fit: boolean; // 넘치면 글자 자동 축소
  cols?: number; // 카드형 블록 열 수
}

export interface TextEl extends Base {
  type: 'text';
  text: string; // {{설교 제목}} 같은 자리표시 가능
  font: FontKey;
  size: number;
  color: Tok;
  weight: 400 | 700 | 900;
  align: 'left' | 'center' | 'right';
  valign: 'top' | 'middle' | 'bottom';
  lh: number;
  ls: number; // em
  fit: boolean;
  bg?: Tok;
  radius?: Mm;
  pad?: Mm;
}

export interface ImageEl extends Base {
  type: 'image';
  src: string;
  cover: boolean;
  radius: Mm;
}

export interface ShapeEl extends Base {
  type: 'shape';
  shape: 'rect' | 'ellipse' | 'line';
  fill: Tok;
  stroke: Tok;
  sw: Mm;
  radius: Mm;
}

export interface QrEl extends Base {
  type: 'qr';
  link: string; // 'viewer' 또는 church.links의 id
  label: string;
  color: Tok;
}

export type El = SlotEl | TextEl | ImageEl | ShapeEl | QrEl;
export type SideKey = 'outside' | 'inside';

export interface Side {
  bg: string; // 배경 이미지 (dataURL / svg) — 없으면 ''
  bgColor: Tok;
  els: El[];
}

export interface Design {
  id: string;
  name: string;
  note: string;
  theme: Theme;
  skins: Skin[];
  sides: Record<SideKey, Side>;
  folds: [Mm, Mm]; // 바깥면 기준 접는 선 x (안쪽면은 297-x로 뒤집힘)
}

export interface Project {
  version: 1;
  church: Church;
  bulletins: Bulletin[];
  current: string; // bulletin id
  designs: Design[];
  design: string; // design id
  print: { offsetX: Mm; offsetY: Mm; safe: Mm };
}
