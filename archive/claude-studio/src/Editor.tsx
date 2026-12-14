import { CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { uid } from './data';
import { bytesOf, contrast, extractPalette, fmtBytes, loadImg, readImage, sampleAt, suggestTheme } from './image';
import {
  BLOCK_LABELS, FONTS, FitInfo, PLACEHOLDERS, SHEET_H, SHEET_W, Sheet, TOKENS, col, foldsOf, skinStyle,
} from './render';
import {
  commitFrom, currentBulletin, currentDesign, getProject, patchDesign, preview, update, useProject,
} from './store';
import type { BlockKind, Design, El, FontKey, Project, SideKey, Skin, SlotEl, TextEl, Theme, Tok } from './types';

const PX = 96 / 25.4;
const r1 = (v: number) => Math.round(v * 10) / 10;
type Box = { x: number; y: number; w: number; h: number };
type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

/* 디자인 안의 한 면 요소들을 바꾼 새 프로젝트 */
function withEls(p: Project, side: SideKey, fn: (els: El[]) => El[]): Project {
  const d = currentDesign(p);
  return {
    ...p,
    designs: p.designs.map((x) =>
      x.id === d.id ? { ...x, sides: { ...x.sides, [side]: { ...x.sides[side], els: fn(x.sides[side].els) } } } : x,
    ),
  };
}

/** 다른 곳(이번 주 화면의 넘침 목록)에서 "이 칸 고치기"로 넘어올 때 */
let pendingFocus: { side: SideKey; id: string } | null = null;
export const focusElement = (side: SideKey, id: string) => {
  pendingFocus = { side, id };
};

let clipboard: El[] = [];

export function Editor() {
  const p = useProject();
  const d = currentDesign(p);
  const b = currentBulletin(p);
  const [side, setSide] = useState<SideKey>(pendingFocus?.side ?? 'outside');
  const [sel, setSel] = useState<string[]>(pendingFocus ? [pendingFocus.id] : []);
  const [tab, setTab] = useState<'add' | 'bg' | 'skin' | 'layers'>('add');
  const [zoom, setZoom] = useState<number | null>(null);
  const [fitScale, setFitScale] = useState(0.6);
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({});
  const [marquee, setMarquee] = useState<Box | null>(null);
  const [mode, setMode] = useState<'select' | 'pick' | 'crop'>('select');
  const pickCb = useRef<(c: string) => void>();
  const [over, setOver] = useState<Record<string, FitInfo>>({});
  const [editSkin, setEditSkin] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const space = useRef(false);

  useEffect(() => {
    pendingFocus = null;
  }, []);

  const els = d.sides[side].els;
  const selEls = els.filter((e) => sel.includes(e.id));
  const one = selEls.length === 1 ? selEls[0] : null;
  const scale = zoom ?? fitScale;
  const folds = foldsOf(d, side);

  /* ---------- 화면 맞춤 ---------- */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() =>
      setFitScale(Math.max(0.2, Math.min((el.clientWidth - 56) / (SHEET_W * PX), (el.clientHeight - 56) / (SHEET_H * PX)))),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const onFit = useCallback((id: string, f: FitInfo) => {
    setOver((m) => (m[id]?.over === f.over && Math.abs((m[id]?.scale ?? 1) - f.scale) < 0.005 ? m : { ...m, [id]: f }));
  }, []);

  /* ---------- 좌표 ---------- */
  const toMM = (ev: { clientX: number; clientY: number }) => {
    const r = sheetRef.current!.getBoundingClientRect();
    return { x: ((ev.clientX - r.left) / r.width) * SHEET_W, y: ((ev.clientY - r.top) / r.height) * SHEET_H };
  };

  const drag = (move: (ev: PointerEvent) => void, end?: (ev: PointerEvent) => void) => {
    const mv = (ev: PointerEvent) => move(ev);
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      end?.(ev);
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };

  /* ---------- 편집 동작 ---------- */
  const setEls = (fn: (els: El[]) => El[], key = '') => update((pp) => withEls(pp, side, fn), key);
  const patchSel = (patch: Partial<El>, key = '') =>
    setEls((list) => list.map((e) => (sel.includes(e.id) ? ({ ...e, ...patch } as El) : e)), key ? `${sel.join()}:${key}` : '');

  const add = (el: El) => {
    const n = els.length % 5;
    const placed = { ...el, x: r1(el.x + n * 3), y: r1(el.y + n * 3) };
    setEls((l) => [...l, placed]);
    setSel([placed.id]);
  };
  const center = (w: number, h: number) => {
    // 지금 보이는 칸의 가운데 (바깥면이면 가운데 칸)
    return { x: r1(SHEET_W / 2 - w / 2), y: r1(SHEET_H / 2 - h / 2) };
  };
  const addSlot = (block: BlockKind) =>
    add({
      id: uid(), type: 'slot', block, ...center(80, 70), w: 80, h: 70, name: BLOCK_LABELS[block],
      title: BLOCK_LABELS[block], head: 'pill', font: 'sans', size: 8.4, color: '@ink', accent: '@accent', fit: true, cols: 2,
      headSkin: d.skins[0]?.id,
    });
  const addText = (text = '글자를 입력하세요', o: Partial<TextEl> = {}) =>
    add({
      id: uid(), type: 'text', text, ...center(70, 12), w: 70, h: 12, font: 'sans', size: 12, color: '@ink',
      weight: 400, align: 'center', valign: 'middle', lh: 1.35, ls: 0, fit: true, ...o,
    });
  const remove = () => {
    const ids = selEls.filter((e) => !e.locked).map((e) => e.id);
    if (!ids.length) return;
    setEls((l) => l.filter((e) => !ids.includes(e.id)));
    setSel([]);
  };
  const duplicate = (src = selEls, off = 4) => {
    if (!src.length) return;
    const copies = src.map((e) => ({ ...structuredClone(e), id: uid(), x: r1(e.x + off), y: r1(e.y + off), locked: false }));
    setEls((l) => [...l, ...copies]);
    setSel(copies.map((c) => c.id));
  };
  const reorder = (dir: 'front' | 'back' | 'up' | 'down') => {
    if (!sel.length) return;
    setEls((l) => {
      const a = [...l];
      if (dir === 'front') return [...a.filter((e) => !sel.includes(e.id)), ...a.filter((e) => sel.includes(e.id))];
      if (dir === 'back') return [...a.filter((e) => sel.includes(e.id)), ...a.filter((e) => !sel.includes(e.id))];
      const idx = a.findIndex((e) => e.id === sel[0]);
      const j = dir === 'up' ? idx + 1 : idx - 1;
      if (idx < 0 || j < 0 || j >= a.length) return l;
      [a[idx], a[j]] = [a[j], a[idx]];
      return a;
    });
  };
  const align = (how: 'l' | 'c' | 'r' | 't' | 'm' | 'b') => {
    const list = selEls.filter((e) => !e.locked);
    if (!list.length) return;
    // 하나면 그 요소가 속한 칸(접는 선 사이) 기준, 여럿이면 선택 영역 기준
    let u: Box;
    if (list.length === 1) {
      const e = list[0];
      const cx = e.x + e.w / 2;
      const edges = [0, ...folds, SHEET_W];
      let i = 0;
      while (i < edges.length - 2 && cx > edges[i + 1]) i++;
      u = { x: edges[i], y: 0, w: edges[i + 1] - edges[i], h: SHEET_H };
    } else u = union(list);
    setEls((l) =>
      l.map((e) => {
        if (!list.some((s) => s.id === e.id)) return e;
        const n = { ...e };
        if (how === 'l') n.x = u.x;
        if (how === 'c') n.x = r1(u.x + u.w / 2 - e.w / 2);
        if (how === 'r') n.x = r1(u.x + u.w - e.w);
        if (how === 't') n.y = u.y;
        if (how === 'm') n.y = r1(u.y + u.h / 2 - e.h / 2);
        if (how === 'b') n.y = r1(u.y + u.h - e.h);
        return n;
      }),
    );
  };
  const distribute = (axis: 'x' | 'y') => {
    const list = selEls.filter((e) => !e.locked);
    if (list.length < 3) return;
    const k = axis === 'x' ? 'w' : 'h';
    const sorted = [...list].sort((a, c) => a[axis] - c[axis]);
    const start = sorted[0][axis];
    const end = sorted[sorted.length - 1][axis] + sorted[sorted.length - 1][k];
    const total = sorted.reduce((s, e) => s + e[k], 0);
    const gap = (end - start - total) / (sorted.length - 1);
    let pos = start;
    const map = new Map<string, number>();
    for (const e of sorted) {
      map.set(e.id, r1(pos));
      pos += e[k] + gap;
    }
    setEls((l) => l.map((e) => (map.has(e.id) ? { ...e, [axis]: map.get(e.id)! } : e)));
  };

  /* ---------- 끌기: 이동 ---------- */
  const startMove = (e: React.PointerEvent, ids: string[]) => {
    const start = getProject();
    const startEls = currentDesign(start).sides[side].els;
    const items = startEls.filter((x) => ids.includes(x.id) && !x.locked);
    if (!items.length) return;
    const u0 = union(items);
    const p0 = toMM(e);
    const thr = 6 / (scale * PX);
    const others = startEls.filter((o) => !ids.includes(o.id) && !o.hidden);
    const xs = [0, SHEET_W, ...folds, ...centersOf(folds), ...others.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w])];
    const ys = [0, SHEET_H / 2, SHEET_H, ...others.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])];
    let moved = false;
    drag(
      (ev) => {
        const p2 = toMM(ev);
        let dx = p2.x - p0.x;
        let dy = p2.y - p0.y;
        if (!moved && Math.hypot(dx, dy) < 2 / (scale * PX)) return;
        moved = true;
        const g: { x?: number; y?: number } = {};
        if (!ev.altKey) {
          const sx = snap([u0.x + dx, u0.x + dx + u0.w / 2, u0.x + dx + u0.w], xs, thr);
          const sy = snap([u0.y + dy, u0.y + dy + u0.h / 2, u0.y + dy + u0.h], ys, thr);
          if (sx) (dx += sx.d), (g.x = sx.line);
          if (sy) (dy += sy.d), (g.y = sy.line);
        }
        if (ev.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
        setGuides(g);
        preview(withEls(start, side, (l) => l.map((x) => (items.some((i) => i.id === x.id) ? { ...x, x: r1(items.find((i) => i.id === x.id)!.x + dx), y: r1(items.find((i) => i.id === x.id)!.y + dy) } : x))));
      },
      () => {
        setGuides({});
        commitFrom(start);
      },
    );
  };

  /* ---------- 끌기: 크기 ---------- */
  const startResize = (e: React.PointerEvent, h: Handle) => {
    e.stopPropagation();
    if (!one || one.locked) return;
    const start = getProject();
    const el0 = one;
    const p0 = toMM(e);
    const ratio = el0.w / el0.h;
    const keep = el0.type === 'image' || el0.type === 'qr';
    const thr = 6 / (scale * PX);
    const others = els.filter((o) => o.id !== el0.id && !o.hidden);
    const xs = [0, SHEET_W, ...folds, ...others.flatMap((o) => [o.x, o.x + o.w])];
    const ys = [0, SHEET_H, ...others.flatMap((o) => [o.y, o.y + o.h])];
    drag(
      (ev) => {
        const p2 = toMM(ev);
        let { x, y, w, h: hh } = el0;
        const dx = p2.x - p0.x;
        const dy = p2.y - p0.y;
        const g: { x?: number; y?: number } = {};
        if (h.includes('e')) {
          w = el0.w + dx;
          const s = !ev.altKey && snap([x + w], xs, thr);
          if (s) (w += s.d), (g.x = s.line);
        }
        if (h.includes('w')) {
          let nx = el0.x + dx;
          const s = !ev.altKey && snap([nx], xs, thr);
          if (s) (nx += s.d), (g.x = s.line);
          w = el0.w + (el0.x - nx);
          x = nx;
        }
        if (h.includes('s')) {
          hh = el0.h + dy;
          const s = !ev.altKey && snap([y + hh], ys, thr);
          if (s) (hh += s.d), (g.y = s.line);
        }
        if (h.startsWith('n')) {
          let ny = el0.y + dy;
          const s = !ev.altKey && snap([ny], ys, thr);
          if (s) (ny += s.d), (g.y = s.line);
          hh = el0.h + (el0.y - ny);
          y = ny;
        }
        if ((keep !== ev.shiftKey) && h.length === 2) {
          hh = w / ratio;
          if (h.startsWith('n')) y = el0.y + el0.h - hh;
        }
        w = Math.max(2, w);
        hh = Math.max(1, hh);
        setGuides(g);
        preview(withEls(start, side, (l) => l.map((o) => (o.id === el0.id ? { ...o, x: r1(x), y: r1(y), w: r1(w), h: r1(hh) } : o))));
      },
      () => {
        setGuides({});
        commitFrom(start);
      },
    );
  };

  /* ---------- 캔버스 누르기 ---------- */
  const onSheetDown = (e: React.PointerEvent) => {
    if (space.current || e.button === 1) return startPan(e);
    if (e.button !== 0) return;
    const p0 = toMM(e);
    if (mode === 'pick') {
      e.preventDefault();
      const bg = d.sides[side].bg;
      if (bg) sampleAt(bg, p0.x / SHEET_W, p0.y / SHEET_H).then((c) => pickCb.current?.(c));
      setMode('select');
      return;
    }
    const t = (e.target as HTMLElement).closest('[data-id]') as HTMLElement | null;
    const target = mode === 'select' && t ? els.find((x) => x.id === t.dataset.id) : undefined;
    if (target && !target.locked) {
      if (e.shiftKey) {
        setSel((c) => (c.includes(target.id) ? c.filter((x) => x !== target.id) : [...c, target.id]));
        return;
      }
      const ids = sel.includes(target.id) ? sel : [target.id];
      if (!sel.includes(target.id)) setSel([target.id]);
      startMove(e, ids);
      return;
    }
    // 빈 곳 (또는 잠긴 요소): 영역 선택 / 잘라내기
    const base = e.shiftKey ? sel : [];
    if (!e.shiftKey && mode === 'select') setSel([]);
    let mq: Box | null = null;
    drag(
      (ev) => {
        const p2 = toMM(ev);
        mq = { x: Math.min(p0.x, p2.x), y: Math.min(p0.y, p2.y), w: Math.abs(p2.x - p0.x), h: Math.abs(p2.y - p0.y) };
        setMarquee(mq);
      },
      () => {
        setMarquee(null);
        if (!mq || mq.w < 1 || mq.h < 1) {
          if (target?.locked) setSel([target.id]);
          return;
        }
        if (mode === 'crop') {
          setMode('select');
          cropSkin(mq);
          return;
        }
        const ids = els.filter((x) => !x.locked && !x.hidden && hit(x, mq!)).map((x) => x.id);
        setSel([...new Set([...base, ...ids])]);
      },
    );
  };

  const startPan = (e: React.PointerEvent) => {
    e.preventDefault();
    const el = scrollRef.current!;
    const sx = e.clientX, sy = e.clientY, l = el.scrollLeft, t = el.scrollTop;
    drag((ev) => {
      el.scrollLeft = l - (ev.clientX - sx);
      el.scrollTop = t - (ev.clientY - sy);
    });
  };

  /* ---------- 배경에서 잘라 스킨 만들기 ---------- */
  const cropSkin = async (bx: Box) => {
    const bg = d.sides[side].bg;
    if (!bg) return alert('이 면에 배경 이미지가 없습니다.');
    const img = await loadImg(bg);
    const kx = img.naturalWidth / SHEET_W, ky = img.naturalHeight / SHEET_H;
    const c = document.createElement('canvas');
    c.width = Math.max(4, Math.round(bx.w * kx));
    c.height = Math.max(4, Math.round(bx.h * ky));
    c.getContext('2d')!.drawImage(img, bx.x * kx, bx.y * ky, bx.w * kx, bx.h * ky, 0, 0, c.width, c.height);
    const src = c.toDataURL('image/png');
    const s = Math.round(Math.min(c.width, c.height) * 0.3);
    const skin: Skin = { id: uid(), name: `잘라낸 스킨 ${d.skins.length + 1}`, src, slice: [s, s, s, s], edge: Math.min(bx.w, bx.h) * 0.3, pad: 0.8, repeat: 'stretch' };
    patchDesign((x) => ({ ...x, skins: [...x.skins, skin] }));
    setTab('skin');
    setEditSkin(skin.id);
  };

  /* ---------- 스포이드 ---------- */
  const pick = (cb: (c: string) => void) => {
    const ED = (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper;
    if (ED) {
      new ED().open().then((r) => cb(r.sRGBHex)).catch(() => undefined);
      return;
    }
    if (!d.sides[side].bg) return alert('이 브라우저는 화면 스포이드를 지원하지 않아 배경 이미지에서만 고를 수 있습니다. 먼저 배경을 넣어 주세요.');
    pickCb.current = cb;
    setMode('pick');
  };

  /* ---------- 키보드 ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (e.key === ' ') {
        space.current = true;
        e.preventDefault();
        return;
      }
      if (mod && k === 'd') return e.preventDefault(), duplicate();
      if (mod && k === 'c') return (clipboard = structuredClone(selEls)), undefined;
      if (mod && k === 'v') return e.preventDefault(), duplicate(clipboard, 6);
      if (mod && k === 'a') return e.preventDefault(), setSel(els.filter((x) => !x.locked).map((x) => x.id));
      if (mod && (k === '=' || k === '+')) return e.preventDefault(), setZoom(Math.min(4, scale * 1.25));
      if (mod && k === '-') return e.preventDefault(), setZoom(Math.max(0.2, scale / 1.25));
      if (mod && k === '0') return e.preventDefault(), setZoom(null);
      if (e.key === 'Escape') return setMode('select'), setSel([]);
      if (!sel.length) return;
      if (e.key === 'Delete' || e.key === 'Backspace') return e.preventDefault(), remove();
      const st = e.shiftKey ? 5 : 0.5;
      const mv: Record<string, [number, number]> = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] };
      if (mv[e.key]) {
        e.preventDefault();
        const [dx, dy] = mv[e.key];
        setEls((l) => l.map((x) => (sel.includes(x.id) && !x.locked ? { ...x, x: r1(x.x + dx), y: r1(x.y + dy) } : x)), `nudge:${sel.join()}`);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === ' ') space.current = false;
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onUp);
    };
  });

  /* Ctrl+휠: 커서 기준 확대 */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const mx = e.clientX - r.left + el.scrollLeft;
      const my = e.clientY - r.top + el.scrollTop;
      const next = Math.max(0.2, Math.min(4, scale * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
      setZoom(next);
      requestAnimationFrame(() => {
        el.scrollLeft = mx * (next / scale) - (e.clientX - r.left);
        el.scrollTop = my * (next / scale) - (e.clientY - r.top);
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [scale]);

  const overList = els.filter((e) => over[e.id]?.over && !e.hidden);
  const shrunk = els.filter((e) => !over[e.id]?.over && (over[e.id]?.scale ?? 1) < 0.97 && !e.hidden);

  return (
    <div className="ed">
      <aside className="ed-left">
        <div className="seg">
          {(['add', 'bg', 'skin', 'layers'] as const).map((t) => (
            <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
              {{ add: '넣기', bg: '배경·색', skin: '스킨', layers: '레이어' }[t]}
            </button>
          ))}
        </div>
        {tab === 'add' && <AddPanel addSlot={addSlot} addText={addText} add={add} center={center} />}
        {tab === 'bg' && <BgPanel d={d} side={side} pick={pick} />}
        {tab === 'skin' && (
          <SkinPanel
            d={d}
            editId={editSkin}
            setEditId={setEditSkin}
            startCrop={() => setMode('crop')}
            cropping={mode === 'crop'}
            hasBg={!!d.sides[side].bg}
          />
        )}
        {tab === 'layers' && <Layers els={els} sel={sel} setSel={setSel} setEls={setEls} over={over} />}
      </aside>

      <section className="ed-center">
        <div className="ed-bar">
          <div className="seg small">
            <button className={side === 'outside' ? 'on' : ''} onClick={() => (setSide('outside'), setSel([]))}>바깥면</button>
            <button className={side === 'inside' ? 'on' : ''} onClick={() => (setSide('inside'), setSel([]))}>안쪽면</button>
          </div>
          {mode !== 'select' && (
            <span className="mode-pill">
              {mode === 'pick' ? '배경을 눌러 색을 고르세요' : '배경에서 스킨으로 쓸 부분을 끌어서 고르세요'}
              <button onClick={() => setMode('select')}>취소</button>
            </span>
          )}
          <div className="grow" />
          {overList.length > 0 ? (
            <button className="warn-pill" onClick={() => setSel(overList.map((e) => e.id))}>넘치는 칸 {overList.length}개</button>
          ) : shrunk.length > 0 ? (
            <span className="info-pill" title="자동 축소로 들어간 칸">자동 축소 {shrunk.length}칸</span>
          ) : (
            <span className="ok-pill">모든 칸이 들어갑니다</span>
          )}
          <div className="zoom">
            <button onClick={() => setZoom(Math.max(0.2, scale / 1.25))} aria-label="축소">−</button>
            <button onClick={() => setZoom(null)} title="화면에 맞춤 (Ctrl+0)">{Math.round(scale * 100)}%</button>
            <button onClick={() => setZoom(Math.min(4, scale * 1.25))} aria-label="확대">+</button>
          </div>
        </div>
        <div className="ed-scroll" ref={scrollRef}>
          <div className="ed-stage" style={{ width: SHEET_W * PX * scale + 56, height: SHEET_H * PX * scale + 56 }}>
            <div style={{ width: SHEET_W * PX * scale, height: SHEET_H * PX * scale, position: 'relative' }}>
              <div
                className={`ed-sheet-wrap mode-${mode}`}
                style={{ transform: `scale(${scale})`, transformOrigin: '0 0', '--z': scale } as CSSProperties}
                onPointerDown={onSheetDown}
                onDoubleClick={() => one?.type === 'text' && setTimeout(() => document.querySelector<HTMLTextAreaElement>('.insp textarea')?.focus(), 0)}
                ref={sheetRef}
              >
                <Sheet design={d} side={side} b={b} c={p.church} onFit={onFit}>
                  {folds.map((f) => <div key={f} className="g-fold" style={{ left: `${f}mm` }} />)}
                  {p.print.safe > 0 && <div className="g-safe" style={{ inset: `${p.print.safe}mm` }} />}
                  {overList.map((e) => <div key={e.id} className="g-over" style={boxStyle(e)} />)}
                  {guides.x !== undefined && <div className="g-snap gx" style={{ left: `${guides.x}mm` }} />}
                  {guides.y !== undefined && <div className="g-snap gy" style={{ top: `${guides.y}mm` }} />}
                  {marquee && <div className={`g-marquee ${mode === 'crop' ? 'crop' : ''}`} style={boxStyle(marquee)} />}
                  {selEls.map((e) => (
                    <div key={e.id} className={`selbox ${e.locked ? 'locked' : ''}`} style={{ ...boxStyle(e), transform: e.rot ? `rotate(${e.rot}deg)` : undefined }}>
                      {one?.id === e.id && !e.locked &&
                        HANDLES.map((h) => <div key={h} className={`hh hh-${h}`} onPointerDown={(ev) => startResize(ev, h)} />)}
                      {one?.id === e.id && <div className="size-tip">{r1(e.w)} × {r1(e.h)} mm</div>}
                    </div>
                  ))}
                </Sheet>
              </div>
            </div>
          </div>
        </div>
        <p className="ed-foot">
          파란 점선 = 접는 선 · 빨간 테두리 = 넘침 · Shift+클릭 여러 개 · 빈 곳 끌기 = 영역 선택 · Alt = 자석 끄기 · Space+끌기 = 화면 이동
        </p>
      </section>

      <aside className="ed-right insp">
        {selEls.length === 0 && <ThemePanel d={d} pick={pick} />}
        {selEls.length > 1 && (
          <MultiPanel n={selEls.length} align={align} distribute={distribute} duplicate={() => duplicate()} remove={remove} />
        )}
        {one && (
          <Inspector
            key={one.id}
            el={one}
            d={d}
            fit={over[one.id]}
            patch={patchSel}
            pick={pick}
            align={align}
            reorder={reorder}
            duplicate={() => duplicate()}
            remove={remove}
            openSkin={(id) => (setTab('skin'), setEditSkin(id))}
          />
        )}
      </aside>
    </div>
  );
}

/* ---------------- 보조 ---------------- */

const union = (list: Box[]): Box => {
  const x = Math.min(...list.map((e) => e.x));
  const y = Math.min(...list.map((e) => e.y));
  return { x, y, w: Math.max(...list.map((e) => e.x + e.w)) - x, h: Math.max(...list.map((e) => e.y + e.h)) - y };
};
const hit = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const boxStyle = (b: Box): CSSProperties => ({ left: `${b.x}mm`, top: `${b.y}mm`, width: `${b.w}mm`, height: `${b.h}mm` });
const centersOf = (folds: number[]) => {
  const e = [0, ...folds, SHEET_W];
  return e.slice(0, -1).map((v, i) => (v + e[i + 1]) / 2);
};
function snap(vals: number[], cands: number[], thr: number) {
  let best: { d: number; line: number } | null = null;
  for (const v of vals)
    for (const c of cands) {
      const dd = c - v;
      if (Math.abs(dd) <= thr && (!best || Math.abs(dd) < Math.abs(best.d))) best = { d: dd, line: c };
    }
  return best;
}

/* ---------------- 넣기 ---------------- */

function AddPanel({
  addSlot, addText, add, center,
}: {
  addSlot: (b: BlockKind) => void;
  addText: (t?: string, o?: Partial<TextEl>) => void;
  add: (el: El) => void;
  center: (w: number, h: number) => { x: number; y: number };
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="panel">
      <h4>매주 바뀌는 칸</h4>
      <p className="hint">글은 "이번 주" 화면에서 입력합니다. 항목이 늘면 칸 안에서 자동으로 늘어납니다.</p>
      <div className="grid2">
        {(Object.keys(BLOCK_LABELS) as BlockKind[]).map((k) => (
          <button key={k} onClick={() => addSlot(k)}>{BLOCK_LABELS[k]}</button>
        ))}
      </div>
      <h4>글자</h4>
      <div className="grid2">
        <button onClick={() => addText('제목을 입력하세요', { size: 18, weight: 700, font: 'serif' })}>제목</button>
        <button onClick={() => addText()}>본문 글자</button>
        <button onClick={() => addText('{{설교 제목}}', { size: 16, weight: 700, font: 'serif' })}>설교 제목</button>
        <button onClick={() => addText('{{표지 말씀}}', { size: 20, font: 'brush', h: 30 } as Partial<TextEl>)}>표지 말씀</button>
      </div>
      <h4>모양 · 그림</h4>
      <div className="grid2">
        <button onClick={() => add({ id: uid(), type: 'shape', shape: 'rect', ...center(40, 25), w: 40, h: 25, fill: '@soft', stroke: '@accent', sw: 0, radius: 3 })}>사각형</button>
        <button onClick={() => add({ id: uid(), type: 'shape', shape: 'ellipse', ...center(25, 25), w: 25, h: 25, fill: '@accent', stroke: '@accent', sw: 0, radius: 0, opacity: 0.85 })}>원</button>
        <button onClick={() => add({ id: uid(), type: 'shape', shape: 'line', ...center(60, 1), w: 60, h: 1, fill: '@accent', stroke: '@accent', sw: 0.35, radius: 0 })}>선</button>
        <button onClick={() => add({ id: uid(), type: 'qr', ...center(16, 20), w: 16, h: 20, link: 'viewer', label: '모바일 주보', color: '@ink' })}>QR 코드</button>
        <button className="wide" onClick={() => fileRef.current?.click()}>이미지 파일…</button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const src = await readImage(f, 1600);
          const img = await loadImg(src);
          const w = 60, h = r1((60 * img.naturalHeight) / img.naturalWidth);
          add({ id: uid(), type: 'image', src, ...center(w, h), w, h, cover: true, radius: 0 });
        }}
      />
      <h4>자리표시</h4>
      <p className="hint">글자 요소에 아래 표시를 쓰면 매주 내용이 자동으로 들어갑니다.</p>
      <div className="chips">
        {PLACEHOLDERS.map((p) => (
          <button key={p.k} className="chip" onClick={() => addText(`{{${p.k}}}`)}>{`{{${p.k}}}`}</button>
        ))}
      </div>
    </div>
  );
}

/* ---------------- 배경·색 ---------------- */

function BgPanel({ d, side, pick }: { d: Design; side: SideKey; pick: (cb: (c: string) => void) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pal, setPal] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const s = d.sides[side];
  const setBg = (bg: string) => patchDesign((x) => ({ ...x, sides: { ...x.sides, [side]: { ...x.sides[side], bg } } }));
  const sug = pal ? suggestTheme(pal) : null;
  return (
    <div className="panel">
      <h4>{side === 'outside' ? '바깥면' : '안쪽면'} 배경 그림</h4>
      <p className="hint">
        미리캔버스 등에서 <b>A4 가로(297×210mm)</b>로 만들고, 글이 들어갈 자리는 비워서 내려받으세요. 개수가 바뀌는 줄·카드는
        넣지 말고 "스킨"으로 따로 만듭니다.
      </p>
      {s.bg ? (
        <div className="bg-thumb">
          <img src={s.bg} alt="" />
          <span>{fmtBytes(bytesOf(s.bg))}</span>
        </div>
      ) : (
        <div className="bg-empty">배경 그림 없음</div>
      )}
      <div className="grid2">
        <button className="primary" onClick={() => fileRef.current?.click()}>{s.bg ? '바꾸기…' : '그림 넣기…'}</button>
        <button disabled={!s.bg} onClick={() => setBg('')}>빼기</button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setBusy(true);
          try {
            const src = await readImage(f);
            const img = await loadImg(src);
            const r = img.naturalWidth / img.naturalHeight;
            if (Math.abs(r - SHEET_W / SHEET_H) > 0.04) alert(`그림 비율이 A4 가로(1.414)와 다릅니다 (${r.toFixed(2)}). 늘어나 보일 수 있습니다.`);
            setBg(src);
            setPal(null);
          } finally {
            setBusy(false);
          }
        }}
      />
      {busy && <p className="hint">그림을 줄이는 중…</p>}

      <h4>테마 색 뽑기</h4>
      <p className="hint">배경 그림에서 대표색을 뽑아 제목·표·카드 색을 맞춥니다. 글자 대비는 자동으로 확인합니다.</p>
      <button
        className="block"
        disabled={!s.bg}
        onClick={async () => setPal(await extractPalette(s.bg))}
      >
        배경에서 색 뽑기
      </button>
      {pal && sug && (
        <div className="pal">
          <div className="swatches">
            {pal.map((c) => <span key={c} style={{ background: c }} title={c} />)}
          </div>
          <div className="sug">
            {(['paper', 'ink', 'accent', 'accent2', 'soft'] as const).map((k) => (
              <div key={k}>
                <span style={{ background: sug[k] }} />
                <small>{{ paper: '종이', ink: '글자', accent: '강조', accent2: '보조', soft: '연한' }[k]}</small>
              </div>
            ))}
          </div>
          <div className="sug-demo" style={{ background: sug.paper, color: sug.ink }}>
            <span style={{ background: sug.accent }}>예배 안내</span> 주일 2부 예배 11:00
            <i style={{ background: sug.soft }}>섬김 카드</i>
          </div>
          <button className="primary block" onClick={() => patchDesign((x) => ({ ...x, theme: { ...x.theme, ...sug } }))}>
            이 색으로 테마 바꾸기
          </button>
        </div>
      )}
      <h4>종이 색</h4>
      <ColorField label="배경 그림이 없을 때" v={s.bgColor} theme={d.theme} pick={pick}
        set={(v) => patchDesign((x) => ({ ...x, sides: { ...x.sides, [side]: { ...x.sides[side], bgColor: v } } }), 'bgc')} />
    </div>
  );
}

/* ---------------- 스킨 ---------------- */

function SkinPanel({
  d, editId, setEditId, startCrop, cropping, hasBg,
}: {
  d: Design; editId: string | null; setEditId: (id: string | null) => void; startCrop: () => void; cropping: boolean; hasBg: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const sk = d.skins.find((s) => s.id === editId);
  const setSkin = (patch: Partial<Skin>, key = '') =>
    sk && patchDesign((x) => ({ ...x, skins: x.skins.map((s) => (s.id === sk.id ? { ...s, ...patch } : s)) }), key && `skin:${sk.id}:${key}`);
  const used = (id: string) =>
    (['outside', 'inside'] as const).reduce((n, sd) => n + d.sides[sd].els.filter((e) => e.type === 'slot' && (e.headSkin === id || e.itemSkin === id)).length, 0);
  return (
    <div className="panel">
      <h4>스킨이란?</h4>
      <p className="hint">
        줄·카드 <b>한 개짜리 그림</b>입니다. 모서리는 그대로 두고 가운데만 늘여서 항목마다 깔기 때문에, 청소 구역이 4개에서 5개가 돼도
        새 그림 없이 같은 모양으로 늘어납니다.
      </p>
      <div className="grid2">
        <button onClick={() => fileRef.current?.click()}>그림으로 만들기…</button>
        <button className={cropping ? 'on' : ''} disabled={!hasBg} onClick={startCrop} title={hasBg ? '' : '배경 그림이 있어야 합니다'}>
          배경에서 잘라내기
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const src = await readImage(f, 800);
          const img = await loadImg(src);
          const s = Math.round(Math.min(img.naturalWidth, img.naturalHeight) * 0.3);
          const skin: Skin = { id: uid(), name: f.name.replace(/\.[^.]+$/, ''), src, slice: [s, s, s, s], edge: 3, pad: 0.8, repeat: 'stretch' };
          patchDesign((x) => ({ ...x, skins: [...x.skins, skin] }));
          setEditId(skin.id);
        }}
      />
      <ul className="skins">
        {d.skins.map((s) => (
          <li key={s.id} className={s.id === editId ? 'on' : ''} onClick={() => setEditId(s.id === editId ? null : s.id)}>
            <div className="skin-prev" style={skinStyle(s)}>가나다</div>
            <div>
              <b>{s.name}</b>
              <small>{used(s.id)}곳에 사용</small>
            </div>
          </li>
        ))}
        {!d.skins.length && <li className="empty">아직 스킨이 없습니다</li>}
      </ul>
      {sk && (
        <div className="skin-edit">
          <label className="f">
            <span>이름</span>
            <input value={sk.name} onChange={(e) => setSkin({ name: e.target.value }, 'name')} />
          </label>
          <SliceEditor sk={sk} set={setSkin} />
          <div className="grid2 f2">
            <label className="f">
              <span>모서리 두께 (mm)</span>
              <input type="number" step={0.2} min={0.4} value={sk.edge} onChange={(e) => setSkin({ edge: Math.max(0.4, +e.target.value) }, 'edge')} />
            </label>
            <label className="f">
              <span>안쪽 여백 (mm)</span>
              <input type="number" step={0.2} min={0} value={sk.pad} onChange={(e) => setSkin({ pad: Math.max(0, +e.target.value) }, 'pad')} />
            </label>
            <label className="f">
              <span>가운데 채우기</span>
              <select value={sk.repeat} onChange={(e) => setSkin({ repeat: e.target.value as Skin['repeat'] })}>
                <option value="stretch">늘이기</option>
                <option value="round">반복</option>
              </select>
            </label>
            <label className="f">
              <span>위 글자 색</span>
              <div className="crow">
                <input type="color" value={sk.ink || '#000000'} onChange={(e) => setSkin({ ink: e.target.value }, 'ink')} />
                <button className="mini" onClick={() => setSkin({ ink: undefined })}>기본</button>
              </div>
            </label>
          </div>
          <h4>늘어나는 모습</h4>
          <div className="skin-demo">
            <div style={skinStyle(sk)}>짧은 줄</div>
            <div style={skinStyle(sk)}>조금 더 긴 줄의 내용이 들어갑니다</div>
            <div style={{ ...skinStyle(sk), minHeight: '16mm' }}>여러 줄 카드<br />둘째 줄<br />셋째 줄</div>
          </div>
          <button
            className="danger block"
            onClick={() => {
              if (!confirm(`"${sk.name}" 스킨을 지울까요? 사용 중인 칸은 기본 모양으로 돌아갑니다.`)) return;
              patchDesign((x) => ({
                ...x,
                skins: x.skins.filter((s) => s.id !== sk.id),
                sides: Object.fromEntries(
                  (['outside', 'inside'] as const).map((sd) => [
                    sd,
                    {
                      ...x.sides[sd],
                      els: x.sides[sd].els.map((e) =>
                        e.type === 'slot'
                          ? { ...e, headSkin: e.headSkin === sk.id ? undefined : e.headSkin, itemSkin: e.itemSkin === sk.id ? undefined : e.itemSkin }
                          : e,
                      ),
                    },
                  ]),
                ) as Design['sides'],
              }));
              setEditId(null);
            }}
          >
            스킨 지우기
          </button>
        </div>
      )}
    </div>
  );
}

/** 9조각 자르는 선을 그림 위에서 끌어서 정한다 */
function SliceEditor({ sk, set }: { sk: Skin; set: (p: Partial<Skin>, key?: string) => void }) {
  const [nat, setNat] = useState<[number, number]>([100, 100]);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    loadImg(sk.src).then((i) => setNat([i.naturalWidth || 100, i.naturalHeight || 100]));
  }, [sk.src]);
  const [W, H] = nat;
  const [t, r, b, l] = sk.slice;
  const dragLine = (idx: 0 | 1 | 2 | 3) => (e: React.PointerEvent) => {
    e.preventDefault();
    const box = boxRef.current!.getBoundingClientRect();
    const mv = (ev: PointerEvent) => {
      const fx = Math.min(1, Math.max(0, (ev.clientX - box.left) / box.width));
      const fy = Math.min(1, Math.max(0, (ev.clientY - box.top) / box.height));
      const s = [...sk.slice] as Skin['slice'];
      if (idx === 0) s[0] = Math.round(Math.min(fy * H, H - s[2] - 1));
      if (idx === 2) s[2] = Math.round(Math.min((1 - fy) * H, H - s[0] - 1));
      if (idx === 3) s[3] = Math.round(Math.min(fx * W, W - s[1] - 1));
      if (idx === 1) s[1] = Math.round(Math.min((1 - fx) * W, W - s[3] - 1));
      set({ slice: s.map((v) => Math.max(1, v)) as Skin['slice'] }, 'slice');
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };
  return (
    <div className="slicer">
      <span className="lbl">자르는 선 — 선 바깥(모서리)은 그대로, 가운데는 늘어납니다</span>
      <div className="slicer-box" ref={boxRef} style={{ aspectRatio: `${W} / ${H}` }}>
        <img src={sk.src} alt="" draggable={false} />
        <div className="sl h" style={{ top: `${(t / H) * 100}%` }} onPointerDown={dragLine(0)} />
        <div className="sl h" style={{ top: `${(1 - b / H) * 100}%` }} onPointerDown={dragLine(2)} />
        <div className="sl v" style={{ left: `${(l / W) * 100}%` }} onPointerDown={dragLine(3)} />
        <div className="sl v" style={{ left: `${(1 - r / W) * 100}%` }} onPointerDown={dragLine(1)} />
      </div>
      <small className="hint">원본 {W}×{H}px · 위 {t} 오른쪽 {r} 아래 {b} 왼쪽 {l}</small>
    </div>
  );
}

/* ---------------- 레이어 ---------------- */

const TYPE_LABEL: Record<El['type'], string> = { slot: '칸', text: '글자', image: '그림', shape: '모양', qr: 'QR' };
const elName = (e: El) =>
  e.name || (e.type === 'text' ? e.text.slice(0, 16) : e.type === 'slot' ? BLOCK_LABELS[e.block] : e.type === 'shape' ? { rect: '사각형', ellipse: '원', line: '선' }[e.shape] : TYPE_LABEL[e.type]);

function Layers({
  els, sel, setSel, setEls, over,
}: {
  els: El[]; sel: string[]; setSel: (s: string[]) => void; setEls: (fn: (l: El[]) => El[], key?: string) => void; over: Record<string, FitInfo>;
}) {
  const toggle = (id: string, k: 'hidden' | 'locked') => setEls((l) => l.map((e) => (e.id === id ? { ...e, [k]: !e[k] } : e)));
  return (
    <div className="panel">
      <h4>레이어 <small>위가 앞</small></h4>
      <ul className="layers">
        {[...els].reverse().map((e) => (
          <li key={e.id} className={sel.includes(e.id) ? 'on' : ''}>
            <button className="lname" onClick={(ev) => setSel(ev.shiftKey ? [...sel, e.id] : [e.id])}>
              <i className={`ty ty-${e.type}`}>{TYPE_LABEL[e.type]}</i>
              {over[e.id]?.over && <span className="dot" title="넘침" />}
              <span className="nm">{elName(e)}</span>
            </button>
            <button className={`ic ${e.hidden ? 'off' : ''}`} title={e.hidden ? '보이기' : '숨기기'} onClick={() => toggle(e.id, 'hidden')}>
              {e.hidden ? '숨김' : '보임'}
            </button>
            <button className={`ic ${e.locked ? 'off' : ''}`} title={e.locked ? '잠금 풀기' : '잠그기'} onClick={() => toggle(e.id, 'locked')}>
              {e.locked ? '잠김' : '풀림'}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- 속성 ---------------- */

function ColorField({ label, v, set, theme, pick }: { label: string; v: Tok; set: (v: Tok) => void; theme: Theme; pick: (cb: (c: string) => void) => void }) {
  const isTok = v.startsWith('@');
  return (
    <label className="f">
      <span>{label}</span>
      <div className="crow">
        <select value={isTok ? v : v === 'transparent' ? 'transparent' : 'custom'} onChange={(e) => set(e.target.value === 'custom' ? col(v, theme) : e.target.value)}>
          {TOKENS.map((t) => <option key={t.k} value={t.k}>테마 · {t.label}</option>)}
          <option value="transparent">없음</option>
          <option value="custom">직접 고르기</option>
        </select>
        <input type="color" value={v === 'transparent' ? '#ffffff' : col(v, theme)} onChange={(e) => set(e.target.value)} />
        <button className="mini" title="스포이드" onClick={(e) => (e.preventDefault(), pick(set))}>스포이드</button>
      </div>
    </label>
  );
}

function Num({ label, v, set, step = 0.5, min }: { label: string; v: number; set: (n: number) => void; step?: number; min?: number }) {
  return (
    <label className="f">
      <span>{label}</span>
      <input type="number" step={step} min={min} value={Number.isFinite(v) ? r1(v) : 0} onChange={(e) => set(+e.target.value)} />
    </label>
  );
}

function FontSel({ v, set }: { v: FontKey; set: (f: FontKey) => void }) {
  return (
    <label className="f">
      <span>글꼴</span>
      <select value={v} onChange={(e) => set(e.target.value as FontKey)}>
        {(Object.keys(FONTS) as FontKey[]).map((k) => (
          <option key={k} value={k} style={{ fontFamily: FONTS[k].css }}>{FONTS[k].label}</option>
        ))}
      </select>
    </label>
  );
}

function Seg<T extends string | number>({ label, v, opts, set }: { label: string; v: T; opts: [T, string][]; set: (v: T) => void }) {
  return (
    <div className="f">
      <span>{label}</span>
      <div className="seg small">
        {opts.map(([k, l]) => (
          <button key={String(k)} className={v === k ? 'on' : ''} onClick={() => set(k)}>{l}</button>
        ))}
      </div>
    </div>
  );
}

function AlignBar({ align }: { align: (h: 'l' | 'c' | 'r' | 't' | 'm' | 'b') => void }) {
  return (
    <div className="alignbar">
      {([['l', '왼쪽'], ['c', '가로 가운데'], ['r', '오른쪽'], ['t', '위'], ['m', '세로 가운데'], ['b', '아래']] as const).map(([k, t]) => (
        <button key={k} title={t} onClick={() => align(k)}><AlignIcon k={k} /></button>
      ))}
    </div>
  );
}
function AlignIcon({ k }: { k: string }) {
  const v = k === 'l' || k === 'c' || k === 'r';
  const pos = { l: 3, c: 8, r: 13, t: 3, m: 8, b: 13 }[k] ?? 8;
  return (
    <svg width="16" height="16" viewBox="0 0 16 16">
      {v ? <line x1={pos} y1="1" x2={pos} y2="15" stroke="currentColor" /> : <line x1="1" y1={pos} x2="15" y2={pos} stroke="currentColor" />}
      {v ? (
        <>
          <rect x={k === 'l' ? 3 : k === 'c' ? 4 : 5} y="3.5" width="8" height="3" fill="currentColor" />
          <rect x={k === 'l' ? 3 : k === 'c' ? 5.5 : 8} y="9.5" width="5" height="3" fill="currentColor" />
        </>
      ) : (
        <>
          <rect y={k === 't' ? 3 : k === 'm' ? 4 : 5} x="3.5" height="8" width="3" fill="currentColor" />
          <rect y={k === 't' ? 3 : k === 'm' ? 5.5 : 8} x="9.5" height="5" width="3" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

function MultiPanel({ n, align, distribute, duplicate, remove }: {
  n: number; align: (h: 'l' | 'c' | 'r' | 't' | 'm' | 'b') => void; distribute: (a: 'x' | 'y') => void; duplicate: () => void; remove: () => void;
}) {
  return (
    <div className="panel">
      <h3>{n}개 선택</h3>
      <span className="lbl">선택 영역 기준 정렬</span>
      <AlignBar align={align} />
      <div className="grid2">
        <button disabled={n < 3} onClick={() => distribute('x')}>가로 간격 같게</button>
        <button disabled={n < 3} onClick={() => distribute('y')}>세로 간격 같게</button>
        <button onClick={duplicate}>복제</button>
        <button className="danger" onClick={remove}>삭제</button>
      </div>
    </div>
  );
}

function Inspector({
  el, d, fit, patch, pick, align, reorder, duplicate, remove, openSkin,
}: {
  el: El; d: Design; fit?: FitInfo; patch: (p: Partial<El>, key?: string) => void; pick: (cb: (c: string) => void) => void;
  align: (h: 'l' | 'c' | 'r' | 't' | 'm' | 'b') => void; reorder: (d: 'front' | 'back' | 'up' | 'down') => void;
  duplicate: () => void; remove: () => void; openSkin: (id: string) => void;
}) {
  const t = d.theme;
  const C = (label: string, k: string) => (
    <ColorField label={label} v={(el as unknown as Record<string, Tok>)[k] ?? 'transparent'} theme={t} pick={pick} set={(v) => patch({ [k]: v } as Partial<El>, k)} />
  );
  return (
    <div className="panel">
      <h3>
        {TYPE_LABEL[el.type]} <small>{elName(el)}</small>
      </h3>
      {fit && el.type !== 'image' && (
        <div className={`fit-note ${fit.over ? 'bad' : fit.scale < 0.97 ? 'mid' : 'good'}`}>
          {fit.over ? '내용이 칸을 넘칩니다. 칸을 키우거나 글자를 줄이세요.' : fit.scale < 0.97 ? `자동 축소로 들어갑니다 (${Math.round(fit.scale * 100)}%)` : '칸에 잘 들어갑니다'}
        </div>
      )}
      <div className="pactions">
        <button onClick={duplicate}>복제</button>
        <button onClick={() => patch({ locked: !el.locked })}>{el.locked ? '잠금 풀기' : '잠그기'}</button>
        <button onClick={() => reorder('front')}>맨 앞</button>
        <button onClick={() => reorder('back')}>맨 뒤</button>
        <button className="danger" onClick={remove}>삭제</button>
      </div>
      <span className="lbl">칸(접는 선 사이) 기준 정렬</span>
      <AlignBar align={align} />

      <label className="f">
        <span>이름 (레이어에 표시)</span>
        <input value={el.name ?? ''} placeholder={elName(el)} onChange={(e) => patch({ name: e.target.value }, 'name')} />
      </label>

      {el.type === 'slot' && <SlotProps el={el} d={d} patch={patch} C={C} openSkin={openSkin} />}

      {el.type === 'text' && (
        <>
          <label className="f">
            <span>내용 · {'{{설교 제목}}'} 같은 자리표시 가능</span>
            <textarea rows={3} value={el.text} onChange={(e) => patch({ text: e.target.value }, 'text')} />
          </label>
          <div className="grid2 f2">
            <FontSel v={el.font} set={(f) => patch({ font: f })} />
            <Num label="크기 (pt)" v={el.size} step={0.5} min={4} set={(v) => patch({ size: v }, 'size')} />
            {C('글자색', 'color')}
            {C('바탕', 'bg')}
            <Seg label="굵기" v={el.weight} opts={[[400, '보통'], [700, '굵게'], [900, '아주']]} set={(v) => patch({ weight: v })} />
            <Seg label="정렬" v={el.align} opts={[['left', '왼'], ['center', '가운데'], ['right', '오른']]} set={(v) => patch({ align: v })} />
            <Seg label="세로" v={el.valign} opts={[['top', '위'], ['middle', '가운데'], ['bottom', '아래']]} set={(v) => patch({ valign: v })} />
            <Num label="줄 간격" v={el.lh} step={0.05} set={(v) => patch({ lh: v }, 'lh')} />
            <Num label="자간 (em)" v={el.ls} step={0.02} set={(v) => patch({ ls: v }, 'ls')} />
            <Num label="모서리 (mm)" v={el.radius ?? 0} step={0.5} min={0} set={(v) => patch({ radius: v }, 'radius')} />
          </div>
          <label className="chk">
            <input type="checkbox" checked={el.fit} onChange={(e) => patch({ fit: e.target.checked })} /> 넘치면 글자 자동 축소
          </label>
        </>
      )}

      {el.type === 'shape' && (
        <div className="grid2 f2">
          {el.shape !== 'line' && C('채우기', 'fill')}
          {C(el.shape === 'line' ? '선 색' : '테두리', 'stroke')}
          <Num label={el.shape === 'line' ? '두께 (mm)' : '테두리 두께'} v={el.sw} step={0.1} min={0} set={(v) => patch({ sw: v }, 'sw')} />
          {el.shape === 'rect' && <Num label="모서리 (mm)" v={el.radius} step={0.5} min={0} set={(v) => patch({ radius: v }, 'radius')} />}
        </div>
      )}

      {el.type === 'image' && (
        <div className="grid2 f2">
          <Seg label="맞춤" v={el.cover ? 'c' : 'f'} opts={[['c', '채우기'], ['f', '전체 보이기']]} set={(v) => patch({ cover: v === 'c' })} />
          <Num label="모서리 (mm)" v={el.radius} step={0.5} min={0} set={(v) => patch({ radius: v }, 'radius')} />
        </div>
      )}

      {el.type === 'qr' && (
        <QrProps el={el} patch={patch} C={C} />
      )}

      <div className="grid2 f2 geo">
        <Num label="X (mm)" v={el.x} set={(v) => patch({ x: v }, 'x')} />
        <Num label="Y (mm)" v={el.y} set={(v) => patch({ y: v }, 'y')} />
        <Num label="너비" v={el.w} min={1} set={(v) => patch({ w: Math.max(1, v) }, 'w')} />
        <Num label="높이" v={el.h} min={1} set={(v) => patch({ h: Math.max(1, v) }, 'h')} />
        <Num label="회전 (°)" v={el.rot ?? 0} step={1} set={(v) => patch({ rot: v }, 'rot')} />
        <label className="f">
          <span>투명도 {Math.round((el.opacity ?? 1) * 100)}%</span>
          <input type="range" min={0.05} max={1} step={0.05} value={el.opacity ?? 1} onChange={(e) => patch({ opacity: +e.target.value }, 'op')} />
        </label>
      </div>
    </div>
  );
}

function QrProps({ el, patch, C }: { el: El & { type: 'qr' }; patch: (p: Partial<El>, key?: string) => void; C: (l: string, k: string) => JSX.Element }) {
  const p = useProject();
  return (
    <div className="grid2 f2">
      <label className="f wide">
        <span>연결할 곳</span>
        <select value={el.link} onChange={(e) => patch({ link: e.target.value })}>
          <option value="viewer">교인용 모바일 주보</option>
          {p.church.links.map((l) => <option key={l.id} value={l.id}>{l.a}</option>)}
        </select>
      </label>
      <label className="f">
        <span>아래 글자</span>
        <input value={el.label} onChange={(e) => patch({ label: e.target.value }, 'label')} />
      </label>
      {C('색', 'color')}
    </div>
  );
}

function SlotProps({
  el, d, patch, C, openSkin,
}: {
  el: SlotEl; d: Design; patch: (p: Partial<El>, key?: string) => void; C: (l: string, k: string) => JSX.Element; openSkin: (id: string) => void;
}) {
  const skinSel = (label: string, k: 'headSkin' | 'itemSkin') => (
    <label className="f">
      <span>{label}</span>
      <div className="crow">
        <select value={el[k] ?? ''} onChange={(e) => patch({ [k]: e.target.value || undefined } as Partial<El>)}>
          <option value="">기본 모양</option>
          {d.skins.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        {el[k] && <button className="mini" onClick={() => openSkin(el[k]!)}>편집</button>}
      </div>
    </label>
  );
  return (
    <>
      <label className="f">
        <span>들어갈 내용</span>
        <select value={el.block} onChange={(e) => patch({ block: e.target.value as BlockKind })}>
          {(Object.keys(BLOCK_LABELS) as BlockKind[]).map((k) => <option key={k} value={k}>{BLOCK_LABELS[k]}</option>)}
        </select>
      </label>
      <label className="f">
        <span>제목 (비우면 제목 없음)</span>
        <input value={el.title} onChange={(e) => patch({ title: e.target.value }, 'title')} />
      </label>
      <div className="grid2 f2">
        <Seg label="제목 모양" v={el.head} opts={[['pill', '알약'], ['rule', '밑줄'], ['plain', '글자']]} set={(v) => patch({ head: v })} />
        {skinSel('제목 스킨', 'headSkin')}
        {skinSel('항목 스킨 (줄·카드)', 'itemSkin')}
        {el.block === 'serve' && (
          <Seg label="카드 열" v={el.cols ?? 2} opts={[[1, '1'], [2, '2'], [3, '3']]} set={(v) => patch({ cols: v })} />
        )}
        <FontSel v={el.font} set={(f) => patch({ font: f })} />
        <Num label="글자 크기 (pt)" v={el.size} step={0.2} min={5} set={(v) => patch({ size: v }, 'size')} />
        {C('글자색', 'color')}
        {C('강조색', 'accent')}
      </div>
      <label className="chk">
        <input type="checkbox" checked={el.fit} onChange={(e) => patch({ fit: e.target.checked })} /> 넘치면 글자 자동 축소 (최소 66%)
      </label>
    </>
  );
}

/* ---------------- 테마 ---------------- */

function ThemePanel({ d, pick }: { d: Design; pick: (cb: (c: string) => void) => void }) {
  const t = d.theme;
  const setT = (patch: Partial<Theme>, key = '') => patchDesign((x) => ({ ...x, theme: { ...x.theme, ...patch } }), key && `theme:${key}`);
  const checks = useMemo(
    () => [
      { l: '본문 글자 / 종이', v: contrast(t.ink, t.paper), need: 7 },
      { l: '흰 글자 / 강조색', v: contrast('#ffffff', t.accent), need: 4.5 },
      { l: '보조색 / 종이', v: contrast(t.accent2, t.paper), need: 3 },
    ],
    [t],
  );
  return (
    <div className="panel">
      <h3>디자인 <small>요소를 고르면 그 속성이 나옵니다</small></h3>
      <label className="f">
        <span>이름</span>
        <input value={d.name} onChange={(e) => patchDesign((x) => ({ ...x, name: e.target.value }), 'dname')} />
      </label>
      <h4>테마 색</h4>
      <p className="hint">칸·제목·카드가 이 색을 따릅니다. "배경·색" 탭에서 배경 그림의 색을 뽑아 올 수 있습니다.</p>
      <div className="grid2 f2">
        {(['paper', 'ink', 'accent', 'accent2', 'soft'] as const).map((k) => (
          <label key={k} className="f">
            <span>{{ paper: '종이', ink: '글자', accent: '강조', accent2: '보조', soft: '연한 바탕' }[k]}</span>
            <div className="crow">
              <input type="color" value={t[k]} onChange={(e) => setT({ [k]: e.target.value }, k)} />
              <code>{t[k]}</code>
              <button className="mini" title="스포이드" onClick={() => pick((c) => setT({ [k]: c }))}>스포이드</button>
            </div>
          </label>
        ))}
      </div>
      <h4>글자 대비 (인쇄 가독성)</h4>
      <ul className="checks">
        {checks.map((c) => (
          <li key={c.l} className={c.v >= c.need ? 'ok' : 'bad'}>
            <span>{c.l}</span>
            <b>{c.v.toFixed(1)} : 1</b>
            <small>{c.v >= c.need ? '좋음' : `${c.need} 이상 권장`}</small>
          </li>
        ))}
      </ul>
      <h4>글꼴</h4>
      <div className="grid2 f2">
        {(['head', 'body', 'hand'] as const).map((k) => (
          <label key={k} className="f">
            <span>{{ head: '제목', body: '본문', hand: '손글씨' }[k]}</span>
            <select value={t[k]} onChange={(e) => setT({ [k]: e.target.value as FontKey })}>
              {(Object.keys(FONTS) as FontKey[]).map((f) => <option key={f} value={f}>{FONTS[f].label}</option>)}
            </select>
          </label>
        ))}
      </div>
      <h4>접는 선 (바깥면 기준, mm)</h4>
      <div className="grid2 f2">
        <Num label="첫째 선" v={d.folds[0]} set={(v) => patchDesign((x) => ({ ...x, folds: [v, x.folds[1]] }), 'f0')} />
        <Num label="둘째 선" v={d.folds[1]} set={(v) => patchDesign((x) => ({ ...x, folds: [x.folds[0], v] }), 'f1')} />
      </div>
      <p className="hint">접는면이 안으로 들어가도록 보통 97 / 197 (칸 너비 97·100·100)으로 둡니다. 안쪽면은 자동으로 뒤집힙니다.</p>
    </div>
  );
}
