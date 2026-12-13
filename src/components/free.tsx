/** 자유 배치(PPT식) 요소 정의와 렌더링 */
import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { Bulletin, El, ElType, FreeLayout, SectionId, Settings, Theme } from '../types';
import { fontStack } from '../theme';
import { dotDate, formatDate, issueOf, uid } from '../store';
import { Qr } from './Qr';
import {
  Announce, CleanTable, Cover, Essay, Goals, Guide, Message, NewsList, Order, Panel, ServeGrid, Services, StaffList, TimesTable, Vision, sectionVars,
} from './Blocks';

export const SHEET_W = 297;
export const SHEET_H = 210;

/* ---------- 데이터 칸 ---------- */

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
];

export function fieldValue(key: string, b: Bulletin, s: Settings): string {
  const m: Record<string, string> = {
    date: dotDate(b.date),
    dateKo: formatDate(b.date),
    issue: issueOf(b),
    sermonTitle: b.sermon.title,
    sermonSeries: b.sermon.series,
    sermonScripture: b.sermon.scripture,
    messageTitle: b.message.title,
    yearTitle: s.yearTitle,
    yearLead: s.yearLead,
    coverVerse: s.coverVerse,
    coverVerseRef: s.coverVerseRef,
    orderMotto: s.orderMotto,
    churchName: s.churchName,
    denomination: s.denomination,
    address: s.address,
    website: s.website,
    fax: s.fax,
    visionHeading: s.vision.heading,
    visionIntro: s.vision.intro,
  };
  return m[key] ?? '';
}

/** 목록형 데이터 칸. [키, 이름, 색을 가져올 영역] */
export const BLOCKS: [string, string, SectionId][] = [
  ['services', '예배 순서 목록', 'order'],
  ['news', '교회소식 목록', 'announce'],
  ['times', '예배 안내 시간표', 'guide'],
  ['serve', '다음주 섬김 카드', 'guide'],
  ['clean', '청소 안내 표', 'guide'],
  ['essay', '말씀 에세이 본문', 'message'],
  ['goals', '비전 목표 목록', 'vision'],
  ['staff', '교역자 목록', 'cover'],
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
    case 'goals': return <Goals s={s} />;
    case 'staff': return <StaffList s={s} />;
    case 'panel:guide': return <Guide b={b} s={s} />;
    case 'panel:announce': return <Announce b={b} s={s} />;
    case 'panel:cover': return <Cover b={b} s={s} qrBase={qrBase} />;
    case 'panel:vision': return <Vision s={s} />;
    case 'panel:order': return <Order b={b} s={s} />;
    case 'panel:message': return <Message b={b} s={s} />;
  }
  return null;
}

/* ---------- 새 요소 ---------- */

export function newEl(type: ElType, o: Partial<El> = {}): El {
  const base: El = {
    id: uid(), type, x: 20, y: 20, w: 50, h: 30, rot: 0, opacity: 1, locked: false,
    fill: '#a8887b', stroke: '#000000', strokeW: 0, radius: 0, src: '', text: '', key: '',
    font: 'Nanum Gothic', size: 10, color: '#2b2a28', align: 'left', bold: false, lh: 1.5, ls: 0, fit: false,
  };
  const byType: Partial<Record<ElType, Partial<El>>> = {
    ellipse: { w: 30, h: 30 },
    line: { w: 60, h: 4, stroke: '#2b2a28', strokeW: 0.4, fill: 'transparent' },
    text: { w: 60, h: 12, text: '글자를 입력하세요', fill: 'transparent' },
    field: { w: 70, h: 10, key: 'sermonTitle', fill: 'transparent', size: 14, bold: true },
    block: { w: 85, h: 80, key: 'services', fill: 'transparent', size: 8.2, fit: true },
    qr: { w: 20, h: 20, fill: 'transparent' },
    image: { fill: 'transparent' },
  };
  return { ...base, ...byType[type], ...o };
}

/** 지금의 6칸 디자인을 자유 배치 시작점으로 변환 */
export function panelsToFree(s: Settings): FreeLayout {
  const [a, b2, c] = s.print.outer;
  const panel = (key: string, x: number, w: number) => newEl('block', { key, x, y: 0, w, h: SHEET_H, size: 8.2, fit: false, locked: false });
  return {
    front: [panel('panel:guide', 0, a), panel('panel:announce', a, b2), panel('panel:cover', a + b2, c)],
    back: [panel('panel:vision', 0, c), panel('panel:order', c, b2), panel('panel:message', c + b2, a)],
  };
}

/* ---------- 렌더링 ---------- */

interface Ctx {
  b: Bulletin;
  s: Settings;
  theme: Theme;
  qrBase: string;
}

/** 넘치면 글자 크기를 줄이거나(fit) 넘침을 알린다 */
function useFit(el: El, ref: React.RefObject<HTMLDivElement>, deps: unknown[], onOverflow?: (id: string, over: boolean) => void) {
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const inner = box.firstElementChild as HTMLElement | null;
    if (!inner) return;
    let size = el.size;
    inner.style.fontSize = `${size}pt`;
    const over = () => inner.scrollHeight > box.clientHeight + 1 || inner.scrollWidth > box.clientWidth + 1;
    if (el.fit) {
      let guard = 0;
      while (over() && size > 4 && guard++ < 60) {
        size -= 0.25;
        inner.style.fontSize = `${size}pt`;
      }
    }
    onOverflow?.(el.id, over());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export function ElView({ el, ctx, onOverflow }: { el: El; ctx: Ctx; onOverflow?: (id: string, over: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const isText = el.type === 'text' || el.type === 'field' || el.type === 'block';
  useFit(el, ref, [el, ctx.b, ctx.s, ctx.theme], isText ? onOverflow : undefined);

  const box: CSSProperties = {
    left: `${el.x}mm`, top: `${el.y}mm`, width: `${el.w}mm`, height: `${el.h}mm`,
    transform: el.rot ? `rotate(${el.rot}deg)` : undefined, opacity: el.opacity,
  };
  const textStyle: CSSProperties = {
    fontFamily: fontStack(el.font), fontSize: `${el.size}pt`, color: el.color, textAlign: el.align,
    fontWeight: el.bold ? 700 : 400, lineHeight: el.lh, letterSpacing: `${el.ls}em`,
  };
  const shape: CSSProperties = {
    background: el.fill, border: el.strokeW ? `${el.strokeW}mm solid ${el.stroke}` : undefined, borderRadius: `${el.radius}mm`,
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
      body = <div className="el-line" style={{ height: `${Math.max(el.strokeW, 0.1)}mm`, background: el.stroke }} />;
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
        <div className="el-text" ref={ref} style={{ ...shape, borderRadius: `${el.radius}mm` }}>
          <div style={textStyle}>{el.type === 'text' ? el.text : fieldValue(el.key, ctx.b, ctx.s)}</div>
        </div>
      );
      break;
    case 'block': {
      const sec = blockSec(el.key);
      const content = blockContent(el.key, ctx.b, ctx.s, ctx.qrBase);
      body = el.key.startsWith('panel:') ? (
        <div className="el-text" ref={ref}>
          <div style={{ fontSize: `${el.size}pt`, height: '100%' }}>
            <Panel sec={sec} theme={ctx.theme}>{content}</Panel>
          </div>
        </div>
      ) : (
        <div className="el-text" ref={ref} style={{ ...shape, ...sectionVars(ctx.theme, sec), background: el.fill }}>
          <div style={{ fontSize: `${el.size}pt`, color: el.color, lineHeight: el.lh }}>{content}</div>
        </div>
      );
      break;
    }
  }
  return (
    <div className={`el el-${el.type}`} style={box} data-id={el.id}>
      {body}
    </div>
  );
}

export function FreeSheet({ els, ctx, children, onOverflow }: { els: El[]; ctx: Ctx; children?: ReactNode; onOverflow?: (id: string, over: boolean) => void }) {
  return (
    <>
      {els.map((el) => (
        <ElView key={el.id} el={el} ctx={ctx} onOverflow={onOverflow} />
      ))}
      {children}
    </>
  );
}
