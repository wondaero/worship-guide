export type SectionId = 'cover' | 'info' | 'news' | 'worship' | 'sermon' | 'servants';

export interface WorshipItem {
  id: string;
  label: string; // 순서명 (예: 찬송)
  detail: string; // 내용 (예: 104장)
  person: string; // 담당 (예: 다같이)
  standing: boolean; // 일어서서
}

export interface NewsItem {
  id: string;
  title: string;
  body: string;
}

export interface ServantItem {
  id: string;
  role: string;
  thisWeek: string;
  nextWeek: string;
}

export interface Sermon {
  title: string;
  scripture: string; // 본문 장절 (예: 이사야 9:1-7)
  preacher: string;
  text: string; // 본문 말씀
  summary: string; // 설교 요약 / 노트
}

export interface Bulletin {
  id: string;
  date: string; // YYYY-MM-DD
  title: string; // 주일 명칭 (예: 대림절 셋째 주일)
  status: 'draft' | 'published';
  themeId: string;
  coverVerse: string;
  coverVerseRef: string;
  worship: WorshipItem[];
  sermon: Sermon;
  news: NewsItem[];
  prayer: string;
  servants: ServantItem[];
  updatedAt: number;
}

export type Frame = 'none' | 'line' | 'double' | 'rounded';

export interface SectionStyle {
  bg: string;
  fg: string;
  accent: string;
  titleFont: string;
  titleSize: number; // pt
  frame: Frame;
  bgImage: string; // data URL, 비어 있으면 없음
  bgImageOpacity: number; // 0~1
}

export interface Theme {
  id: string;
  name: string;
  bodyFont: string;
  sections: Record<SectionId, SectionStyle>;
}

export interface PrintSettings {
  /** 바깥면 왼쪽→오른쪽 칸 폭(mm): [접혀 들어가는 면, 뒷표지, 앞표지] */
  outer: [number, number, number];
  /** 안쪽면(뒷면) 위치 보정(mm) */
  offsetX: number;
  offsetY: number;
  guides: boolean;
}

export interface Settings {
  churchName: string;
  churchNameEn: string;
  motto: string;
  mottoVerse: string;
  pastor: string;
  address: string;
  phone: string;
  worshipTimes: string;
  publicUrl: string; // QR에 넣을 주소. 비면 현재 주소 사용
  print: PrintSettings;
}

export interface Db {
  version: 1;
  settings: Settings;
  themes: Theme[];
  bulletins: Bulletin[];
}
