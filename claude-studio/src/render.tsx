import QRCode from 'qrcode';
import { CSSProperties, ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { fmtDate } from './store';
import type { Bulletin, Church, Design, El, FontKey, QrEl, SideKey, Skin, SlotEl, TextEl, Theme, Tok } from './types';

/* ---------------- 테마 ---------------- */

export const FONTS: Record<FontKey, { label: string; css: string }> = {
  sans: { label: '본고딕', css: "'Noto Sans KR', 'Apple SD Gothic Neo', sans-serif" },
  serif: { label: '본명조', css: "'Noto Serif KR', 'Nanum Myeongjo', serif" },
  myeongjo: { label: '나눔명조', css: "'Nanum Myeongjo', serif" },
  batang: { label: '고운바탕', css: "'Gowun Batang', serif" },
  dodum: { label: '고운돋움', css: "'Gowun Dodum', sans-serif" },
  pen: { label: '나눔손글씨 펜', css: "'Nanum Pen Script', cursive" },
  brush: { label: '나눔손글씨 붓', css: "'Nanum Brush Script', cursive" },
};

export const TOKENS: { k: Tok; label: string }[] = [
  { k: '@ink', label: '글자색' },
  { k: '@accent', label: '강조색' },
  { k: '@accent2', label: '보조색' },
  { k: '@soft', label: '연한 바탕' },
  { k: '@paper', label: '종이' },
];

export function col(v: Tok | undefined, t: Theme): string {
  if (!v) return 'transparent';
  switch (v) {
    case '@ink': return t.ink;
    case '@accent': return t.accent;
    case '@accent2': return t.accent2;
    case '@soft': return t.soft;
    case '@paper': return t.paper;
    default: return v;
  }
}

export const themeVars = (t: Theme) =>
  ({
    '--ink': t.ink, '--accent': t.accent, '--accent2': t.accent2, '--soft': t.soft, '--paper': t.paper,
    '--head': FONTS[t.head].css, '--body': FONTS[t.body].css, '--hand': FONTS[t.hand].css,
  }) as CSSProperties;

/** 9조각 스킨 → CSS border-image */
export function skinStyle(s: Skin | undefined): CSSProperties | undefined {
  if (!s) return undefined;
  const max = Math.max(...s.slice) || 1;
  const w = s.slice.map((v) => `${((v / max) * s.edge).toFixed(2)}mm`).join(' ');
  return {
    borderStyle: 'solid',
    borderColor: 'transparent',
    borderWidth: w,
    borderImageSource: `url("${s.src}")`,
    borderImageSlice: `${s.slice.join(' ')} fill`,
    borderImageWidth: w,
    borderImageRepeat: s.repeat,
    padding: `${s.pad}mm`,
    background: 'none',
    color: s.ink || undefined,
  };
}

/* ---------------- 자리표시 ---------------- */

export const PLACEHOLDERS: { k: string; get: (b: Bulletin, c: Church) => string }[] = [
  { k: '날짜', get: (b) => fmtDate(b.date) },
  { k: '호수', get: (b) => b.issue },
  { k: '절기', get: (b) => b.season },
  { k: '표지 말씀', get: (b) => b.verse.text },
  { k: '말씀 장절', get: (b) => b.verse.ref },
  { k: '설교 제목', get: (b) => b.sermon.title },
  { k: '설교 본문', get: (b) => b.sermon.scripture },
  { k: '설교자', get: (b) => b.sermon.preacher },
  { k: '설교 시리즈', get: (b) => b.sermon.series },
  { k: '에세이 제목', get: (b) => b.essay.title },
  { k: '교회 이름', get: (_, c) => c.name },
  { k: '교회 영문', get: (_, c) => c.nameSub },
  { k: '올해 주제', get: (_, c) => c.yearTitle },
  { k: '주제 문구', get: (_, c) => c.yearLead },
  { k: '주소', get: (_, c) => c.address },
  { k: '홈페이지', get: (_, c) => c.web },
];
export const fill = (s: string, b: Bulletin, c: Church) =>
  s.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (m, k: string) => PLACEHOLDERS.find((p) => p.k === k)?.get(b, c) ?? m);

export const viewerUrl = (c: Church) =>
  c.viewerUrl || (typeof location !== 'undefined' ? `${location.origin}${location.pathname}#view` : '#view');

/* ---------------- 데이터 블록 ---------------- */

interface Ctx {
  b: Bulletin;
  c: Church;
  t: Theme;
  skins: Skin[];
}

const Lines = ({ s }: { s: string }) => (
  <>
    {s.split('\n').map((l, i) => (
      <span key={i}>
        {i > 0 && <br />}
        {l}
      </span>
    ))}
  </>
);

function Head({ el, ctx }: { el: SlotEl; ctx: Ctx }) {
  if (!el.title || el.head === 'none') return null;
  const skin = ctx.skins.find((s) => s.id === el.headSkin);
  if (skin) {
    return (
      <div className="hd hd-skin" style={skinStyle(skin)}>
        {el.title}
      </div>
    );
  }
  return <div className={`hd hd-${el.head}`}>{el.title}</div>;
}

function Item({ skin, className, children, style }: { skin?: Skin; className: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <div className={`${className}${skin ? ' skinned' : ''}`} style={{ ...style, ...skinStyle(skin) }}>
      {children}
    </div>
  );
}

function SermonCard({ b }: { b: Bulletin }) {
  return (
    <div className="sermon">
      {b.sermon.series && <div className="s-series">{b.sermon.series}</div>}
      <div className="s-title">{b.sermon.title}</div>
      <div className="s-meta">
        {b.sermon.scripture}
        {b.sermon.preacher && <> · {b.sermon.preacher}</>}
      </div>
    </div>
  );
}

function BlockBody({ el, ctx }: { el: SlotEl; ctx: Ctx }) {
  const { b, c } = ctx;
  const item = ctx.skins.find((s) => s.id === el.itemSkin);
  switch (el.block) {
    case 'times':
      return (
        <div className="b-times">
          {c.times.map((r) => (
            <Item key={r.id} skin={item} className="row3">
              <span>{r.a}</span>
              <b>{r.b}</b>
              <span>{r.c}</span>
            </Item>
          ))}
        </div>
      );
    case 'serve':
      return (
        <div className="b-serve" style={{ gridTemplateColumns: `repeat(${el.cols || 2}, 1fr)` }}>
          {b.serve.map((r) => (
            <Item key={r.id} skin={item} className="card">
              <span className="tag">{r.a}</span>
              <b>{r.b}</b>
            </Item>
          ))}
        </div>
      );
    case 'cleaning':
      return (
        <div className="b-clean">
          <div className="row2 th">
            <span>구역</span>
            <span>담당</span>
          </div>
          {b.cleaning.map((r) => (
            <Item key={r.id} skin={item} className="row2">
              <span>{r.a}</span>
              <b>{r.b}</b>
            </Item>
          ))}
        </div>
      );
    case 'news':
      return (
        <ol className="b-news">
          {b.news.map((r, i) => (
            <li key={r.id}>
              <Item skin={item} className="news">
                <span className="num">{i + 1}</span>
                <div>
                  <b>{r.title}</b>
                  {r.body && (
                    <p>
                      <Lines s={r.body} />
                    </p>
                  )}
                </div>
              </Item>
            </li>
          ))}
        </ol>
      );
    case 'order': {
      let shown = false;
      return (
        <div className="b-order">
          {b.services.map((s) => (
            <section key={s.id}>
              <div className="svc">{s.name}</div>
              {s.rows.map((r) => {
                const sermonHere = !shown && /설교/.test(r.label);
                if (sermonHere) shown = true;
                return (
                  <div key={r.id}>
                    <Item skin={item} className="orow">
                      <span className="lab">{r.label}</span>
                      <span className="dots" />
                      <span className="val">
                        {r.note && <small>{r.note} </small>}
                        {r.value}
                      </span>
                    </Item>
                    {sermonHere && <SermonCard b={b} />}
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      );
    }
    case 'sermon':
      return <SermonCard b={b} />;
    case 'essay':
      return (
        <div className="b-essay">
          {b.essay.title && <div className="e-title">{b.essay.title}</div>}
          {b.essay.body
            .split(/\n\s*\n/)
            .filter(Boolean)
            .map((p, i) => (
              <p key={i}>
                <Lines s={p.trim()} />
              </p>
            ))}
        </div>
      );
    case 'vision':
      return (
        <div className="b-vision">
          <div className="v-head">{c.vision.heading}</div>
          <p className="v-intro">{c.vision.intro}</p>
          {c.vision.goals.map((g, i) => (
            <Item key={g.id} skin={item} className="goal">
              <span className="num">{i + 1}</span>
              <div>
                <b>{g.a}</b>
                <span>{g.b}</span>
              </div>
            </Item>
          ))}
        </div>
      );
    case 'church':
      return (
        <div className="b-church">
          <div className="ch-name">{c.name}</div>
          {c.staff.map((s) => (
            <div key={s.id} className="ch-staff">
              <span className="tag">{s.a}</span> <b>{s.b}</b> {s.c}
            </div>
          ))}
          <div className="ch-addr">{c.address}</div>
          <div className="ch-addr">{c.web}</div>
        </div>
      );
  }
}

export const BLOCK_LABELS: Record<SlotEl['block'], string> = {
  times: '예배 안내 시간표',
  serve: '다음 주 섬김 카드',
  cleaning: '청소 안내 표',
  news: '교회 소식 목록',
  order: '예배 순서',
  sermon: '설교 카드',
  essay: '말씀 에세이',
  vision: '교회 비전',
  church: '교회 정보',
};

/* ---------------- 넘침 측정 ---------------- */

export type FitInfo = { over: boolean; scale: number };
export type OnFit = (id: string, f: FitInfo) => void;

/** 칸에 안 들어가면 글자를 줄인다 (최소 min배). 그래도 넘치면 over=true */
function useFit(outer: React.RefObject<HTMLDivElement>, base: number, fit: boolean, min: number, deps: unknown[], id: string, onFit?: OnFit) {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    let alive = true;
    const run = () => {
      const o = outer.current;
      if (!alive || !o) return;
      const inner = o.firstElementChild as HTMLElement | null;
      if (!inner) return;
      const over = () => inner.scrollHeight > o.clientHeight + 0.5 || inner.scrollWidth > o.clientWidth + 0.5;
      let s = 1;
      inner.style.fontSize = `${base}pt`;
      if (fit) {
        // 이분 탐색으로 들어가는 가장 큰 배율
        if (over()) {
          let lo = min, hi = 1;
          for (let i = 0; i < 9; i++) {
            const mid = (lo + hi) / 2;
            inner.style.fontSize = `${base * mid}pt`;
            if (over()) hi = mid;
            else lo = mid;
          }
          s = lo;
          inner.style.fontSize = `${base * s}pt`;
        }
      }
      const o2 = over();
      setScale(s);
      onFit?.(id, { over: o2, scale: s });
    };
    run();
    const ro = new ResizeObserver(() => run());
    if (outer.current) ro.observe(outer.current);
    document.fonts?.ready.then(run);
    return () => {
      alive = false;
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return scale;
}

/* ---------------- 요소 ---------------- */

function SlotView({ el, ctx, onFit }: { el: SlotEl; ctx: Ctx; onFit?: OnFit }) {
  const ref = useRef<HTMLDivElement>(null);
  useFit(ref, el.size, el.fit, 0.66, [el, ctx.b, ctx.c, ctx.skins, ctx.t], el.id, onFit);
  const style = {
    fontFamily: FONTS[el.font].css,
    color: col(el.color, ctx.t),
    '--a': col(el.accent, ctx.t),
  } as CSSProperties;
  return (
    <div className="slot" ref={ref} style={style}>
      <div className="slot-in" style={{ fontSize: `${el.size}pt` }}>
        <Head el={el} ctx={ctx} />
        <BlockBody el={el} ctx={ctx} />
      </div>
    </div>
  );
}

function TextView({ el, ctx, onFit }: { el: TextEl; ctx: Ctx; onFit?: OnFit }) {
  const ref = useRef<HTMLDivElement>(null);
  const value = fill(el.text, ctx.b, ctx.c);
  useFit(ref, el.size, el.fit, 0.4, [el, value], el.id, onFit);
  return (
    <div
      className="txt"
      ref={ref}
      style={{
        justifyContent: el.valign === 'top' ? 'flex-start' : el.valign === 'bottom' ? 'flex-end' : 'center',
        background: col(el.bg, ctx.t),
        borderRadius: el.radius ? `${el.radius}mm` : undefined,
        padding: el.pad ? `${el.pad}mm` : undefined,
      }}
    >
      <div
        style={{
          fontFamily: FONTS[el.font].css,
          fontSize: `${el.size}pt`,
          color: col(el.color, ctx.t),
          fontWeight: el.weight,
          textAlign: el.align,
          lineHeight: el.lh,
          letterSpacing: `${el.ls}em`,
          whiteSpace: 'pre-wrap',
        }}
      >
        {value}
      </div>
    </div>
  );
}

const qrCache = new Map<string, string>();
export function useQr(url: string, color: string) {
  const key = `${url}|${color}`;
  const [src, setSrc] = useState(qrCache.get(key) ?? '');
  useEffect(() => {
    if (qrCache.has(key)) return setSrc(qrCache.get(key)!);
    let ok = true;
    QRCode.toDataURL(url, { margin: 0, width: 360, errorCorrectionLevel: 'M', color: { dark: color, light: '#ffffff00' } })
      .then((d) => {
        qrCache.set(key, d);
        if (ok) setSrc(d);
      })
      .catch(() => undefined);
    return () => {
      ok = false;
    };
  }, [key, url, color]);
  return src;
}

function QrView({ el, ctx }: { el: QrEl; ctx: Ctx }) {
  const url = el.link === 'viewer' ? viewerUrl(ctx.c) : ctx.c.links.find((l) => l.id === el.link)?.b || viewerUrl(ctx.c);
  const color = col(el.color, ctx.t);
  const src = useQr(url, color);
  return (
    <div className="qr" style={{ color }}>
      <div className="qr-img">{src && <img src={src} alt="" />}</div>
      {el.label && <div className="qr-label">{el.label}</div>}
    </div>
  );
}

export function ElBody({ el, ctx, onFit }: { el: El; ctx: Ctx; onFit?: OnFit }) {
  switch (el.type) {
    case 'slot':
      return <SlotView el={el} ctx={ctx} onFit={onFit} />;
    case 'text':
      return <TextView el={el} ctx={ctx} onFit={onFit} />;
    case 'image':
      return el.src ? (
        <img className="img" src={el.src} alt="" style={{ objectFit: el.cover ? 'cover' : 'contain', borderRadius: `${el.radius}mm` }} draggable={false} />
      ) : (
        <div className="img-empty">이미지</div>
      );
    case 'shape': {
      const t = ctx.t;
      if (el.shape === 'line')
        return <div className="line" style={{ borderTop: `${Math.max(el.sw, 0.2)}mm solid ${col(el.stroke, t)}` }} />;
      return (
        <div
          className="shape"
          style={{
            background: col(el.fill, t),
            border: el.sw ? `${el.sw}mm solid ${col(el.stroke, t)}` : undefined,
            borderRadius: el.shape === 'ellipse' ? '50%' : `${el.radius}mm`,
          }}
        />
      );
    }
    case 'qr':
      return <QrView el={el} ctx={ctx} />;
  }
}

export const elBox = (el: El): CSSProperties => ({
  left: `${el.x}mm`,
  top: `${el.y}mm`,
  width: `${el.w}mm`,
  height: `${el.h}mm`,
  transform: el.rot ? `rotate(${el.rot}deg)` : undefined,
  opacity: el.opacity ?? 1,
});

/* ---------------- 한 면 ---------------- */

export function Sheet({
  design, side, b, c, onFit, className = '', children, style,
}: {
  design: Design; side: SideKey; b: Bulletin; c: Church; onFit?: OnFit; className?: string; children?: ReactNode; style?: CSSProperties;
}) {
  const s = design.sides[side];
  const ctx: Ctx = { b, c, t: design.theme, skins: design.skins };
  return (
    <div className={`sheet ${className}`} style={{ ...themeVars(design.theme), background: col(s.bgColor, design.theme), ...style }}>
      {s.bg && <img className="sheet-bg" src={s.bg} alt="" draggable={false} />}
      {s.els.map((el) =>
        el.hidden ? null : (
          <div key={el.id} className={`el el-${el.type}`} data-id={el.id} style={elBox(el)}>
            <ElBody el={el} ctx={ctx} onFit={onFit} />
          </div>
        ),
      )}
      {children}
    </div>
  );
}

export const SHEET_W = 297;
export const SHEET_H = 210;
export const foldsOf = (d: Design, side: SideKey): number[] =>
  side === 'outside' ? d.folds : [SHEET_W - d.folds[1], SHEET_W - d.folds[0]];
