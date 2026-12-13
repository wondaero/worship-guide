/** PPT식 디자인 편집기: 도형·이미지·글상자·데이터 칸을 시트 위에 자유롭게 배치 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { El, ElType, FreeLayout } from '../types';
import { useDb, update, uid, viewerBaseUrl, byDateDesc, formatDate } from '../store';
import { FONTS, fontStack } from '../theme';
import { AdminBar } from './Admin';
import { themeVars } from './Blocks';
import { BLOCKS, FIELDS, FreeSheet, SHEET_H, SHEET_W, newEl, panelsToFree } from './free';
import { readImage } from './fields';

type Side = keyof FreeLayout;
const PX_MM = 96 / 25.4;
const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
type Handle = (typeof HANDLES)[number];

const TYPE_LABEL: Record<ElType, string> = {
  rect: '사각형', ellipse: '원', line: '선', text: '글상자', image: '이미지', field: '데이터 칸', block: '데이터 목록', qr: 'QR',
};

const rotate = (x: number, y: number, deg: number) => {
  const r = (deg * Math.PI) / 180;
  return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
};
const round = (v: number) => Math.round(v * 10) / 10;

function imgSize(src: string): Promise<[number, number]> {
  return new Promise((res) => {
    const i = new Image();
    i.onload = () => res([i.width, i.height]);
    i.onerror = () => res([1, 1]);
    i.src = src;
  });
}

export function DesignList() {
  const db = useDb();
  return (
    <div className="admin">
      <AdminBar />
      <div className="settings">
        <section className="card">
          <h2>디자인 (자유 배치)</h2>
          <p className="hint">테마를 골라 PPT처럼 도형·이미지·데이터 칸을 배치합니다. 매주 내용은 편집 화면에서 입력한 그대로 들어갑니다.</p>
          <ul className="blist">
            {db.themes.map((t) => (
              <li key={t.id}>
                <div>
                  <strong>{t.name}</strong>
                  <span>{t.layout === 'free' ? '자유 배치 사용 중' : '고정 6칸 사용 중'}</span>
                </div>
                <div className="actions">
                  <a className="btn" href={`#design-${t.id}`}>디자인 편집</a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

export function DesignEditor({ id }: { id: string }) {
  const db = useDb();
  const theme = db.themes.find((t) => t.id === id);
  const s = db.settings;
  const bulletins = [...db.bulletins].sort(byDateDesc);
  const [bid, setBid] = useState(bulletins[0]?.id ?? '');
  const b = db.bulletins.find((x) => x.id === bid) ?? bulletins[0];

  const [side, setSide] = useState<Side>('front');
  const [layout, setLayout] = useState<FreeLayout>(() => theme?.free ?? panelsToFree(s));
  const [sel, setSel] = useState<string | null>(null);
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({});
  const [over, setOver] = useState<Record<string, boolean>>({});
  const [armed, setArmed] = useState('');
  const past = useRef<FreeLayout[]>([]);
  const future = useRef<FreeLayout[]>([]);
  const lastEdit = useRef({ key: '', t: 0 });
  const clip = useRef<El | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.6);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(1.4, (el.clientWidth - 8) / (SHEET_W * PX_MM))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const save = useCallback(
    (next: FreeLayout) => {
      update((d) => {
        const t = d.themes.find((x) => x.id === id);
        if (t) t.free = next;
      });
    },
    [id],
  );

  /** 변경 확정: 화면 + 저장 + 되돌리기 기록 */
  const commit = useCallback(
    (next: FreeLayout, prev: FreeLayout = layoutRef.current, coalesceKey = '') => {
      const now = Date.now();
      const same = coalesceKey && lastEdit.current.key === coalesceKey && now - lastEdit.current.t < 1000;
      if (!same) {
        past.current.push(prev);
        if (past.current.length > 100) past.current.shift();
        future.current = [];
      }
      lastEdit.current = { key: coalesceKey, t: now };
      setLayout(next);
      save(next);
    },
    [save],
  );

  const els = layout[side];
  const selected = els.find((e) => e.id === sel) ?? null;
  const setEls = (fn: (list: El[]) => El[], key = '') => commit({ ...layout, [side]: fn(layout[side]) }, layout, key);
  const patch = (p: Partial<El>, key = '') => sel && setEls((l) => l.map((e) => (e.id === sel ? { ...e, ...p } : e)), key ? `${sel}:${key}` : '');

  const undo = () => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(layoutRef.current);
    setLayout(prev);
    save(prev);
  };
  const redo = () => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(layoutRef.current);
    setLayout(next);
    save(next);
  };

  const add = (el: El) => {
    setEls((l) => [...l, el]);
    setSel(el.id);
  };
  const remove = () => sel && (setEls((l) => l.filter((e) => e.id !== sel)), setSel(null));
  const duplicate = (src = selected) => {
    if (!src) return;
    const c = { ...src, id: uid(), x: src.x + 5, y: src.y + 5, locked: false };
    add(c);
  };
  const order = (dir: 'up' | 'down' | 'top' | 'bottom') =>
    sel &&
    setEls((l) => {
      const i = l.findIndex((e) => e.id === sel);
      const list = [...l];
      const [it] = list.splice(i, 1);
      const j = dir === 'top' ? list.length : dir === 'bottom' ? 0 : dir === 'up' ? Math.min(list.length, i + 1) : Math.max(0, i - 1);
      list.splice(j, 0, it);
      return list;
    });

  /* ---------- 키보드 ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select')) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        return e.shiftKey ? redo() : undo();
      }
      if (mod && e.key.toLowerCase() === 'y') return e.preventDefault(), redo();
      if (mod && e.key.toLowerCase() === 'd') return e.preventDefault(), duplicate();
      if (mod && e.key.toLowerCase() === 'c' && selected) return (clip.current = selected);
      if (mod && e.key.toLowerCase() === 'v' && clip.current) return e.preventDefault(), duplicate(clip.current);
      if (!selected) return;
      if (e.key === 'Escape') return setSel(null);
      if (e.key === 'Delete' || e.key === 'Backspace') return e.preventDefault(), remove();
      const step = e.shiftKey ? 5 : 0.5;
      const mv: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (mv[e.key] && !selected.locked) {
        e.preventDefault();
        patch({ x: round(selected.x + mv[e.key][0]), y: round(selected.y + mv[e.key][1]) }, 'nudge');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /* ---------- 끌기 / 크기 / 회전 ---------- */
  const folds = (() => {
    const [a, b2, c] = s.print.outer;
    return side === 'front' ? [a, a + b2] : [c, c + b2];
  })();

  const startDrag = (e: React.PointerEvent, mode: 'move' | 'rotate' | Handle, el: El) => {
    if (el.locked) return;
    e.stopPropagation();
    e.preventDefault();
    const start = layoutRef.current;
    const sx = e.clientX;
    const sy = e.clientY;
    const k = 1 / (scale * PX_MM); // px → mm
    const thr = 6 * k;
    const others = start[side].filter((o) => o.id !== el.id);
    const xs = [0, SHEET_W / 2, SHEET_W, ...folds, ...others.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w])];
    const ys = [0, SHEET_H / 2, SHEET_H, ...others.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])];
    const sheetRect = (e.currentTarget as HTMLElement).closest('.ed-sheet')!.getBoundingClientRect();
    const cx = el.x + el.w / 2;
    const cy = el.y + el.h / 2;
    let last = start;

    const snap = (v: number[], cands: number[]) => {
      let best: { d: number; at: number; line: number } | null = null;
      for (const [i, p] of v.entries())
        for (const c of cands) {
          const d = c - p;
          if (Math.abs(d) <= thr && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, at: i, line: c };
        }
      return best;
    };

    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - sx) * k;
      const dy = (ev.clientY - sy) * k;
      let n: El = el;
      const g: { x?: number; y?: number } = {};
      if (mode === 'move') {
        let x = el.x + dx;
        let y = el.y + dy;
        if (!ev.altKey) {
          const bx = snap([x, x + el.w / 2, x + el.w], xs);
          const by = snap([y, y + el.h / 2, y + el.h], ys);
          if (bx) (x += bx.d), (g.x = bx.line);
          if (by) (y += by.d), (g.y = by.line);
        }
        n = { ...el, x: round(x), y: round(y) };
      } else if (mode === 'rotate') {
        const px = (ev.clientX - sheetRect.left) * k;
        const py = (ev.clientY - sheetRect.top) * k;
        let a = (Math.atan2(py - cy, px - cx) * 180) / Math.PI + 90;
        a = ((a % 360) + 360) % 360;
        if (ev.shiftKey) a = Math.round(a / 15) * 15;
        else for (const t of [0, 90, 180, 270, 360]) if (Math.abs(a - t) < 3) a = t % 360;
        n = { ...el, rot: Math.round(a) };
      } else {
        const [lx, ly] = rotate(dx, dy, -el.rot);
        let l = -el.w / 2;
        let r = el.w / 2;
        let t = -el.h / 2;
        let bt = el.h / 2;
        if (mode.includes('w')) l += lx;
        if (mode.includes('e')) r += lx;
        if (mode.includes('n')) t += ly;
        if (mode.includes('s')) bt += ly;
        let w = Math.max(1, r - l);
        let h = Math.max(1, bt - t);
        if (ev.shiftKey && mode.length === 2) {
          const ratio = el.w / el.h;
          if (w / h > ratio) h = w / ratio;
          else w = h * ratio;
          if (mode.includes('w')) l = r - w;
          else r = l + w;
          if (mode.includes('n')) t = bt - h;
          else bt = t + h;
        }
        const [ox, oy] = rotate((l + r) / 2, (t + bt) / 2, el.rot);
        n = { ...el, w: round(w), h: round(h), x: round(cx + ox - w / 2), y: round(cy + oy - h / 2) };
      }
      setGuides(g);
      last = { ...start, [side]: start[side].map((o) => (o.id === el.id ? n : o)) };
      setLayout(last);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setGuides({});
      if (last !== start) commit(last, start);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const onSheetDown = (e: React.PointerEvent) => {
    const t = (e.target as HTMLElement).closest('.el') as HTMLElement | null;
    const el = t && els.find((x) => x.id === t.dataset.id);
    if (!el || el.locked) return setSel(null);
    setSel(el.id);
    startDrag(e, 'move', el);
  };

  const onOverflow = useCallback((eid: string, o: boolean) => setOver((m) => (m[eid] === o ? m : { ...m, [eid]: o })), []);

  /* ---------- 이미지 ---------- */
  const addImage = async (f: File, bg: boolean) => {
    const src = await readImage(f, 2400, f.type === 'image/png' ? 'image/png' : 'image/jpeg');
    const [iw, ih] = await imgSize(src);
    if (bg) {
      const el = newEl('image', { src, x: 0, y: 0, w: SHEET_W, h: SHEET_H, locked: true });
      setEls((l) => [el, ...l]);
      setSel(el.id);
    } else {
      const w = 60;
      add(newEl('image', { src, w, h: round((w * ih) / iw) }));
    }
  };

  if (!theme) return <p className="pad">테마를 찾을 수 없습니다. <a href="#design">목록으로</a></p>;
  if (!b) return <p className="pad">미리볼 주보가 없습니다. 먼저 주보를 하나 만드세요.</p>;
  const ctx = { b, s, theme, qrBase: viewerBaseUrl(db) };
  const isFree = theme.layout === 'free';
  const overList = els.filter((e) => over[e.id]);

  return (
    <div className="admin designer">
      <AdminBar>
        <a href="#design">디자인 목록</a>
      </AdminBar>
      <div className="dz-head">
        <div>
          <h1>{theme.name} · 디자인</h1>
          <label className="check">
            <input
              type="checkbox"
              checked={isFree}
              onChange={(e) =>
                update((d) => {
                  const t = d.themes.find((x) => x.id === id)!;
                  t.layout = e.target.checked ? 'free' : 'panels';
                  t.free = layoutRef.current;
                })
              }
            />
            인쇄에 이 자유 배치 사용 {isFree ? '(사용 중)' : '(지금은 고정 6칸으로 인쇄됨)'}
          </label>
        </div>
        <div className="dz-head-r">
          <label className="mini">
            미리볼 주보
            <select value={b.id} onChange={(e) => setBid(e.target.value)}>
              {bulletins.map((x) => (
                <option key={x.id} value={x.id}>
                  {formatDate(x.date)}
                </option>
              ))}
            </select>
          </label>
          <button onClick={undo} disabled={!past.current.length} title="Ctrl+Z">
            되돌리기
          </button>
          <button onClick={redo} disabled={!future.current.length} title="Ctrl+Shift+Z">
            다시
          </button>
          <button
            className={armed === 'reset' ? 'danger' : ''}
            onBlur={() => setArmed('')}
            onClick={() => (armed === 'reset' ? (commit(panelsToFree(s)), setSel(null), setArmed('')) : setArmed('reset'))}
          >
            {armed === 'reset' ? '한 번 더: 6칸 디자인으로 덮어쓰기' : '6칸 디자인으로 다시 채우기'}
          </button>
        </div>
      </div>

      <div className="dz-grid">
        {/* 도구 */}
        <aside className="dz-tools">
          <div className="seg">
            {(['front', 'back'] as Side[]).map((x) => (
              <button key={x} className={side === x ? 'on' : ''} onClick={() => (setSide(x), setSel(null))}>
                {x === 'front' ? '바깥면' : '안쪽면'}
              </button>
            ))}
          </div>
          <h3 className="sub-h">넣기</h3>
          <div className="toolgrid">
            <button onClick={() => add(newEl('rect'))}>사각형</button>
            <button onClick={() => add(newEl('rect', { radius: 6 }))}>둥근 사각형</button>
            <button onClick={() => add(newEl('ellipse'))}>원</button>
            <button onClick={() => add(newEl('line'))}>선</button>
            <button onClick={() => add(newEl('text'))}>글상자</button>
            <button onClick={() => add(newEl('field'))}>데이터 칸</button>
            <button onClick={() => add(newEl('block'))}>데이터 목록</button>
            <button onClick={() => add(newEl('qr'))}>QR</button>
            <label className="btn filebtn">
              이미지
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => (e.target.files?.[0] && addImage(e.target.files[0], false), (e.target.value = ''))} />
            </label>
            <label className="btn filebtn">
              배경 그림
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => (e.target.files?.[0] && addImage(e.target.files[0], true), (e.target.value = ''))} />
            </label>
          </div>
          <p className="hint">
            끌기 이동 · 모서리로 크기(Shift: 비율 유지) · 위쪽 동그라미로 회전(Shift: 15°) · 방향키 0.5mm(Shift: 5mm) · Ctrl+C/V/D · Delete · Alt를 누르고 끌면 자석 끔
          </p>

          <h3 className="sub-h">레이어 (위가 앞)</h3>
          <ul className="layers">
            {[...els].reverse().map((e) => (
              <li key={e.id} className={e.id === sel ? 'on' : ''}>
                <button className="lname" onClick={() => setSel(e.id)}>
                  {over[e.id] && <span className="dot" title="글이 넘칩니다" />}
                  {TYPE_LABEL[e.type]}
                  <small>
                    {e.type === 'text'
                      ? e.text.slice(0, 12)
                      : e.type === 'field'
                        ? FIELDS.find((f) => f[0] === e.key)?.[1]
                        : e.type === 'block'
                          ? BLOCKS.find((f) => f[0] === e.key)?.[1]
                          : ''}
                  </small>
                </button>
                <button
                  className="icon"
                  aria-label={e.locked ? '잠금 풀기' : '잠그기'}
                  title={e.locked ? '잠금 풀기' : '잠그기'}
                  onClick={() => setEls((l) => l.map((x) => (x.id === e.id ? { ...x, locked: !x.locked } : x)))}
                >
                  {e.locked ? '🔒' : '·'}
                </button>
              </li>
            ))}
          </ul>
        </aside>

        {/* 캔버스 */}
        <div className="dz-canvas" ref={wrapRef}>
          {overList.length > 0 && <p className="warn">글이 넘치는 칸 {overList.length}개 · 칸을 키우거나 "넘치면 자동 축소"를 켜세요</p>}
          <div style={{ height: SHEET_H * PX_MM * scale }}>
            <div className="sheet ed-sheet" style={{ ...themeVars(theme), transform: `scale(${scale})`, transformOrigin: '0 0' }} onPointerDown={onSheetDown}>
              <FreeSheet els={els} ctx={ctx} onOverflow={onOverflow} />
              {/* 안내선 (인쇄 안 됨) */}
              {folds.map((f) => (
                <div key={f} className="g-fold" style={{ left: `${f}mm` }} />
              ))}
              {s.print.safe ? <div className="safe" style={{ inset: `${s.print.safe}mm` }} /> : null}
              {els.map((e) => over[e.id] && <div key={'o' + e.id} className="g-over" style={{ left: `${e.x}mm`, top: `${e.y}mm`, width: `${e.w}mm`, height: `${e.h}mm`, transform: e.rot ? `rotate(${e.rot}deg)` : undefined }} />)}
              {guides.x !== undefined && <div className="g-snap gx" style={{ left: `${guides.x}mm` }} />}
              {guides.y !== undefined && <div className="g-snap gy" style={{ top: `${guides.y}mm` }} />}
              {selected && (
                <div
                  className={`selbox${selected.locked ? ' locked' : ''}`}
                  style={{
                    left: `${selected.x}mm`, top: `${selected.y}mm`, width: `${selected.w}mm`, height: `${selected.h}mm`,
                    transform: selected.rot ? `rotate(${selected.rot}deg)` : undefined, '--hs': `${10 / scale}px`, '--bw': `${1.5 / scale}px`,
                  } as React.CSSProperties}
                  onPointerDown={(e) => startDrag(e, 'move', selected)}
                >
                  {!selected.locked &&
                    HANDLES.map((h) => <div key={h} className={`hd hd-${h}`} onPointerDown={(e) => startDrag(e, h, selected)} />)}
                  {!selected.locked && <div className="hd-rot" onPointerDown={(e) => startDrag(e, 'rotate', selected)} />}
                </div>
              )}
            </div>
          </div>
          <p className="hint">파란 점선 = 접는 선 · 빨간 점선 = 프린터 여백 · 안내선은 인쇄되지 않습니다</p>
        </div>

        {/* 속성 */}
        <aside className="dz-props">
          {!selected ? (
            <p className="hint">요소를 선택하면 여기서 속성을 바꿉니다.</p>
          ) : (
            <Props el={selected} patch={patch} onDup={() => duplicate()} onDel={remove} onOrder={order} linkOpts={s.links.map((l) => [l.id, l.label] as [string, string])} />
          )}
        </aside>
      </div>
    </div>
  );
}

function Num({ label, value, on, step = 0.5 }: { label: string; value: number; on: (v: number) => void; step?: number }) {
  return (
    <label className="pfield">
      <span>{label}</span>
      <input type="number" step={step} value={value} onChange={(e) => on(+e.target.value || 0)} />
    </label>
  );
}

function Color({ label, value, on, allowNone }: { label: string; value: string; on: (v: string) => void; allowNone?: boolean }) {
  const none = value === 'transparent';
  return (
    <label className="pfield">
      <span>{label}</span>
      <div className="crow">
        <input type="color" value={none ? '#ffffff' : value} disabled={none} onChange={(e) => on(e.target.value)} />
        {allowNone && (
          <label className="check">
            <input type="checkbox" checked={none} onChange={(e) => on(e.target.checked ? 'transparent' : '#ffffff')} />
            없음
          </label>
        )}
      </div>
    </label>
  );
}

function Props({
  el, patch, onDup, onDel, onOrder, linkOpts,
}: {
  el: El;
  patch: (p: Partial<El>, key?: string) => void;
  onDup: () => void;
  onDel: () => void;
  onOrder: (d: 'up' | 'down' | 'top' | 'bottom') => void;
  linkOpts: [string, string][];
}) {
  const shape = ['rect', 'ellipse', 'text', 'field', 'block'].includes(el.type);
  const texty = el.type === 'text' || el.type === 'field';
  return (
    <div className="props">
      <h3>{TYPE_LABEL[el.type]}</h3>
      <div className="pactions">
        <button onClick={onDup}>복제</button>
        <button onClick={() => patch({ locked: !el.locked })}>{el.locked ? '잠금 풀기' : '잠그기'}</button>
        <button className="ghost" onClick={onDel}>삭제</button>
      </div>
      <div className="pactions">
        <button onClick={() => onOrder('top')}>맨 앞</button>
        <button onClick={() => onOrder('up')}>앞으로</button>
        <button onClick={() => onOrder('down')}>뒤로</button>
        <button onClick={() => onOrder('bottom')}>맨 뒤</button>
      </div>

      {el.type === 'text' && (
        <label className="pfield wide">
          <span>내용</span>
          <textarea rows={3} value={el.text} onChange={(e) => patch({ text: e.target.value }, 'text')} />
        </label>
      )}
      {el.type === 'field' && (
        <label className="pfield wide">
          <span>데이터</span>
          <select value={el.key} onChange={(e) => patch({ key: e.target.value })}>
            {FIELDS.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
      )}
      {el.type === 'block' && (
        <label className="pfield wide">
          <span>데이터 목록</span>
          <select value={el.key} onChange={(e) => patch({ key: e.target.value })}>
            {BLOCKS.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
      )}
      {el.type === 'qr' && (
        <label className="pfield wide">
          <span>연결 주소</span>
          <select value={el.key} onChange={(e) => patch({ key: e.target.value })}>
            <option value="">모바일 주보</option>
            {linkOpts.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
      )}
      {el.type === 'image' && (
        <label className="pfield wide">
          <span>이미지 바꾸기</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) patch({ src: await readImage(f, 2400, f.type === 'image/png' ? 'image/png' : 'image/jpeg') });
              e.target.value = '';
            }}
          />
        </label>
      )}

      <div className="pgrid">
        <Num label="X (mm)" value={el.x} on={(v) => patch({ x: v }, 'x')} />
        <Num label="Y (mm)" value={el.y} on={(v) => patch({ y: v }, 'y')} />
        <Num label="너비" value={el.w} on={(v) => patch({ w: Math.max(1, v) }, 'w')} />
        <Num label="높이" value={el.h} on={(v) => patch({ h: Math.max(1, v) }, 'h')} />
        <Num label="회전 (°)" value={el.rot} step={1} on={(v) => patch({ rot: v }, 'rot')} />
        <label className="pfield">
          <span>투명도 {Math.round(el.opacity * 100)}%</span>
          <input type="range" min={0} max={100} value={Math.round(el.opacity * 100)} onChange={(e) => patch({ opacity: +e.target.value / 100 }, 'op')} />
        </label>
      </div>

      {(shape || el.type === 'line') && (
        <div className="pgrid">
          {el.type !== 'line' && <Color label="채우기" value={el.fill} allowNone on={(v) => patch({ fill: v }, 'fill')} />}
          <Color label={el.type === 'line' ? '선 색' : '테두리 색'} value={el.stroke} on={(v) => patch({ stroke: v }, 'stroke')} />
          <Num label={el.type === 'line' ? '선 두께' : '테두리 두께'} value={el.strokeW} step={0.1} on={(v) => patch({ strokeW: Math.max(0, v) }, 'sw')} />
          {el.type !== 'ellipse' && el.type !== 'line' && <Num label="모서리 둥글기" value={el.radius} on={(v) => patch({ radius: Math.max(0, v) }, 'rad')} />}
        </div>
      )}

      {(texty || el.type === 'block') && (
        <div className="pgrid">
          {texty && (
            <label className="pfield wide">
              <span>글꼴</span>
              <select value={el.font} onChange={(e) => patch({ font: e.target.value })} style={{ fontFamily: fontStack(el.font) }}>
                {FONTS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Num label="글자 크기 (pt)" value={el.size} on={(v) => patch({ size: Math.max(4, v) }, 'size')} />
          <Color label="글자색" value={el.color} on={(v) => patch({ color: v }, 'color')} />
          {texty && (
            <>
              <label className="pfield">
                <span>정렬</span>
                <select value={el.align} onChange={(e) => patch({ align: e.target.value as El['align'] })}>
                  <option value="left">왼쪽</option>
                  <option value="center">가운데</option>
                  <option value="right">오른쪽</option>
                </select>
              </label>
              <label className="check">
                <input type="checkbox" checked={el.bold} onChange={(e) => patch({ bold: e.target.checked })} />
                굵게
              </label>
              <Num label="자간 (em)" value={el.ls} step={0.05} on={(v) => patch({ ls: v }, 'ls')} />
            </>
          )}
          <Num label="줄 간격" value={el.lh} step={0.05} on={(v) => patch({ lh: Math.max(0.8, v) }, 'lh')} />
          <label className="check wide">
            <input type="checkbox" checked={el.fit} onChange={(e) => patch({ fit: e.target.checked })} />
            넘치면 글자 자동 축소
          </label>
        </div>
      )}
    </div>
  );
}
