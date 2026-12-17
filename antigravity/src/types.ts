export type PageFormat = 'trifold-a4' | 'bifold-a4';

export type ElType =
  | 'text'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'icon'
  | 'image'
  | 'qr'
  | 'data'
  | 'table'
  | 'group';

export interface TableData {
  rows: string[][];
  headerRow: boolean;
  /** true면 헤더 열을 주 강조색/보조 강조색 2톤으로 교차 표시 */
  headerTwoTone?: boolean;
  /** 짝수 본문 행에 연한 배경색 줄무늬 적용 */
  striped?: boolean;
  /** 열 너비 비율 (합계 100 권장, 미지정 시 균등 분할) */
  colWidths?: number[];
  /** 열별 글자 정렬 */
  colAligns?: Array<'left' | 'center' | 'right'>;
}

export type DataKind =
  | 'worship-times'
  | 'serve-next'
  | 'cleaning'
  | 'news'
  | 'accounts'
  | 'services'
  | 'vision'
  | 'essay'
  | 'church-info'
  | 'sermon-card'
  | 'cover-meta';

export type StrokeStyle = 'solid' | 'dashed' | 'dotted';

export type TextFieldBind =
  | 'yearTitle'
  | 'yearLead'
  | 'coverVerse'
  | 'coverVerseRef'
  | 'orderMotto';

export interface FitStatus {
  over: boolean;
  scale: number; // 0.5..1.0
}

export interface StudioEl {
  id: string;
  name: string;
  type: ElType;
  x: number; // mm
  y: number; // mm
  w: number; // mm
  h: number; // mm
  rot: number; // deg
  opacity: number; // 0..1
  locked: boolean;
  hidden: boolean;

  // Shape / Box
  fill: string; // hex or 'transparent'
  stroke: string;
  strokeWidth: number; // mm
  strokeStyle: StrokeStyle;
  radius: number; // mm
  shadow: boolean;

  // Text / Typography
  text: string;
  dataField?: TextFieldBind; // optional two-way binding to BulletinData text field
  pinned?: boolean; // ★ 매주 수정할 문구 고정 표시
  font: string;
  fontSize: number; // pt
  fontWeight: number; // 400 | 500 | 700 | 800
  italic: boolean;
  underline: boolean;
  color: string;
  align: 'left' | 'center' | 'right';
  valign: 'top' | 'middle' | 'bottom';
  lineHeight: number;
  letterSpacing: number; // em
  padX: number; // mm
  padY: number; // mm
  autoFit: boolean;
  minScale?: number; // 최소 자동 축소 비율 (기본 0.66 = 66%)

  // Specifics
  iconId?: string;
  src?: string;
  imageFit?: 'cover' | 'contain';
  qrUrl?: string;
  qrLabel?: string;
  dataKind?: DataKind;
  tableData?: TableData;
  accentColor?: string;
  accent2Color?: string;
  softColor?: string;

  // Group
  children?: StudioEl[];
}

export interface SavedTemplate {
  id: string;
  name: string;
  season: string;
  palette: string[];
  pages: StudioPage[];
  createdAt: number;
  updatedAt?: number;
  /** 이 디자인을 처음 시작할 때 바탕이 된 기본 템플릿 ID (또는 'blank') */
  baseTemplateId?: string;
}

export interface WeeklyIssue {
  id: string;
  date: string;
  issue: string;
  title: string;
  templateId: string;
  palette: string[];
  pages: StudioPage[];
  data: BulletinData;
  updatedAt: number;
}

export interface StudioPage {
  id: string;
  name: string;
  subtitle: string;
  bg: string;
  bgImage?: string;
  bgImageOpacity?: number;
  elements: StudioEl[];
}

export interface OrderRow {
  id: string;
  kind: 'row' | 'sermon';
  label: string;
  person: string;
  note: string;
}

export interface ServiceBlock {
  id: string;
  name: string;
  rows: OrderRow[];
}

export interface NewsGroup {
  id: string;
  title: string;
  body: string;
  numbered: boolean;
}

export interface PairRow {
  id: string;
  a: string;
  b: string;
}

export interface WorshipTime {
  id: string;
  name: string;
  time: string;
  place: string;
}

export interface BankAccount {
  id: string;
  purpose: string;
  bank: string;
  number: string;
  holder: string;
}

export interface StaffMember {
  id: string;
  role: string;
  name: string;
  phone: string;
}

/** 교회 고정 정보 (모든 주차 주보가 공유) */
export interface ChurchInfoData {
  churchName: string;
  denomination: string;
  yearTitle: string;
  yearLead: string;
  coverVerse: string;
  coverVerseRef: string;
  orderMotto: string;
  address: string;
  website: string;
  fax: string;
  publicUrl: string;
  youtubeUrl: string;
  worshipTimes: WorshipTime[];
  accounts: BankAccount[];
  staff: StaffMember[];
  vision: {
    heading: string;
    intro: string;
    goals: string[];
  };
}

/** 동적 로테이션 기준 항목 ({{title}} 변수 소스) */
export interface RotationGroup {
  id: string;
  /** 변수명 (예: "대표기도", "헌금위원", "본당청소") — 공백 제거 후 고유값 */
  title: string;
  /** 순환 명단 (예: ["홍OO 집사", "김OO 집사", "이OO 권사"]) */
  members: string[];
  /** 현재 활성화된 명단 인덱스 (0-based) */
  activeIndex: number;
  /** true: 다음 주 생성 시 +1 자동 이동, false: 현재 사람 고정 */
  auto: boolean;
}

export type BulletinStatus = 'draft' | 'published';

/** 매주 따로 보관되는 주차별 주보 내용 */
export interface WeeklyBulletin {
  id: string;
  /** 교인 뷰어 URL ID (예: 20250701, 같은 날 복수 주보는 20250701-2) */
  slug: string;
  date: string; // YYYY-MM-DD
  issue: string; // 예: 2026-50, 제 50호 등 형식 무관
  /** 임시저장(draft) vs 교인 공개(published) */
  status: BulletinStatus;
  /** 이 주보가 발행 시점에 연결한 시즌 디자인 ID ('active' 또는 'd-xxxxxxxx') */
  designId?: string;
  /** 이 주보 생성/편집 시점에 박제된 {{변수}} 스냅샷 (히스토리 오염 방지) */
  vars: Record<string, string>;
  sermon: {
    series: string;
    title: string;
    scripture: string;
    preacher: string;
  };
  services: ServiceBlock[];
  news: NewsGroup[];
  serveNext: PairRow[];
  cleaning: PairRow[];
  message: {
    title: string;
    body: string;
  };
  publishedAt?: number;
  updatedAt: number;
}

/** 발행 시점에 보관되는 시즌별 디자인 스냅샷 (과거 주보 인쇄 원형 보존용) */
export interface DesignSnapshot {
  id: string;
  name: string;
  templateId: string;
  format: PageFormat;
  foldWidths: [number, number, number];
  safeMargin: number;
  backOffsetX: number;
  backOffsetY: number;
  palette: string[];
  pages: StudioPage[];
  savedAt: number;
}

/** 렌더링/편집용 통합 뷰 (church 고정 정보 + 현재 주보 내용) */
export type BulletinData = ChurchInfoData & Omit<WeeklyBulletin, 'id' | 'slug' | 'status' | 'designId' | 'vars' | 'publishedAt' | 'updatedAt'> & {
  /** 현재 활성 주보의 {{변수}} 스냅샷 (선택적 전달) */
  vars?: Record<string, string>;
};

export interface UploadedAsset {
  id: string;
  name: string;
  src: string;
  w: number;
  h: number;
}

export interface StudioDoc {
  version: 1;
  title: string;
  templateId: string;
  format: PageFormat;
  foldWidths: [number, number, number]; // front outer panel widths (mm)
  safeMargin: number; // mm
  backOffsetX: number; // mm
  backOffsetY: number; // mm
  palette: string[];
  pages: StudioPage[];
  /** 발행된 주보들이 참조하는 과거 시즌 디자인 스냅샷 맵 (id -> DesignSnapshot) */
  designSnapshots?: Record<string, DesignSnapshot>;
  /** 분리된 교회 고정 정보 + 동적 로테이션 기준표 + 주차별 주보 배열 */
  church: ChurchInfoData;
  rotations: RotationGroup[];
  bulletins: WeeklyBulletin[];
  activeBulletinId: string;
  /** 하위 호환 및 렌더링용 통합 뷰 (church + activeBulletin) */
  data: BulletinData;
  uploads: UploadedAsset[];
  customTemplates?: SavedTemplate[];
  /** @deprecated 구버전 마이그레이션용 */
  issues?: WeeklyIssue[];
  /** @deprecated 구버전 마이그레이션용 */
  activeIssueId?: string;
  updatedAt: number;
}

export type FontCategory = 'sans' | 'serif' | 'hand' | 'display';

export const FONT_CATEGORY_LABELS: Record<'all' | FontCategory, string> = {
  all: '전체',
  sans: '고딕·본문',
  serif: '명조·예배',
  hand: '캘리·손글씨',
  display: '제목·포스터',
};

export const KOREAN_FONTS: ReadonlyArray<{
  name: string;
  label: string;
  desc: string;
  kind: FontCategory;
}> = [
  // 고딕 · 본문 (6)
  { name: 'Pretendard', label: '프리텐다드', desc: '현대 표준 본문·제목', kind: 'sans' },
  { name: 'Noto Sans KR', label: '노토 산스', desc: '깔끔한 기본 고딕', kind: 'sans' },
  { name: 'Nanum Gothic', label: '나눔고딕', desc: '표준 인쇄 주보', kind: 'sans' },
  { name: 'IBM Plex Sans KR', label: 'IBM 플렉스 산스', desc: '단정하고 세련된 고딕', kind: 'sans' },
  { name: 'Gowun Dodum', label: '고운돋움', desc: '부드럽고 따뜻한 고딕', kind: 'sans' },
  { name: 'Sunflower', label: '해바라기', desc: '가볍고 산뜻한 본문·부제', kind: 'sans' },

  // 명조 · 예배/표지 (5)
  { name: 'Nanum Myeongjo', label: '나눔명조', desc: '클래식 예배·에세이', kind: 'serif' },
  { name: 'Noto Serif KR', label: '노토 세리프', desc: '에디토리얼 명조', kind: 'serif' },
  { name: 'Gowun Batang', label: '고운바탕', desc: '따뜻한 묵상 명조', kind: 'serif' },
  { name: 'Song Myung', label: '송명', desc: '묵직한 성경·표지 타이틀', kind: 'serif' },
  { name: 'Hahmlet', label: '함렛', desc: '세련된 현대 명조', kind: 'serif' },

  // 캘리 · 붓글씨 · 손글씨 (7)
  { name: 'Nanum Brush Script', label: '나눔붓글씨', desc: '표지 말씀 캘리그라피', kind: 'hand' },
  { name: 'Nanum Pen Script', label: '나눔손글씨', desc: '감성 표어·비전 필기', kind: 'hand' },
  { name: 'Yeon Sung', label: '연성', desc: '절기·성탄 붓글씨', kind: 'hand' },
  { name: 'Dokdo', label: '독도', desc: '힘 있는 거친 붓캘리', kind: 'hand' },
  { name: 'Gaegu', label: '개구체', desc: '친근한 손글씨', kind: 'hand' },
  { name: 'Gamja Flower', label: '감자꽃', desc: '유초등·다음세대 감성', kind: 'hand' },
  { name: 'Dongle', label: '동글', desc: '부드러운 둥근 손글씨', kind: 'hand' },

  // 제목 · 절기 포스터 (6)
  { name: 'Do Hyeon', label: '배민 도현', desc: '굵고 단단한 강조 제목', kind: 'display' },
  { name: 'Jua', label: '배민 주아', desc: '수련회·청년부 친근 타이틀', kind: 'display' },
  { name: 'Black Han Sans', label: '블랙 한 산스', desc: '강렬한 절기 포스터 제목', kind: 'display' },
  { name: 'Bagel Fat One', label: '베이글 팻', desc: '둥글고 통통한 행사 타이틀', kind: 'display' },
  { name: 'Gasoek One', label: '가석원', desc: '초강조 임팩트 타이틀', kind: 'display' },
  { name: 'Gugi', label: '구기', desc: '모던 기하학 제목', kind: 'display' },
];

export function fontCss(name: string): string {
  if (name === 'Pretendard') {
    return "'Pretendard Variable', 'Pretendard', 'Noto Sans KR', sans-serif";
  }
  const f = KOREAN_FONTS.find((x) => x.name === name);
  const fallback = f?.kind === 'serif' ? 'serif' : f?.kind === 'hand' ? 'cursive' : 'sans-serif';
  return `'${name}', ${fallback}`;
}

export const DATA_KIND_LABELS: Record<DataKind, { label: string; desc: string }> = {
  'services': { label: '예배 순서표', desc: '주일 낮·오후 예배 순서와 설교 정보' },
  'sermon-card': { label: '설교 카드', desc: '설교 시리즈·제목·성경 본문·설교자' },
  'news': { label: '교회소식 목록', desc: '이번 주 주요 공지 및 사역 안내' },
  'accounts': { label: '헌금 계좌 안내', desc: '헌금 항목별 은행·계좌·예금주 표' },
  'worship-times': { label: '예배 시간표', desc: '주일·주중·교육부서 예배 시간 및 장소' },
  'serve-next': { label: '다음주 섬김안내', desc: '안내·기도·봉헌 등 봉사자 카드' },
  'cleaning': { label: '청소 안내 표', desc: '구역별 청소 담당 목장/부서' },
  'vision': { label: '교회비전 · 목표', desc: '교회 소개 문구와 핵심 비전 목표' },
  'essay': { label: '말씀 에세이', desc: '목회 칼럼 · 주간 말씀 묵상 본문' },
  'church-info': { label: '교회 정보 블록', desc: '교단·교회명·교역자·주소·연락처' },
  'cover-meta': { label: '호수 · 날짜 바', desc: '자동 연동되는 주보 호수와 날짜 배지' },
};
