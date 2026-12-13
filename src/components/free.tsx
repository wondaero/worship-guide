/** 자유 배치(피그마식) 요소: 정의, 트리 도우미, 렌더링 */
import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { Bulletin, El, ElType, FreeLayout, HeadingKey, SectionId, Settings, Theme } from '../types';
import { fontStack } from '../theme';
import { dotDate, formatDate, issueOf, uid } from '../store';
import { Qr } from './Qr';
import {
  Announce, ChurchInfo, CleanTable, Cover, Essay, Goals, Guide, Message, NewsList, Order, Panel, QrRow, ServeGrid, Services, StaffList,
  TimesTable, Vision, VisionBox, sectionVars,
} from './Blocks';

export const SHEET_W = 297;
export const SHEET_H = 210;

/* ---------- 데이터 칸 ---------- */

const HEAD_LABEL: Record<HeadingKey, string> = {
  worship: '예배 안내', notice: '다음주 섬김안내', service: '청소 안내', announce: '교회소식', vision: '교회비전', order: '예배 순서', message: '말씀 에세이',
};

export const FIELDS: [string, string][] = [
  ['date', '날짜 (2026.12.13)'],
  ['dateKo', '날짜 (2026년 12월 13일)'],
  ['issue', '호수'],
  ['sermonTitle', '설교 제목'],
  ['sermonSeries', '설교 시리즈'],
  ['sermonScripture', '설교 본문'],
  ['messageTitle', '에세이 제목'],
  ['yearTitle', '올해 주제'],
  ['yearLead', '주제 앞 문구'],
  ['coverVerse', '표지 말씀'],
  ['coverVerseRef', '표지 말씀 장절'],
  ['orderMotto', '예배 순서 표어'],
  ['churchName', '교회 이름'],
  ['denomination', '교단'],
  ['address', '주소'],
  ['website', '홈페이지'],
  ['fax', '팩스'],
  ['visionHeading', '비전 머리말'],
  ['visionIntro', '비전 소개'],
  ...(Object.keys(HEAD_LABEL) as HeadingKey[]).map((k) => [`h:${k}`, `영역 제목: ${HEAD_LABEL[k]}`] as [string, string]),
];

export function fieldValue(key: string, b: Bulletin, s: Settings): string {
  if (key.startsWith('h:')) {
    const h = s.headings[key.slice(2) as HeadingKey];
    return h ? `${h.ko}  ${h.en}` : '';
  }
  const m: Record<string, string> = {
    date: dotDate(b.date), dateKo: formatDate(b.date), issue: issueOf(b),
    sermonTitle: b.sermon.title, sermonSeries: b.sermon.series, sermonScripture: b.sermon.scripture, messageTitle: b.message.title,
    yearTitle: s.yearTitle, yearLead: s.yearLead, coverVerse: s.coverVerse, coverVerseRef: s.coverVerseRef, orderMotto: s.orderMotto,
    churchName: s.churchName, denomination: s.denomination, address: s.address, website: s.website, fax: s.fax,
    visionHeading: s.vision.heading, visionIntro: s.vision.intro,
  };
  return m[key] ?? '';
}

/** 목록형 데이터 칸. [키, 이름, 기본 색 영역] */
export const BLOCKS: [string, string, SectionId][] = [
  ['services', '예배 순서 목록', 'order'],
  ['news', '교회소식 목록', 'announce'],
  ['times', '예배 안내 시간표', 'guide'],
  ['serve', '다음주 섬김 카드', 'guide'],
  ['clean', '청소 안내 표', 'guide'],
  ['essay', '말씀 에세이 본문', 'message'],
  ['visionBox', '비전 소개 상자', 'vision'],
  ['goals', '비전 목표 목록', 'vision'],
  ['church', '교회 정보 (이름·교역자·주소)', 'cover'],
  ['staff', '교역자 목록', 'cover'],
  ['qrs', 'QR 묶음', 'cover'],
  ['panel:guide', '칸 통째로: 예배안내·섬김·청소', 'guide'],
  ['panel:announce', '칸 통째로: 교회소식', 'announce'],
  ['panel:cover', '칸 통째로: 앞표지', 'cover'],
  ['panel:vision', '칸 통째로: 교회비전', 'vision'],
  ['panel:order', '칸 통째로: 예배 순서', 'order'],
  ['panel:message', '칸 통째로: 말씀 에세이', 'message'],
];
const blockSec = (key: string): SectionId => BLOCKS.find((x) => x[0] === key)?.[2] ?? 'order';

function blockContent(key: string, b: Bulletin, s: Settings, qrBase: string): ReactNode {
  switch (key) {
    case 'services': return <Services b={b} />;
    case 'news': return <NewsList b={b} s={s} />;
    case 'times': return <TimesTable s={s} />;
    case 'serve': return <ServeGrid b={b} />;
    case 'clean': return <CleanTable b={b} />;
    case 'essay': return <Essay b={b} />;
    case 'visionBox': return <VisionBox s={s} />;
    case 'goals': return <Goals s={s} />;
    case 'church': return <ChurchInfo s={s} />;
    case 'staff': return <StaffList s={s} />;
    case 'qrs': return <QrRow s={s} qrBase={qrBase} />;
    case 'panel:guide': return <Guide b={b} s={s} />;
    case 'panel:announce': return <Announce b={b} s={s} />;
    case 'panel:cover': return <Cover b={b} s={s} qrBase={qrBase} />;
    case 'panel:vision': return <Vision s={s} />;
    case 'panel:order': return <Order b={b} s={s} />;
    case 'panel:message': return <Message b={b} s={s} />;
  }
  return null;
}

/* ---------- 테마 색 토큰 ---------- */

export const TOKENS: [string, string][] = [
  ['@accent', '테마 강조색'],
  ['@accent2', '테마 보조색'],
  ['@soft', '테마 흐린색'],
  ['@fg', '테마 글자색'],
  ['@bg', '테마 배경색'],
];
export function col(c: string, theme: Theme, sec: SectionId = 'order'): string {
  if (!c.startsWith('@')) return c;
  const st = theme.sections[sec];
  const m: Record<string, string> = { '@accent': st.accent, '@accent2': st.accent2, '@soft': st.soft, '@fg': st.fg, '@bg': st.bg };
  return m[c] ?? '#000000';
}

/* ---------- 요소 만들기 ---------- */

export const DEF: Omit<El, 'id' | 'type'> = {
  x: 20, y: 20, w: 50, h: 30, rot: 0, opacity: 1, locked: false,
  fill: '#a8887b', stroke: '#000000', strokeW: 0, radius: 0, src: '', text: '', key: '',
  font: 'Nanum Gothic', size: 10, color: '#2b2a28', align: 'left', bold: false, lh: 1.5, ls: 0, fit: false,
  dir: 'v', gap: 3, padX: 0, padY: 0, alignItems: 'stretch', justify: 'start', wMode: 'fixed', hMode: 'fixed', valign: 'top',
};

export function fixEl(e: El): El {
  const n: El = { ...DEF, ...e };
  if (n.children) n.children = n.children.map(fixEl);
  return n;
}
export const fixLayout = (l: FreeLayout): FreeLayout => ({ front: l.front.map(fixEl), back: l.back.map(fixEl) });

export const isTexty = (t: ElType) => t === 'text' || t === 'field' || t === 'block' || t === 'frame';

export function newEl(type: ElType, o: Partial<El> = {}): El {
  const byType: Partial<Record<ElType, Partial<El>>> = {
    ellipse: { w: 30, h: 30 },
    line: { w: 60, h: 4, stroke: '#2b2a28', strokeW: 0.4, fill: 'transparent' },
    text: { w: 60, h: 12, text: '글자를 입력하세요', fill: 'transparent' },
    field: { w: 70, h: 10, key: 'sermonTitle', fill: 'transparent', size: 14, bold: true },
    block: { w: 85, h: 80, key: 'services', fill: 'transparent', size: 8.2, fit: true },
    qr: { w: 20, h: 20, fill: 'transparent' },
    image: { fill: 'transparent' },
    frame: { w: 90, h: 120, fill: 'transparent', padX: 4, padY: 4, gap: 3, children: [] },
    group: { fill: 'transparent', children: [] },
  };
  return { ...DEF, id: uid(), type, ...byType[type], ...o };
}

/** 프레임 안에 들어갈 때 크기 방식 */
export function flowModes(e: El): El {
  return isTexty(e.type) ? { ...e, wMode: 'fill', hMode: 'hug', rot: 0 } : { ...e, wMode: 'fixed', hMode: 'fixed', rot: 0 };
}

export const reid = (e: El): El => ({ ...e, id: uid(), children: e.children?.map(reid) });

/* ---------- 트리 도우미 ---------- */

export interface Found {
  el: El;
  parent: El | null;
  list: El[];
  index: number;
}
export function findEl(list: El[], id: string, parent: El | null = null): Found | null {
  for (const [i, e] of list.entries()) {
    if (e.id === id) return { el: e, parent, list, index: i };
    if (e.children) {
      const r = findEl(e.children, id, e);
      if (r) return r;
    }
  }
  return null;
}
export function pathTo(list: El[], id: string): El[] {
  for (const e of list) {
    if (e.id === id) return [e];
    if (e.children) {
      const p = pathTo(e.children, id);
      if (p.length) return [e, ...p];
    }
  }
  return [];
}
export function updateIn(list: El[], id: string, fn: (e: El) => El): El[] {
  return list.map((e) => (e.id === id ? fn(e) : e.children ? { ...e, children: updateIn(e.children, id, fn) } : e));
}
export function removeIn(list: El[], ids: string[]): El[] {
  return list.filter((e) => !ids.includes(e.id)).map((e) => (e.children ? { ...e, children: removeIn(e.children, ids) } : e));
}
/** parentId가 null이면 최상위에 넣는다 */
export function insertIn(list: El[], parentId: string | null, els: El[], index?: number): El[] {
  if (parentId === null) {
    const n = [...list];
    n.splice(index ?? n.length, 0, ...els);
    return n;
  }
  return list.map((e) => {
    if (e.id === parentId) {
      const c = [...(e.children ?? [])];
      c.splice(index ?? c.length, 0, ...els);
      return { ...e, children: c };
    }
    return e.children ? { ...e, children: insertIn(e.children, parentId, els, index) } : e;
  });
}
export function flatten(list: El[]): El[] {
  return list.flatMap((e) => [e, ...(e.children ? flatten(e.children) : [])]);
}
/** 그룹 크기를 자식에 맞추고 자식 좌표를 그룹 기준으로 다시 잡는다 */
export function normGroups(list: El[]): El[] {
  return list.map((e) => {
    if (!e.children) return e;
    const children = normGroups(e.children);
    if (e.type !== 'group' || !children.length) return { ...e, children };
    const minX = Math.min(...children.map((c) => c.x));
    const minY = Math.min(...children.map((c) => c.y));
    const maxX = Math.max(...children.map((c) => c.x + c.w));
    const maxY = Math.max(...children.map((c) => c.y + c.h));
    return {
      ...e, x: e.x + minX, y: e.y + minY, w: maxX - minX, h: maxY - minY,
      children: children.map((c) => ({ ...c, x: c.x - minX, y: c.y - minY })),
    };
  });
}

/* ---------- 기본 디자인 → 프레임 구조 ---------- */

export function panelsToFrames(s: Settings, theme: Theme): FreeLayout {
  const [a, b2, c] = s.print.outer;
  const pill = (k: HeadingKey, sec: SectionId) =>
    newEl('field', { key: `h:${k}`, sec, fill: '@accent', color: '#ffffff', radius: 50, padX: 4, padY: 1.3, size: 9.5, bold: true, wMode: 'fill', hMode: 'hug', lh: 1.3 });
  const blk = (key: string, sec: SectionId, o: Partial<El> = {}) => newEl('block', { key, sec, fill: 'transparent', size: 8.2, wMode: 'fill', hMode: 'hug', fit: false, ...o });
  const fld = (key: string, sec: SectionId, o: Partial<El> = {}) =>
    newEl('field', { key, sec, fill: 'transparent', size: 8.2, bold: false, color: '@fg', wMode: 'fill', hMode: 'hug', ...o });
  const tag = (key: string) =>
    newEl('field', { key, sec: 'cover', fill: '@accent', color: '#ffffff', radius: 50, padX: 2.4, padY: 0.5, size: 7, wMode: 'hug', hMode: 'hug', lh: 1.4 });
  const frame = (x: number, w: number, sec: SectionId, children: El[], o: Partial<El> = {}) =>
    newEl('frame', { x, y: 0, w, h: SHEET_H, sec, fill: '@bg', padX: 7, padY: 9, gap: 3.2, alignItems: 'stretch', children, fit: true, ...o });

  return {
    front: [
      frame(0, a, 'guide', [pill('worship', 'guide'), blk('times', 'guide'), pill('notice', 'guide'), blk('serve', 'guide'), pill('service', 'guide'), blk('clean', 'guide')]),
      frame(a, b2, 'announce', [pill('announce', 'announce'), blk('news', 'announce')]),
      frame(a + b2, c, 'cover', [
        newEl('frame', { sec: 'cover', dir: 'h', justify: 'between', alignItems: 'center', wMode: 'fill', hMode: 'hug', fill: 'transparent', padX: 0, padY: 0, gap: 2, children: [tag('issue'), tag('date')] }),
        fld('yearTitle', 'cover', { font: theme.handFont, size: 20, align: 'center', lh: 1.1 }),
        fld('yearLead', 'cover', { size: 7.8, align: 'center' }),
        fld('coverVerse', 'cover', { font: theme.brushFont, size: 29, color: '@accent', align: 'center', hMode: 'fill', valign: 'middle', lh: 1.2, fit: true }),
        fld('coverVerseRef', 'cover', { size: 7.8, align: 'center' }),
        blk('church', 'cover'),
        blk('qrs', 'cover'),
      ], { gap: 2 }),
    ],
    back: [
      frame(0, c, 'vision', [pill('vision', 'vision'), blk('visionBox', 'vision'), blk('goals', 'vision')]),
      frame(c, b2, 'order', [pill('order', 'order'), fld('orderMotto', 'order', { font: theme.handFont, size: 14, align: 'center' }), blk('services', 'order')]),
      frame(c + b2, a, 'message', [pill('message', 'message'), fld('messageTitle', 'message', { bold: true, size: 9.5 }), blk('essay', 'message')]),
    ],
  };
}

/* ---------- 렌더링 ---------- */

export interface Ctx {
  b: Bulletin;
  s: Settings;
  theme: Theme;
  qrBase: string;
}
interface Flow {
  dir: 'v' | 'h';
  align: El['alignItems'];
}
type OnOver = (id: string, over: boolean) => void;

const FLEX: Record<string, string> = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch', between: 'space-between' };
const VAL: Record<string, string> = { top: 'flex-start', middle: 'center', bottom: 'flex-end' };

/** 넘침 측정 + 자동 축소. 글상자는 글자 크기를, 프레임은 전체 배율(zoom)을 줄인다 */
function useFit(el: El, ref: React.RefObject<HTMLDivElement>, deps: unknown[], onOverflow?: OnOver) {
  useLayoutEffect(() => {
    const box0 = ref.current;
    if (!box0 || !box0.firstElementChild) return;
    let alive = true;
    let lastW = -1, lastH = -1;
    const run = () => {
      const box = ref.current;
      const inner = box?.firstElementChild as HTMLElement | null;
      if (!alive || !box || !inner) return;
      lastW = box.clientWidth; lastH = box.clientHeight;
      measure(box, inner);
    };
    // 글꼴 로딩·주변 크기 변화(채우기 모드) 뒤에도 다시 맞춘다
    const ro = new ResizeObserver(() => {
      const box = ref.current;
      if (box && (box.clientWidth !== lastW || box.clientHeight !== lastH)) run();
    });
    ro.observe(box0);
    run();
    document.fonts?.ready.then(run);
    return () => { alive = false; ro.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  function measure(box: HTMLDivElement, inner: HTMLElement) {
    if (el.type === 'frame') {
      inner.style.zoom = '';
      inner.style.width = '';
      inner.style.height = '';
      const over = () => inner.scrollHeight > inner.clientHeight + 1 || inner.scrollWidth > inner.clientWidth + 1;
      if (el.fit && el.hMode !== 'hug') {
        let z = 1;
        while (over() && z > 0.5) {
          z -= 0.02;
          inner.style.zoom = String(z);
          inner.style.width = `${box.clientWidth / z}px`;
          inner.style.height = `${box.clientHeight / z}px`;
        }
      }
      onOverflow?.(el.id, el.hMode !== 'hug' && over());
      return;
    }
    let size = el.size;
    inner.style.fontSize = `${size}pt`;
    const over = () => box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1;
    if (el.fit) {
      let guard = 0;
      while (over() && size > 4 && guard++ < 80) {
        size -= 0.25;
        inner.style.fontSize = `${size}pt`;
      }
    }
    onOverflow?.(el.id, over());
  }
}

export function ElView({ el, ctx, flow, onOverflow }: { el: El; ctx: Ctx; flow?: Flow; onOverflow?: OnOver }) {
  const ref = useRef<HTMLDivElement>(null);
  const measurable = isTexty(el.type);
  useFit(el, ref, [el, ctx.b, ctx.s, ctx.theme], measurable ? onOverflow : undefined);
  const c = (v: string) => col(v, ctx.theme, el.sec);

  const hugW = !!flow && el.wMode === 'hug';
  const hugH = !!flow && el.hMode === 'hug';
  let box: CSSProperties;
  if (!flow) {
    box = { position: 'absolute', left: `${el.x}mm`, top: `${el.y}mm`, width: `${el.w}mm`, height: `${el.h}mm` };
  } else {
    const main = flow.dir === 'v' ? el.hMode : el.wMode;
    const cross = flow.dir === 'v' ? el.wMode : el.hMode;
    box = { position: 'relative', flex: main === 'fill' ? '1 1 0' : '0 0 auto' };
    if (el.wMode === 'fixed') box.width = `${el.w}mm`;
    if (el.hMode === 'fixed') box.height = `${el.h}mm`;
    if (main === 'fill') {
      if (flow.dir === 'v') box.minHeight = 0;
      else box.minWidth = 0;
    }
    box.alignSelf = cross === 'fill' ? 'stretch' : flow.align === 'stretch' ? 'flex-start' : undefined;
  }
  box.opacity = el.opacity;
  if (el.rot) box.transform = `rotate(${el.rot}deg)`;

  const shape: CSSProperties = {
    background: c(el.fill), border: el.strokeW ? `${el.strokeW}mm solid ${c(el.stroke)}` : undefined, borderRadius: `${el.radius}mm`,
  };
  const hug = hugW || hugH;
  const textBox: CSSProperties = {
    ...shape, padding: `${el.padY}mm ${el.padX}mm`, justifyContent: VAL[el.valign],
    ...(hug ? { position: 'relative', inset: 'auto', height: hugH ? 'auto' : '100%' } : {}),
  };
  const textStyle: CSSProperties = {
    fontFamily: fontStack(el.font), fontSize: `${el.size}pt`, color: c(el.color), textAlign: el.align,
    fontWeight: el.bold ? 700 : 400, lineHeight: el.lh, letterSpacing: `${el.ls}em`,
  };

  let body: ReactNode = null;
  switch (el.type) {
    case 'rect':
      body = <div className="el-fill" style={shape} />;
      break;
    case 'ellipse':
      body = <div className="el-fill" style={{ ...shape, borderRadius: '50%' }} />;
      break;
    case 'line':
      body = <div className="el-line" style={{ height: `${Math.max(el.strokeW, 0.1)}mm`, background: c(el.stroke) }} />;
      break;
    case 'image':
      body = el.src ? <img className="el-img" src={el.src} alt="" draggable={false} /> : <div className="el-empty">이미지</div>;
      break;
    case 'qr': {
      const url = ctx.s.links.find((l) => l.id === el.key)?.url || ctx.qrBase;
      body = <Qr url={url} size={Math.round((el.w / 25.4) * 96)} />;
      break;
    }
    case 'text':
    case 'field':
      body = (
        <div className="el-text" ref={ref} style={textBox}>
          <div style={textStyle}>{el.type === 'text' ? el.text : fieldValue(el.key, ctx.b, ctx.s)}</div>
        </div>
      );
      break;
    case 'block': {
      const sec = el.sec ?? blockSec(el.key);
      const content = blockContent(el.key, ctx.b, ctx.s, ctx.qrBase);
      body = el.key.startsWith('panel:') ? (
        <div className="el-text" ref={ref} style={hug ? textBox : undefined}>
          <div style={{ fontSize: `${el.size}pt`, height: '100%' }}>
            <Panel sec={sec} theme={ctx.theme}>{content}</Panel>
          </div>
        </div>
      ) : (
        <div className="el-text el-blk" ref={ref} style={{ ...sectionVars(ctx.theme, sec), ...textBox, background: c(el.fill) }}>
          <div style={{ fontSize: `${el.size}pt`, color: c(el.color), lineHeight: el.lh }}>{content}</div>
        </div>
      );
      break;
    }
    case 'frame': {
      const inner: CSSProperties = {
        display: 'flex', flexDirection: el.dir === 'v' ? 'column' : 'row', gap: `${el.gap}mm`, padding: `${el.padY}mm ${el.padX}mm`,
        alignItems: FLEX[el.alignItems], justifyContent: FLEX[el.justify], boxSizing: 'border-box',
        ...(el.sec ? sectionVars(ctx.theme, el.sec) : {}), background: 'transparent',
      };
      body = (
        <div className={`el-frame${hug ? ' hug' : ''}`} ref={ref} style={shape}>
          <div className={`fr-in${hugW ? ' hw' : ''}${hugH ? ' hh' : ''}`} style={inner}>
            {(el.children ?? []).map((ch) => (
              <ElView key={ch.id} el={ch} ctx={ctx} flow={{ dir: el.dir, align: el.alignItems }} onOverflow={onOverflow} />
            ))}
          </div>
        </div>
      );
      break;
    }
    case 'group':
      body = (el.children ?? []).map((ch) => <ElView key={ch.id} el={ch} ctx={ctx} onOverflow={onOverflow} />);
      break;
  }
  return (
    <div className={`el el-${el.type}${flow ? ' flow' : ''}`} style={box} data-id={el.id}>
      {body}
    </div>
  );
}

export function FreeSheet({ els, ctx, onOverflow }: { els: El[]; ctx: Ctx; onOverflow?: OnOver }) {
  return (
    <>
      {els.map((el) => (
        <ElView key={el.id} el={fixEl(el)} ctx={ctx} onOverflow={onOverflow} />
      ))}
    </>
  );
}
