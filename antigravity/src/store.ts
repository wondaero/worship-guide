import { idbLoadDoc, idbSaveDoc } from './idb';
import type { BulletinData, StudioDoc, StudioEl } from './types';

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
          { id: 'r1', kind: 'row', label: '예배시작기도', person: '김OO 집사', note: '1부: 이OO 집사' },
          { id: 'r2', kind: 'row', label: '찬양과 경배', person: '다 같 이', note: '' },
          { id: 'r3', kind: 'row', label: '헌금', person: '박OO 집사', note: '' },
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
      { id: 'sn1', a: '예배 안내', b: '최OO 집사' },
      { id: 'sn2', a: '대표 기도', b: '이OO 권사' },
      { id: 'sn3', a: '봉헌 위원', b: '정OO 집사' },
      { id: 'sn4', a: '청소 관리', b: '2목장' },
    ],
    cleaning: [
      { id: 'cl1', a: '본당', b: '1목장' },
      { id: 'cl2', a: '2층 로비', b: '2목장' },
      { id: 'cl3', a: '교육관', b: '청년부' },
      { id: 'cl4', a: '식당·주방', b: '여전도회' },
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
        '무엇보다도 하나님과의 친밀한 관계를 추구합니다.',
        '마음을 다하여 신령과 진정으로 예배하기를 소원합니다.',
        '말씀을 통해 예수님의 성품을 닮아가기를 추구합니다.',
        '서로 사랑하며 함께 세워지는 공동체를 이룹니다.',
        '다음 세대와 세계 선교를 위해 쓰임받기를 소망합니다.',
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

export function normalizeStudioDoc(raw: unknown): StudioDoc | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as StudioDoc;
  if (parsed.version !== 1 || !Array.isArray(parsed.pages)) return null;
  backfillBindings(parsed.pages);
  if (!Array.isArray(parsed.customTemplates)) parsed.customTemplates = [];
  for (const ct of parsed.customTemplates) backfillBindings(ct.pages);
  if (!Array.isArray(parsed.issues) || !parsed.issues.length) {
    const id = parsed.activeIssueId || 'issue-1';
    parsed.activeIssueId = id;
    parsed.issues = [
      {
        id,
        date: parsed.data.date,
        issue: parsed.data.issue,
        title: parsed.title,
        templateId: parsed.templateId,
        palette: parsed.palette,
        pages: parsed.pages,
        data: parsed.data,
        updatedAt: parsed.updatedAt || Date.now(),
      },
    ];
  } else {
    for (const it of parsed.issues) backfillBindings(it.pages);
  }
  return parsed;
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
  return loadDoc();
}

let saveTimer: number | null = null;
let pendingDoc: StudioDoc | null = null;
let pendingOnError: ((err: string) => void) | null = null;

/** Saves full document (including heavy archives & images) to IndexedDB, plus lightweight draft mirror to localStorage */
export function saveDoc(doc: StudioDoc): string {
  // 1. Primary unlimited async store in IndexedDB
  void idbSaveDoc(doc).then((ok) => {
    if (!ok) {
      // Fallback to localStorage error reporting only if both fail
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(doc));
        pendingOnError?.('');
      } catch {
        pendingOnError?.('브라우저 저장 공간을 확인하거나 JSON으로 백업해 주세요.');
      }
    }
  });
  // 2. Best-effort fast mirror in localStorage (skip heavy uploads/archive if it exceeds 5MB quota)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(doc));
  } catch {
    try {
      const lite: StudioDoc = { ...doc, uploads: [], issues: doc.issues?.slice(0, 1) };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lite));
    } catch {
      // IndexedDB holds the full copy safely
    }
  }
  return '';
}

export function flushPendingSave() {
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (!pendingDoc) return;
  const doc = pendingDoc;
  const cb = pendingOnError;
  pendingDoc = null;
  pendingOnError = null;
  const err = saveDoc(doc);
  cb?.(err);
}

/** Non-blocking debounced persistence using requestIdleCallback + IndexedDB so edits stay <1ms */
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
