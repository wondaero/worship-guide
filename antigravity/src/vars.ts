import type { BulletinData, RotationGroup, StudioDoc, StudioEl, StudioPage, WeeklyBulletin } from './types';

const VAR_RE = /\{\{\s*([^}]+?)\s*\}\}/g;

/** 기본 제공 가짜(샘플) 로테이션 기준표 — 개인정보 보호 규칙 준수 */
export function createDefaultRotations(): RotationGroup[] {
  return [
    {
      id: 'rot-pray',
      title: '대표기도',
      members: ['김OO 집사', '이OO 권사', '박OO 집사', '최OO 장로'],
      activeIndex: 0,
      auto: true,
    },
    {
      id: 'rot-offer',
      title: '헌금위원',
      members: ['박OO 집사', '정OO 집사', '윤OO 집사', '강OO 권사'],
      activeIndex: 0,
      auto: true,
    },
    {
      id: 'rot-guide',
      title: '예배안내',
      members: ['최OO 집사', '한OO 집사', '오OO 권사', '서OO 집사'],
      activeIndex: 0,
      auto: true,
    },
    {
      id: 'rot-clean-mgr',
      title: '청소관리',
      members: ['1목장', '2목장', '3목장', '4목장'],
      activeIndex: 1,
      auto: true,
    },
    {
      id: 'rot-clean-main',
      title: '본당청소',
      members: ['1목장', '2목장', '3목장', '4목장'],
      activeIndex: 0,
      auto: true,
    },
    {
      id: 'rot-clean-lobby',
      title: '로비청소',
      members: ['2목장', '3목장', '4목장', '1목장'],
      activeIndex: 0,
      auto: true,
    },
    {
      id: 'rot-clean-edu',
      title: '교육관청소',
      members: ['청년부', '중고등부', '유초등부'],
      activeIndex: 0,
      auto: false, // 고정 예시
    },
    {
      id: 'rot-clean-kitchen',
      title: '식당청소',
      members: ['여전도회', '남선교회'],
      activeIndex: 0,
      auto: false, // 고정 예시
    },
  ];
}

/** 날짜(YYYY-MM-DD)에서 교인 뷰어용 슬러그(YYYYMMDD) 생성 + 같은 날 중복 시 -2, -3 부여 */
export function formatSlugFromDate(dateStr: string, existingSlugs: string[] = []): string {
  const digits = (dateStr || '').replace(/\D/g, '');
  const base = digits.length >= 8 ? digits.slice(0, 8) : new Date().toISOString().slice(0, 10).replace(/-/g, '');
  if (!existingSlugs.includes(base)) return base;
  let seq = 2;
  while (existingSlugs.includes(`${base}-${seq}`)) seq += 1;
  return `${base}-${seq}`;
}

/** 로테이션 배열에서 현재 활성화된 값 스냅샷 추출 */
export function snapshotRotationVars(rotations: RotationGroup[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const r of rotations) {
    const key = r.title.trim();
    if (!key) continue;
    const idx = r.members.length > 0 ? Math.min(Math.max(0, r.activeIndex), r.members.length - 1) : 0;
    map[key] = r.members[idx] ?? '';
  }
  return map;
}

/** 다음 주 주보 생성 시: auto=true 항목만 +1 순환, auto=false는 현재 사람 고정 */
export function advanceRotationsForNextWeek(rotations: RotationGroup[]): {
  nextRotations: RotationGroup[];
  snapshotVars: Record<string, string>;
} {
  const nextRotations = rotations.map((r) => {
    if (!r.auto || r.members.length === 0) return { ...r };
    const nextIndex = (r.activeIndex + 1) % r.members.length;
    return { ...r, activeIndex: nextIndex };
  });
  return {
    nextRotations,
    snapshotVars: snapshotRotationVars(nextRotations),
  };
}

/** 기본 내장 변수 + 주보별 로테이션 스냅샷을 합친 최종 {{변수}} 맵 */
export function buildVarMap(data: BulletinData, bulletinVars?: Record<string, string>): Record<string, string> {
  const base: Record<string, string> = {
    날짜: data.date ? data.date.replace(/-/g, '.') : '',
    호수: data.issue || '',
    설교제목: data.sermon?.title || '',
    설교본문: data.sermon?.scripture || '',
    설교자: data.sermon?.preacher || '',
    설교시리즈: data.sermon?.series || '',
    교회명: data.churchName || '',
    올해주제: data.yearTitle || '',
    표지말씀: data.coverVerse || '',
    말씀장절: data.coverVerseRef || '',
  };
  const custom = bulletinVars ?? data.vars ?? {};
  for (const [k, v] of Object.entries(custom)) {
    const key = k.trim();
    if (key) base[key] = v ?? '';
  }
  return base;
}

/** 데이터 블록 삽입용 예약 토큰 (로테이션 미등록 경고 대상에서 제외) */
const RESERVED_BLOCK_TOKENS = new Set(['통장안내', '헌금계좌']);

/** 문자열 내 {{변수명}}을 치환 (양쪽 공백 무시, 매칭 안 되면 원문 유지해 경고 감지 가능) */
export function resolveVars(text: string | undefined, varMap: Record<string, string>): string {
  if (!text || !text.includes('{{')) return text ?? '';
  return text.replace(VAR_RE, (full, rawKey: string) => {
    const key = rawKey.trim();
    if (RESERVED_BLOCK_TOKENS.has(key)) return full;
    if (Object.prototype.hasOwnProperty.call(varMap, key)) {
      return varMap[key];
    }
    return full;
  });
}

/** 치환되지 않고 남아있는 {{변수명}} 목록 반환 (오타/삭제된 타이틀 경고용) */
export function findUnresolvedVars(text: string | undefined, varMap: Record<string, string>): string[] {
  if (!text || !text.includes('{{')) return [];
  const missing = new Set<string>();
  let m: RegExpExecArray | null;
  const re = new RegExp(VAR_RE.source, 'g');
  while ((m = re.exec(text)) !== null) {
    const key = m[1].trim();
    if (RESERVED_BLOCK_TOKENS.has(key)) continue;
    if (!Object.prototype.hasOwnProperty.call(varMap, key)) {
      missing.add(key);
    }
  }
  return Array.from(missing);
}

/** 주보 데이터 전체(예배순서·소식·섬김·청소·에세이·설교)에 {{변수}} 치환 적용 — 종이 캔버스·모바일 뷰어 공통 사용 */
export function resolveBulletinDataVars(data: BulletinData, varMap?: Record<string, string>): BulletinData {
  const vm = varMap ?? buildVarMap(data);
  return {
    ...data,
    yearTitle: resolveVars(data.yearTitle, vm),
    yearLead: resolveVars(data.yearLead, vm),
    coverVerse: resolveVars(data.coverVerse, vm),
    coverVerseRef: resolveVars(data.coverVerseRef, vm),
    orderMotto: resolveVars(data.orderMotto, vm),
    sermon: {
      series: resolveVars(data.sermon.series, vm),
      title: resolveVars(data.sermon.title, vm),
      scripture: resolveVars(data.sermon.scripture, vm),
      preacher: resolveVars(data.sermon.preacher, vm),
    },
    services: data.services.map((svc) => ({
      ...svc,
      name: resolveVars(svc.name, vm),
      rows: svc.rows.map((r) => ({
        ...r,
        label: resolveVars(r.label, vm),
        person: resolveVars(r.person, vm),
        note: resolveVars(r.note, vm),
      })),
    })),
    news: data.news.map((n) => ({
      ...n,
      title: resolveVars(n.title, vm),
      body: resolveVars(n.body, vm),
    })),
    serveNext: data.serveNext.map((p) => ({
      ...p,
      a: resolveVars(p.a, vm),
      b: resolveVars(p.b, vm),
    })),
    cleaning: data.cleaning.map((p) => ({
      ...p,
      a: resolveVars(p.a, vm),
      b: resolveVars(p.b, vm),
    })),
    message: {
      title: resolveVars(data.message.title, vm),
      body: resolveVars(data.message.body, vm),
    },
  };
}

/** 문서 내 현재 페이지들과 활성 주보에서 치환되지 않은 {{...}} 변수 전체 수집 */
export function collectDocUnresolvedVars(pages: StudioPage[], data: BulletinData): string[] {
  const vm = buildVarMap(data);
  const found = new Set<string>();
  const scan = (s?: string) => {
    for (const k of findUnresolvedVars(s, vm)) found.add(k);
  };
  const scanEls = (els: StudioEl[]) => {
    for (const el of els) {
      if (el.hidden) continue;
      if (el.type === 'text') scan(el.dataField ? String(data[el.dataField] ?? '') : el.text);
      if (el.type === 'table' && el.tableData?.rows) {
        for (const row of el.tableData.rows) {
          for (const cell of row) scan(cell);
        }
      }
      if (el.children) scanEls(el.children);
    }
  };
  pages.forEach((p) => scanEls(p.elements));
  scan(data.sermon.title);
  scan(data.sermon.scripture);
  scan(data.sermon.preacher);
  scan(data.sermon.series);
  data.services.forEach((s) => {
    scan(s.name);
    s.rows.forEach((r) => {
      scan(r.label);
      scan(r.person);
      scan(r.note);
    });
  });
  data.news.forEach((n) => {
    scan(n.title);
    scan(n.body);
  });
  data.serveNext.forEach((p) => {
    scan(p.a);
    scan(p.b);
  });
  data.cleaning.forEach((p) => {
    scan(p.a);
    scan(p.b);
  });
  scan(data.message.title);
  scan(data.message.body);
  return Array.from(found);
}

/** 로테이션 타이틀 변경 시: 디자인 텍스트 + 표 셀 + 현재 활성 주보의 {{oldTitle}} → {{newTitle}} 일괄 변경 (지난 히스토리는 유지) */
function replaceVarNameInText(text: string, oldKey: string, newKey: string): string {
  if (!text || !text.includes('{{')) return text;
  return text.replace(VAR_RE, (full, rawKey: string) => (rawKey.trim() === oldKey ? `{{${newKey}}}` : full));
}

function replaceVarInEls(els: StudioEl[], oldKey: string, newKey: string): StudioEl[] {
  return els.map((el) => {
    let next = el;
    if (el.text && el.text.includes('{{')) {
      const replaced = replaceVarNameInText(el.text, oldKey, newKey);
      if (replaced !== el.text) next = { ...next, text: replaced };
    }
    if (el.type === 'table' && el.tableData?.rows) {
      let tableChanged = false;
      const nextRows = el.tableData.rows.map((row) =>
        row.map((cell) => {
          const replaced = replaceVarNameInText(cell, oldKey, newKey);
          if (replaced !== cell) tableChanged = true;
          return replaced;
        }),
      );
      if (tableChanged) {
        next = { ...next, tableData: { ...el.tableData, rows: nextRows } };
      }
    }
    if (el.children) {
      const nextKids = replaceVarInEls(el.children, oldKey, newKey);
      if (nextKids !== el.children) next = { ...next, children: nextKids };
    }
    return next;
  });
}

function replaceVarInBulletin(b: WeeklyBulletin, oldKey: string, newKey: string): WeeklyBulletin {
  const nextVars = { ...(b.vars || {}) };
  if (Object.prototype.hasOwnProperty.call(nextVars, oldKey)) {
    nextVars[newKey] = nextVars[oldKey];
    delete nextVars[oldKey];
  }
  return {
    ...b,
    vars: nextVars,
    sermon: {
      series: replaceVarNameInText(b.sermon.series, oldKey, newKey),
      title: replaceVarNameInText(b.sermon.title, oldKey, newKey),
      scripture: replaceVarNameInText(b.sermon.scripture, oldKey, newKey),
      preacher: replaceVarNameInText(b.sermon.preacher, oldKey, newKey),
    },
    services: b.services.map((s) => ({
      ...s,
      name: replaceVarNameInText(s.name, oldKey, newKey),
      rows: s.rows.map((r) => ({
        ...r,
        label: replaceVarNameInText(r.label, oldKey, newKey),
        person: replaceVarNameInText(r.person, oldKey, newKey),
        note: replaceVarNameInText(r.note, oldKey, newKey),
      })),
    })),
    news: b.news.map((n) => ({
      ...n,
      title: replaceVarNameInText(n.title, oldKey, newKey),
      body: replaceVarNameInText(n.body, oldKey, newKey),
    })),
    serveNext: b.serveNext.map((p) => ({
      ...p,
      a: replaceVarNameInText(p.a, oldKey, newKey),
      b: replaceVarNameInText(p.b, oldKey, newKey),
    })),
    cleaning: b.cleaning.map((p) => ({
      ...p,
      a: replaceVarNameInText(p.a, oldKey, newKey),
      b: replaceVarNameInText(p.b, oldKey, newKey),
    })),
    message: {
      title: replaceVarNameInText(b.message.title, oldKey, newKey),
      body: replaceVarNameInText(b.message.body, oldKey, newKey),
    },
  };
}

export function renameRotationVarInDoc(doc: StudioDoc, oldTitle: string, newTitle: string): StudioDoc {
  const oldKey = oldTitle.trim();
  const newKey = newTitle.trim();
  if (!oldKey || !newKey || oldKey === newKey) return doc;
  const pages = doc.pages.map((p) => ({
    ...p,
    elements: replaceVarInEls(p.elements, oldKey, newKey),
  }));
  const bulletins = doc.bulletins.map((b) =>
    b.id === doc.activeBulletinId ? replaceVarInBulletin(b, oldKey, newKey) : b,
  );
  return { ...doc, pages, bulletins };
}
