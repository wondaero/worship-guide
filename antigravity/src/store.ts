import {
  dehydrateDocImages,
  getStorageSummary,
  hydrateDocImages,
  idbLoadDoc,
  idbSaveDocWithImages,
} from './idb';
import type { BulletinData, BulletinStatus, ChurchInfoData, DesignSnapshot, RotationGroup, StudioDoc, StudioEl, WeeklyBulletin } from './types';
import {
  advanceRotationsForNextWeek,
  createDefaultRotations,
  formatSlugFromDate,
  snapshotRotationVars,
} from './vars';

export const SHEET_W = 297;
export const SHEET_H = 210;
export const PX_MM = 96 / 25.4;

const STORAGE_KEY = 'antigravity-bulletin-studio:v1';

export const uid = () => Math.random().toString(36).slice(2, 10);

export const r1 = (n: number) => Math.round(n * 10) / 10;

export function createEl(type: StudioEl['type'], overrides: Partial<StudioEl> = {}): StudioEl {
  const defaults: Record<StudioEl['type'], Partial<StudioEl>> = {
    text: {
      name: '텍스트',
      w: 72,
      h: 14,
      fill: 'transparent',
      text: '텍스트를 입력하세요',
      fontSize: 11,
      fontWeight: 400,
      color: '#1f2329',
      padX: 1,
      padY: 1,
    },
    rect: {
      name: '사각형',
      w: 50,
      h: 32,
      fill: '#e8e4da',
      radius: 2,
    },
    ellipse: {
      name: '원',
      w: 32,
      h: 32,
      fill: '#d9d0be',
    },
    line: {
      name: '구분선',
      w: 76,
      h: 4,
      fill: 'transparent',
      stroke: '#8c8455',
      strokeWidth: 0.4,
    },
    icon: {
      name: '장식 아이콘',
      w: 22,
      h: 22,
      fill: 'transparent',
      color: '#8c8455',
      iconId: 'cross-thin',
    },
    image: {
      name: '이미지',
      w: 64,
      h: 44,
      fill: '#f1f3f5',
      imageFit: 'cover',
    },
    qr: {
      name: 'QR 코드',
      w: 20,
      h: 24,
      fill: 'transparent',
      qrUrl: '',
      qrLabel: '모바일 주보',
      color: '#1f2329',
      fontSize: 7,
    },
    data: {
      name: '주보 데이터',
      w: 83,
      h: 72,
      fill: 'transparent',
      dataKind: 'services',
      fontSize: 8.2,
      color: '#2b2a28',
      accentColor: '#8c8455',
      accent2Color: '#a8887b',
      softColor: '#f3efe9',
      autoFit: true,
    },
    table: {
      name: '표',
      w: 84,
      h: 34,
      fill: '#ffffff',
      stroke: '#d6d1c4',
      strokeWidth: 0.25,
      radius: 1.5,
      font: 'Pretendard',
      fontSize: 8,
      lineHeight: 1.38,
      color: '#2b2a28',
      accentColor: '#6f7548',
      accent2Color: '#a87d6f',
      softColor: '#f6f3ec',
      autoFit: true,
      tableData: {
        rows: [
          ['구분', '내용', '담당'],
          ['항목 1', '내용을 입력하세요', '{{대표기도}}'],
          ['항목 2', '내용을 입력하세요', '{{헌금위원}}'],
          ['항목 3', '내용을 입력하세요', ''],
        ],
        headerRow: true,
        headerTwoTone: false,
        striped: true,
        colWidths: [24, 48, 28],
        colAligns: ['center', 'left', 'center'],
      },
    },
    group: {
      name: '그룹',
      w: 60,
      h: 40,
      fill: 'transparent',
      children: [],
    },
  };

  return {
    id: uid(),
    name: '요소',
    type,
    x: 20,
    y: 20,
    w: 50,
    h: 30,
    rot: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    fill: 'transparent',
    stroke: '#2b2a28',
    strokeWidth: 0,
    strokeStyle: 'solid',
    radius: 0,
    shadow: false,
    text: '',
    font: 'Noto Sans KR',
    fontSize: 10,
    fontWeight: 400,
    italic: false,
    underline: false,
    color: '#2b2a28',
    align: 'left',
    valign: 'top',
    lineHeight: 1.5,
    letterSpacing: 0,
    padX: 0,
    padY: 0,
    autoFit: false,
    ...defaults[type],
    ...overrides,
  };
}

export function cloneWithNewIds(el: StudioEl): StudioEl {
  return {
    ...structuredClone(el),
    id: uid(),
    children: el.children?.map(cloneWithNewIds),
  };
}

export function defaultBulletinData(): BulletinData {
  return {
    date: '2026-12-13',
    issue: '2026-50',
    churchName: '샘플교회',
    denomination: '기독교한국OO회',
    yearTitle: '2026 하나님의 부르심',
    yearLead: '공의를 심고 인애를 거두라. 마침내',
    coverVerse: '여호와께서 오사 공의를\n비처럼 너희에게 내리시리라',
    coverVerseRef: '호세아 10장 12절',
    orderMotto: '신령과 진정으로 예배할지니라 (요 4:24)',
    address: '서울특별시 OO구 OO로 00',
    website: 'www.example.org',
    fax: 'FAX 02-000-0000',
    publicUrl: 'https://example.org/bulletin',
    youtubeUrl: 'https://youtube.com/',
    sermon: {
      series: '믿음의 성격 2',
      title: '하나님과의 관계 재구성',
      scripture: '요한복음 21:17-19',
      preacher: '홍OO 담임목사',
    },
    services: [
      {
        id: 'sv1',
        name: '주일 낮 예배',
        rows: [
          { id: 'r1', kind: 'row', label: '예배시작기도', person: '{{대표기도}}', note: '' },
          { id: 'r2', kind: 'row', label: '찬양과 경배', person: '다 같 이', note: '' },
          { id: 'r3', kind: 'row', label: '헌금', person: '{{헌금위원}}', note: '' },
          { id: 'r4', kind: 'row', label: '인사와 광고', person: '다 같 이', note: '' },
          { id: 'r5', kind: 'row', label: '설교 본문', person: '다 같 이', note: '' },
          { id: 'r6', kind: 'row', label: '말씀 선포', person: '담임목사', note: '' },
          { id: 'r7', kind: 'sermon', label: '', person: '', note: '' },
          { id: 'r8', kind: 'row', label: '응답의 찬양', person: '다 같 이', note: '' },
          { id: 'r9', kind: 'row', label: '성령의 사역', person: '성령의 인도', note: '' },
          { id: 'r10', kind: 'row', label: '축도 및 교제', person: '담임목사', note: '' },
        ],
      },
      {
        id: 'sv2',
        name: '주일 오후 예배',
        rows: [
          { id: 'r11', kind: 'row', label: '찬양과 경배', person: '찬양팀', note: '' },
          { id: 'r12', kind: 'row', label: '말씀과 나눔', person: '담임목사', note: '' },
        ],
      },
    ],
    news: [
      {
        id: 'n1',
        title: '교회 비전 프로젝트',
        numbered: false,
        body: '"우리 교회가 다음 세대까지 생명으로 이어지기를" 함께 기도합니다.',
      },
      {
        id: 'n-acc',
        title: '통장 안내',
        numbered: false,
        body: '{{통장안내}}',
      },
      {
        id: 'n2',
        title: '교회 사역 및 모임 안내',
        numbered: true,
        body: [
          '아픈 지체들의 온전한 회복을 위해 한마음으로 기도해 주세요.',
          '다음 세대 교회학교를 섬길 교사를 모집합니다. (문의: 교육부)',
          '청소년부 겨울 단기선교가 1월 중 진행됩니다.',
          '- 기도 및 후원 문의: 사무실',
          '다음 주일 오후 예배 후 각 기관 정기총회가 있습니다.',
          '성탄 축하 예배가 12월 25일(금) 오전 10시에 본당에서 드려집니다.',
        ].join('\n'),
      },
    ],
    serveNext: [
      { id: 'sn1', a: '예배 안내', b: '{{예배안내}}' },
      { id: 'sn2', a: '대표 기도', b: '{{대표기도}}' },
      { id: 'sn3', a: '봉헌 위원', b: '{{헌금위원}}' },
      { id: 'sn4', a: '청소 관리', b: '{{청소관리}}' },
    ],
    cleaning: [
      { id: 'cl1', a: '본당', b: '{{본당청소}}' },
      { id: 'cl2', a: '2층 로비', b: '{{로비청소}}' },
      { id: 'cl3', a: '교육관', b: '{{교육관청소}}' },
      { id: 'cl4', a: '식당·주방', b: '{{식당청소}}' },
    ],
    worshipTimes: [
      { id: 'wt1', name: '1부 예배', time: '08:45', place: '본당' },
      { id: 'wt2', name: '2부 예배', time: '11:00', place: '본당' },
      { id: 'wt3', name: '오후 예배', time: '14:00', place: '본당' },
      { id: 'wt4', name: '유치·초등부', time: '11:00', place: '2층 교육관' },
      { id: 'wt5', name: '중고등부', time: '11:00', place: '3층 비전홀' },
      { id: 'wt6', name: '청년부 모임', time: '13:30', place: '3층 청년실' },
      { id: 'wt7', name: '수요 예배', time: '19:30', place: '본당' },
      { id: 'wt8', name: '금요 기도회', time: '19:30', place: '본당' },
      { id: 'wt9', name: '새벽 기도회', time: '06:00', place: '본당' },
      { id: 'wt10', name: '소그룹\n주중 모임', time: '정해진 시간 & 정해진 장소', place: '' },
    ],
    accounts: [
      { id: 'ac1', purpose: '십일조·감사', bank: '우리', number: '0000-000-000000', holder: '샘플교회' },
      { id: 'ac2', purpose: '선교헌금', bank: '국민', number: '000000-00-000000', holder: '샘플교회' },
      { id: 'ac3', purpose: '다음세대', bank: '신한', number: '000-000-000000', holder: '샘플교회' },
    ],
    staff: [
      { id: 'st1', role: '담임목사', name: '홍OO', phone: '010-0000-0000' },
      { id: 'st2', role: '교육전도사', name: '김OO', phone: '010-0000-0000' },
    ],
    vision: {
      heading: '샘플교회는',
      intro:
        '어느 시대에나 변함없이 일하시는 하나님의 행하심을 보고, 그 일에 기쁨으로 동참하기를 열망합니다. 예수 그리스도의 삶이 우리 공동체를 통해 살아지기를 소망합니다.',
      goals: [
        '무엇보다도 하나님과의 **친밀한 사랑의 관계**를 추구합니다.',
        '마음을 다하여 **신령과 진정으로 예배**하기를 소원합니다.',
        '말씀을 통해 **예수님의 성품**을 닮아가기를 추구합니다.',
        '서로 사랑하며 함께 세워지는 **건강한 공동체**를 이룹니다.',
        '다음 세대와 **세계 선교**를 위해 쓰임받기를 소망합니다.',
      ],
    },
    message: {
      title: '질문 앞에 다시 서는 믿음',
      body: [
        '하나님께서 우리를 부르신 것은 공의를 심고 인애를 거두는 삶을 살게 하기 위함입니다. 그 삶을 시작하기 위해 가장 먼저 필요한 것은 믿음입니다.',
        '믿음은 하나님에 관한 정보에 동의하는 것이 아니라, 살아 계신 인격이신 하나님을 신뢰하는 것입니다. 참된 믿음은 언제나 관계 속에서 자랍니다.',
        '베드로는 주님을 세 번 부인한 아픔 속에 있었지만, 부활하신 주님은 그를 먼저 찾아오셔서 세 번 물으셨습니다. "네가 나를 사랑하느냐." 무너진 관계는 정죄가 아니라 주님의 따뜻한 질문으로 다시 세워졌습니다.',
        '이번 한 주, 우리의 신앙이 익숙한 습관이 아니라 살아 움직이는 사랑의 관계가 되도록 주님의 부르심 앞에 정직하게 서기를 소망합니다.',
      ].join('\n\n'),
    },
  };
}

export function formatKoreanDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  return `${parts[0]}년 ${parts[1]}월 ${parts[2]}일`;
}

export function dotDate(dateStr: string): string {
  return dateStr.replace(/-/g, '.');
}

export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

/** 형식 무관하게 호수 문자열의 마지막 숫자를 +1 증가시킨다 (예: "2026-50"→"2026-51", "제 50호"→"제 51호", "Vol.09"→"Vol.10") */
export function incrementIssueNumber(issue: string, nextDate: string): string {
  const trimmed = issue.trim();
  if (!trimmed) {
    const [y, m, d] = nextDate.split('-').map(Number);
    const t = new Date(y, m - 1, d);
    const jan1 = new Date(y, 0, 1);
    const firstSun = new Date(y, 0, 1 + ((7 - jan1.getDay()) % 7));
    const w = Math.floor((t.getTime() - firstSun.getTime()) / (7 * 864e5)) + 1;
    return `${y}-${String(Math.max(1, w)).padStart(2, '0')}`;
  }
  const replaced = trimmed.replace(/(\d+)(\D*)$/, (_, digits: string, tail: string) => {
    const nextNum = String(Number(digits) + 1).padStart(digits.length, '0');
    return `${nextNum}${tail}`;
  });
  return replaced !== trimmed ? replaced : `${trimmed}-1`;
}

export function extractChurchInfo(d: BulletinData): ChurchInfoData {
  return {
    churchName: d.churchName,
    denomination: d.denomination,
    yearTitle: d.yearTitle,
    yearLead: d.yearLead,
    coverVerse: d.coverVerse,
    coverVerseRef: d.coverVerseRef,
    orderMotto: d.orderMotto,
    address: d.address,
    website: d.website,
    fax: d.fax,
    publicUrl: d.publicUrl,
    youtubeUrl: d.youtubeUrl,
    worshipTimes: d.worshipTimes,
    accounts: d.accounts,
    staff: d.staff,
    vision: d.vision,
  };
}

export function extractWeeklyBulletin(
  d: BulletinData,
  id: string,
  updatedAt = Date.now(),
  opts?: {
    slug?: string;
    status?: BulletinStatus;
    designId?: string;
    vars?: Record<string, string>;
    publishedAt?: number;
  },
): WeeklyBulletin {
  return {
    id,
    slug: opts?.slug || formatSlugFromDate(d.date),
    date: d.date,
    issue: d.issue,
    status: opts?.status ?? 'published',
    designId: opts?.designId ?? 'active',
    vars: opts?.vars ?? d.vars ?? {},
    sermon: d.sermon,
    services: d.services,
    news: d.news,
    serveNext: d.serveNext,
    cleaning: d.cleaning,
    message: d.message,
    publishedAt: opts?.publishedAt,
    updatedAt,
  };
}

/**
 * 현재 활성 디자인을 결정적 해시 ID(`d-xxxxxxxx`)로 스냅샷 생성.
 * 같은 시즌 디자인으로 여러 주를 발행하면 동일한 ID를 재사용해 DB 용량 중복을 방지한다.
 */
export function createDesignSnapshot(doc: StudioDoc, labelDate?: string): DesignSnapshot {
  const sig = JSON.stringify({
    templateId: doc.templateId,
    format: doc.format,
    foldWidths: doc.foldWidths,
    safeMargin: doc.safeMargin,
    palette: doc.palette,
    pages: doc.pages,
  });
  let h = 2166136261;
  for (let i = 0; i < sig.length; i += 1) {
    h ^= sig.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const hashHex = (h >>> 0).toString(16).padStart(8, '0');
  const id = `d-${hashHex}`;
  const existing = doc.designSnapshots?.[id];
  if (existing) {
    return {
      ...existing,
      backOffsetX: doc.backOffsetX,
      backOffsetY: doc.backOffsetY,
    };
  }
  const seasonLabel = labelDate ? `${labelDate.slice(0, 7)} 시즌 디자인` : '시즌 디자인';
  return {
    id,
    name: seasonLabel,
    templateId: doc.templateId,
    format: doc.format,
    foldWidths: [...doc.foldWidths] as [number, number, number],
    safeMargin: doc.safeMargin,
    backOffsetX: doc.backOffsetX,
    backOffsetY: doc.backOffsetY,
    palette: [...doc.palette],
    pages: structuredClone(doc.pages),
    savedAt: Date.now(),
  };
}

/**
 * 활성 디자인을 덮어쓰거나 다른 디자인으로 교체하기 직전에,
 * 아직 스냅샷이 묶이지 않은(`designId === 'active'`) 기존 발행 완료 주보들에
 * 현재 디자인의 불변 스냅샷을 자동으로 연결해 과거 발행 주보가 변질되지 않게 보호한다.
 */
export function lockPublishedBulletinsDesign(doc: StudioDoc): StudioDoc {
  const needsLock = doc.bulletins.some((b) => b.status === 'published' && (!b.designId || b.designId === 'active'));
  if (!needsLock) return doc;

  const latestPublished = sortBulletinsDesc(doc.bulletins).find(
    (b) => b.status === 'published' && (!b.designId || b.designId === 'active'),
  );
  const snap = createDesignSnapshot(doc, latestPublished?.date);
  const designSnapshots = doc.designSnapshots?.[snap.id]
    ? doc.designSnapshots
    : { ...(doc.designSnapshots ?? {}), [snap.id]: snap };
  const bulletins = doc.bulletins.map((b) =>
    b.status === 'published' && (!b.designId || b.designId === 'active') ? { ...b, designId: snap.id } : b,
  );
  return {
    ...doc,
    designSnapshots,
    bulletins,
  };
}

export function composeBulletinData(church: ChurchInfoData, b: WeeklyBulletin): BulletinData {
  return {
    ...church,
    date: b.date,
    issue: b.issue,
    sermon: b.sermon,
    services: b.services,
    news: b.news,
    serveNext: b.serveNext,
    cleaning: b.cleaning,
    message: b.message,
    vars: b.vars ?? {},
  };
}

export function sortBulletinsDesc(list: WeeklyBulletin[]): WeeklyBulletin[] {
  return [...list].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt);
}

/**
 * 가장 최근 주보를 복사해 날짜 +7일, 호수 +1(형식 무관), 에세이 본문 비움,
 * 그리고 로테이션 기준표에서 Auto=ON 항목만 다음 순번(+1)으로 이동한 스냅샷을 박제해 다음 주 주보를 만든다.
 */
export function buildNextWeeklyBulletin(
  bulletins: WeeklyBulletin[],
  rotations: RotationGroup[],
): { bulletin: WeeklyBulletin; nextRotations: RotationGroup[] } {
  const latest = sortBulletinsDesc(bulletins)[0];
  const src = latest ?? extractWeeklyBulletin(defaultBulletinData(), 'b-1');
  const nextDate = addDays(src.date, 7);
  const nextIssue = incrementIssueNumber(src.issue, nextDate);
  const existingSlugs = bulletins.map((b) => b.slug);
  const nextSlug = formatSlugFromDate(nextDate, existingSlugs);
  const { nextRotations, snapshotVars } = advanceRotationsForNextWeek(rotations);

  const copy = structuredClone(src);
  copy.id = `b-${uid()}`;
  copy.slug = nextSlug;
  copy.date = nextDate;
  copy.issue = nextIssue;
  copy.status = 'draft';
  copy.designId = 'active';
  copy.publishedAt = undefined;
  copy.vars = snapshotVars;
  copy.services.forEach((sv) => {
    sv.id = uid();
    sv.rows.forEach((r) => {
      r.id = uid();
    });
  });
  copy.news.forEach((n) => {
    n.id = uid();
  });
  copy.serveNext.forEach((p) => {
    p.id = uid();
  });
  copy.cleaning.forEach((c) => {
    c.id = uid();
  });
  copy.message = { title: '', body: '' };
  copy.updatedAt = Date.now();
  return { bulletin: copy, nextRotations };
}

const NAME_TO_BIND: Record<string, StudioEl['dataField']> = {
  '올해 주제': 'yearTitle',
  '표어 부제': 'yearLead',
  '표지 말씀 캘리': 'coverVerse',
  '표지 말씀 장절': 'coverVerseRef',
  '예배 표어': 'orderMotto',
};

function backfillBindings(pages: StudioDoc['pages']) {
  for (const p of pages) {
    for (const el of p.elements) {
      if (el.type === 'text' && !el.dataField && NAME_TO_BIND[el.name]) {
        el.dataField = NAME_TO_BIND[el.name];
      }
    }
  }
}

/** 구버전(data 단독, issues[], slug/vars 미포함 구조)을 church + rotations + bulletins[] 구조로 손실 없이 자동 마이그레이션 */
export function normalizeStudioDoc(raw: unknown): StudioDoc | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as Partial<StudioDoc> & { data?: BulletinData };
  if (parsed.version !== 1 || !Array.isArray(parsed.pages)) return null;

  backfillBindings(parsed.pages);
  const customTemplates = Array.isArray(parsed.customTemplates)
    ? parsed.customTemplates.map((ct) => {
        backfillBindings(ct.pages);
        return { ...ct, updatedAt: ct.updatedAt ?? ct.createdAt };
      })
    : [];
  const rawSnapshots =
    parsed.designSnapshots && typeof parsed.designSnapshots === 'object' && !Array.isArray(parsed.designSnapshots)
      ? parsed.designSnapshots
      : undefined;
  const designSnapshots: Record<string, DesignSnapshot> | undefined = rawSnapshots
    ? Object.fromEntries(
        Object.entries(rawSnapshots)
          .filter(([, s]) => Boolean(s && typeof s === 'object' && Array.isArray(s.pages)))
          .map(([k, s]) => {
            backfillBindings(s.pages);
            return [k, s];
          }),
      )
    : undefined;

  const fallbackData = parsed.data ?? defaultBulletinData();
  const church: ChurchInfoData = parsed.church ?? extractChurchInfo(fallbackData);
  const rotations: RotationGroup[] =
    Array.isArray(parsed.rotations) && parsed.rotations.length > 0
      ? parsed.rotations.map((r) => ({
          id: r.id || `rot-${uid()}`,
          title: String(r.title || '').trim() || '항목',
          members: Array.isArray(r.members) ? r.members.map(String) : [],
          activeIndex: typeof r.activeIndex === 'number' ? Math.max(0, r.activeIndex) : 0,
          auto: typeof r.auto === 'boolean' ? r.auto : true,
        }))
      : createDefaultRotations();
  const defaultVars = snapshotRotationVars(rotations);

  let rawBulletins: WeeklyBulletin[];
  let activeBulletinId: string;

  if (Array.isArray(parsed.bulletins) && parsed.bulletins.length > 0) {
    rawBulletins = parsed.bulletins;
    activeBulletinId =
      parsed.activeBulletinId && rawBulletins.some((b) => b.id === parsed.activeBulletinId)
        ? parsed.activeBulletinId
        : rawBulletins[0].id;
  } else if (Array.isArray(parsed.issues) && parsed.issues.length > 0) {
    rawBulletins = parsed.issues.map((it) =>
      extractWeeklyBulletin(it.data, it.id, it.updatedAt, { status: 'published', vars: { ...defaultVars } }),
    );
    activeBulletinId =
      parsed.activeIssueId && rawBulletins.some((b) => b.id === parsed.activeIssueId)
        ? parsed.activeIssueId
        : rawBulletins[0].id;
  } else {
    const first = extractWeeklyBulletin(fallbackData, 'b-1', parsed.updatedAt || Date.now(), {
      status: 'published',
      vars: { ...defaultVars },
    });
    rawBulletins = [first];
    activeBulletinId = first.id;
  }

  // Ensure every bulletin has a unique YYYYMMDD slug, status, designId, and vars snapshot
  const usedSlugs: string[] = [];
  const bulletins: WeeklyBulletin[] = rawBulletins.map((b) => {
    const candidate = b.slug && !usedSlugs.includes(b.slug) ? b.slug : formatSlugFromDate(b.date, usedSlugs);
    usedSlugs.push(candidate);
    const hasVars = b.vars && typeof b.vars === 'object' && Object.keys(b.vars).length > 0;
    return {
      ...b,
      slug: candidate,
      status: b.status === 'draft' ? 'draft' : 'published',
      designId: b.designId || 'active',
      vars: hasVars ? b.vars : { ...defaultVars },
    };
  });

  const active = bulletins.find((b) => b.id === activeBulletinId) ?? bulletins[0];
  const data = composeBulletinData(church, active);
  const palette = parsed.palette || ['#6f7548', '#a87d6f', '#f0ebe0', '#2b2a28', '#fbfaf6', '#ffffff'];

  // Guarantee the currently active design is registered in `customTemplates` (최근 내 디자인)
  let resolvedTemplateId = parsed.templateId || 'olive-classic';
  const hasActiveInLibrary = customTemplates.some((ct) => ct.id === resolvedTemplateId);
  if (!hasActiveInLibrary) {
    const yearPrefix = active.date?.slice(0, 4) || String(new Date().getFullYear());
    const migratedId = 'custom-active-migrated';
    const ts = parsed.updatedAt || Date.now();
    customTemplates.unshift({
      id: migratedId,
      name: `${yearPrefix} 사용 중인 주보 디자인`,
      season: '일반주일',
      palette: [...palette],
      pages: structuredClone(parsed.pages),
      baseTemplateId: resolvedTemplateId,
      createdAt: ts,
      updatedAt: ts,
    });
    resolvedTemplateId = migratedId;
  }

  return {
    version: 1,
    title: parsed.title || `${active.date} 주일예배 주보`,
    templateId: resolvedTemplateId,
    format: parsed.format || 'trifold-a4',
    foldWidths: parsed.foldWidths || [97, 100, 100],
    safeMargin: parsed.safeMargin ?? 5,
    backOffsetX: parsed.backOffsetX ?? 0,
    backOffsetY: parsed.backOffsetY ?? 0,
    palette,
    pages: parsed.pages,
    church,
    rotations,
    bulletins,
    activeBulletinId: active.id,
    data,
    uploads: Array.isArray(parsed.uploads) ? parsed.uploads : [],
    customTemplates,
    designSnapshots: designSnapshots && Object.keys(designSnapshots).length > 0 ? designSnapshots : undefined,
    updatedAt: parsed.updatedAt || Date.now(),
  };
}

export function loadDoc(): StudioDoc | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return normalizeStudioDoc(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function loadDocAsync(): Promise<StudioDoc | null> {
  const fromIdb = await idbLoadDoc();
  if (fromIdb) return normalizeStudioDoc(fromIdb);
  const fromLs = loadDoc();
  if (!fromLs) return null;
  const hydrated = await hydrateDocImages(fromLs);
  return normalizeStudioDoc(hydrated);
}

let saveTimer: number | null = null;
let pendingDoc: StudioDoc | null = null;
let pendingOnError: ((err: string) => void) | null = null;
let storageUsageListener: ((info: { label: string; totalBytes: number; imageCount: number }) => void) | null = null;

export function getStoredDocJsonBytes(): number {
  try {
    return (localStorage.getItem(STORAGE_KEY) || '').length;
  } catch {
    return 0;
  }
}

export function setStorageUsageListener(
  fn: ((info: { label: string; totalBytes: number; imageCount: number }) => void) | null,
) {
  storageUsageListener = fn;
}

/**
 * 이미지 원본은 IndexedDB `images` 스토어에 분리 저장하고,
 * 문서에는 경량 `idb-img://<id>` 참조만 남겨 localStorage/직렬화가 항상 수십 KB 이하(<0.2ms)로 유지된다.
 */
export function saveDoc(doc: StudioDoc, onError?: (err: string) => void): string {
  const { slim, newImages } = dehydrateDocImages(doc);
  let jsonBytes = 0;
  let lsErr = '';

  try {
    const serialized = JSON.stringify(slim);
    jsonBytes = serialized.length;
    localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    lsErr = '브라우저 저장 공간이 부족합니다. 불필요한 데이터를 정리하거나 JSON으로 백업해 주세요.';
  }

  void idbSaveDocWithImages(slim, newImages).then((ok) => {
    if (!ok && lsErr) {
      onError?.(lsErr);
    } else if (ok) {
      onError?.('');
    }
    if (storageUsageListener) {
      void getStorageSummary(jsonBytes).then((info) => storageUsageListener?.(info));
    }
  });

  return '';
}

export function flushPendingSave() {
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (!pendingDoc) return;
  const doc = pendingDoc;
  const cb = pendingOnError ?? undefined;
  pendingDoc = null;
  pendingOnError = null;
  const err = saveDoc(doc, cb);
  if (err) cb?.(err);
}

/** Non-blocking 300ms debounced persistence + IndexedDB image separation */
export function scheduleSaveDoc(doc: StudioDoc, onError?: (err: string) => void) {
  pendingDoc = doc;
  pendingOnError = onError ?? null;
  if (saveTimer !== null) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    const run = () => flushPendingSave();
    if ('requestIdleCallback' in window) {
      (window as unknown as { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback(
        run,
        { timeout: 600 },
      );
    } else {
      run();
    }
  }, 300);
}

export function readAndResizeImage(file: File, maxDim = 1600): Promise<{ src: string; w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      resolve({ src: canvas.toDataURL(mime, 0.84), w, h });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('이미지를 읽을 수 없습니다.'));
    };
    img.src = url;
  });
}
