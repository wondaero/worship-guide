/** 피그마식 디자인 편집기: 오토 레이아웃 프레임, 여러 개 선택, 그룹, 정렬, 확대/이동 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { El, ElType, FreeLayout, SectionId, SizeMode } from '../types';
import { useDb, update, viewerBaseUrl, byDateDesc, formatDate } from '../store';
import { FONTS, SECTION_LABELS, SECTION_ORDER, fontStack } from '../theme';
import { AdminBar } from './Admin';
import { themeVars } from './Blocks';
import {
  BLOCKS, FIELDS, FreeSheet, SHEET_H, SHEET_W, TOKENS, col, findEl, fixLayout, flatten, flowModes, insertIn, newEl, normGroups,
  panelsToFrames, pathTo, reid, removeIn, updateIn,
} from './free';
import { readImage } from './fields';

type Side = keyof FreeLayout;
type Box = { x: number; y: number; w: number; h: number };
const PX_MM = 96 / 25.4;
const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
type Handle = (typeof HANDLES)[number];

const TYPE_LABEL: Record<ElType, string> = {
  rect: '사각형', ellipse: '원', line: '선', text: '글상자', image: '이미지', field: '데이터 칸', block: '데이터 목록', qr: 'QR', frame: '프레임', group: '그룹',
};

const rot = (x: number, y: number, deg: number) => {
  const r = (deg * Math.PI) / 180;
  return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
};
const r1 = (v: number) => Math.round(v * 10) / 10;
const union = (bs: Box[]): Box => {
  const x = Math.min(...bs.map((b) => b.x));
  const y = Math.min(...bs.map((b) => b.y));
  return { x, y, w: Math.max(...bs.map((b) => b.x + b.w)) - x, h: Math.max(...bs.map((b) => b.y + b.h)) - y };
};
const hit = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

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
          <h2>디자인</h2>
          <p className="hint">테마를 골라 피그마처럼 프레임·도형·이미지·데이터 칸을 배치합니다. 매주 내용은 편집 화면에서 입력한 그대로 들어갑니다.</p>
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
  const [layout, setLayout] = useState<FreeLayout>(() => fixLayout(theme?.free ?? (theme ? panelsToFrames(s, theme) : { front: [], back: [] })));
  const [sel, setSel] = useState<string[]>([]);
  const [entered, setEntered] = useState<string | null>(null);
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({});
  const [over, setOver] = useState<Record<string, boolean>>({});
  const [boxes, setBoxes] = useState<Record<string, Box>>({});
  const [marquee, setMarquee] = useState<Box | null>(null);
  const [armed, setArmed] = useState('');
  const [zoom, setZoom] = useState<number | null>(null);
  const [fitScale, setFitScale] = useState(0.6);
  const scale = zoom ?? fitScale;

  const past = useRef<FreeLayout[]>([]);
  const future = useRef<FreeLayout[]>([]);
  const lastEdit = useRef({ key: '', t: 0 });
  const clip = useRef<El[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const space = useRef(false);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  /* ---------- 화면 맞춤 ---------- */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() =>
      setFitScale(Math.max(0.2, Math.min((el.clientWidth - 48) / (SHEET_W * PX_MM), (el.clientHeight - 48) / (SHEET_H * PX_MM)))),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* ---------- 저장 / 되돌리기 ---------- */
  const save = useCallback(
    (next: FreeLayout) =>
      update((d) => {
        const t = d.themes.find((x) => x.id === id);
        if (t) t.free = next;
      }),
    [id],
  );
  const commit = useCallback(
    (next: FreeLayout, prev: FreeLayout = layoutRef.current, key = '') => {
      const now = Date.now();
      const same = key && lastEdit.current.key === key && now - lastEdit.current.t < 1000;
      if (!same) {
        past.current.push(prev);
        if (past.current.length > 100) past.current.shift();
        future.current = [];
      }
      lastEdit.current = { key, t: now };
      setLayout(next);
      save(next);
    },
    [save],
  );
  const els = layout[side];
  const setList = (fn: (l: El[]) => El[], key = '') => commit({ ...layout, [side]: normGroups(fn(layout[side])) }, layout, key);
  const undo = () => {
    const p = past.current.pop();
    if (!p) return;
    future.current.push(layoutRef.current);
    setLayout(p);
    save(p);
  };
  const redo = () => {
    const n = future.current.pop();
    if (!n) return;
    past.current.push(layoutRef.current);
    setLayout(n);
    save(n);
  };

  /* ---------- 위치 측정 (프레임 안 요소의 실제 위치) ---------- */
  const measure = useCallback(() => {
    const sh = sheetRef.current;
    if (!sh) return;
    const r = sh.getBoundingClientRect();
    const k = 1 / (scale * PX_MM);
    const m: Record<string, Box> = {};
    sh.querySelectorAll<HTMLElement>('.free-root [data-id]').forEach((n) => {
      const q = n.getBoundingClientRect();
      m[n.dataset.id!] = { x: r1((q.left - r.left) * k), y: r1((q.top - r.top) * k), w: r1(q.width * k), h: r1(q.height * k) };
    });
    setBoxes((old) => (JSON.stringify(old) === JSON.stringify(m) ? old : m));
  }, [scale]);
  useLayoutEffect(measure);
  useEffect(() => {
    document.fonts?.ready.then(measure);
  }, [measure]);

  /* ---------- 선택 정보 ---------- */
  const info = (eid: string) => findEl(els, eid);
  const isAbs = (eid: string) => {
    const f = info(eid);
    return !!f && (!f.parent || f.parent.type === 'group');
  };
  const offsetOf = (eid: string) => {
    // 그룹 안 요소의 시트 기준 좌표 보정
    const p = pathTo(els, eid).slice(0, -1);
    return p.reduce((o, g) => (g.type === 'group' ? { x: o.x + g.x, y: o.y + g.y } : o), { x: 0, y: 0 });
  };
  const sheetBox = (eid: string): Box | null => {
    const f = info(eid);
    if (!f) return null;
    if (isAbs(eid)) {
      const o = offsetOf(eid);
      return { x: f.el.x + o.x, y: f.el.y + o.y, w: f.el.w, h: f.el.h };
    }
    return boxes[eid] ?? null;
  };
  const selEls = sel.map((x) => info(x)?.el).filter(Boolean) as El[];
  const single = selEls.length === 1 ? selEls[0] : null;
  const singleInfo = single ? info(single.id) : null;
  /** 같은 목록(최상위 또는 같은 그룹)에 있는 선택 요소들 */
  const absSiblings = () => {
    const fs = sel.map(info).filter((f): f is NonNullable<typeof f> => !!f && (!f.parent || f.parent.type === 'group'));
    if (!fs.length) return { parentId: null as string | null, list: [] as El[] };
    const pid = fs[0].parent?.id ?? null;
    return { parentId: pid, list: fs.filter((f) => (f.parent?.id ?? null) === pid).map((f) => f.el) };
  };
  const contextList = () => (entered ? info(entered)?.el.children ?? [] : els);

  /* ---------- 편집 동작 ---------- */
  const patch = (p: Partial<El>, key = '') => single && setList((l) => updateIn(l, single.id, (e) => ({ ...e, ...p })), key ? `${single.id}:${key}` : '');

  const add = (el: El) => {
    const f = singleInfo;
    if (f && f.el.type === 'frame') {
      setList((l) => insertIn(l, f.el.id, [flowModes(el)]));
    } else if (f && f.parent?.type === 'frame') {
      setList((l) => insertIn(l, f.parent!.id, [flowModes(el)], f.index + 1));
    } else {
      // 지금 보고 있는 면의 가운데에, 연달아 넣으면 조금씩 비켜서 놓는다
      setList((l) => {
        const n = l.filter((o) => o.type !== 'frame').length % 6;
        return [...l, { ...el, x: r1(SHEET_W / 2 - el.w / 2 + n * 4), y: r1(SHEET_H / 2 - el.h / 2 + n * 4) }];
      });
    }
    setSel([el.id]);
  };
  const remove = () => {
    if (!sel.length) return;
    setList((l) => removeIn(l, sel));
    setSel([]);
  };
  const duplicate = (src: El[] = selEls) => {
    if (!src.length) return;
    let next = layout[side];
    const ids: string[] = [];
    for (const e of src) {
      const f = findEl(next, e.id);
      const c = reid(e);
      ids.push(c.id);
      if (f && f.parent?.type !== 'frame') (c.x += 5), (c.y += 5);
      if (f) next = insertIn(next, f.parent?.id ?? null, [c], f.index + 1);
      else next = [...next, { ...c, x: c.x + 5, y: c.y + 5 }];
    }
    setList(() => next);
    setSel(ids);
  };
  const reorder = (dir: 'up' | 'down' | 'top' | 'bottom') => {
    if (!singleInfo) return;
    const { parent, list, index } = singleInfo;
    const n = [...list];
    const [it] = n.splice(index, 1);
    const j = dir === 'top' ? n.length : dir === 'bottom' ? 0 : dir === 'up' ? Math.min(n.length, index + 1) : Math.max(0, index - 1);
    n.splice(j, 0, it);
    setList((l) => (parent ? updateIn(l, parent.id, (p) => ({ ...p, children: n })) : n));
  };
  const group = () => {
    const { parentId, list } = absSiblings();
    if (list.length < 2) return;
    const u = union(list);
    const g = newEl('group', { x: u.x, y: u.y, w: u.w, h: u.h, children: list.map((e) => ({ ...e, x: e.x - u.x, y: e.y - u.y })) });
    const parentList = parentId ? info(parentId)!.el.children! : els;
    const ids = list.map((e) => e.id);
    const idx = Math.max(...ids.map((id) => parentList.findIndex((x) => x.id === id)));
    // 원본을 먼저 빼고(같은 id가 그룹 안에도 있으므로 순서 중요) 남은 자리 기준으로 넣는다
    const at = parentList.slice(0, idx + 1).filter((x) => !ids.includes(x.id)).length;
    setList((l) => insertIn(removeIn(l, ids), parentId, [g], at));
    setSel([g.id]);
  };
  const ungroup = () => {
    if (!single || single.type !== 'group' || !singleInfo) return;
    const kids = (single.children ?? []).map((c) => ({ ...c, x: c.x + single.x, y: c.y + single.y }));
    setList((l) => insertIn(removeIn(l, [single.id]), singleInfo.parent?.id ?? null, kids, singleInfo.index));
    setSel(kids.map((k) => k.id));
    setEntered(null);
  };
  const wrapFrame = () => {
    const { parentId, list } = absSiblings();
    if (!list.length) return;
    const u = union(list);
    const kids = [...list].sort((a, c) => a.y - c.y).map(flowModes);
    const f = newEl('frame', { x: u.x, y: u.y, w: u.w, h: u.h, padX: 0, padY: 0, gap: 3, children: kids });
    setList((l) => insertIn(removeIn(l, list.map((e) => e.id)), parentId, [f]));
    setSel([f.id]);
  };
  const intoFrame = (frameId: string) => {
    if (!single) return;
    const moved = flowModes(single);
    setList((l) => insertIn(removeIn(l, [single.id]), frameId, [moved]));
  };
  const outOfFrame = () => {
    if (!single) return;
    const bx = boxes[single.id] ?? { x: 20, y: 20, w: single.w, h: single.h };
    const moved: El = { ...single, ...bx, wMode: 'fixed', hMode: 'fixed' };
    setList((l) => [...removeIn(l, [single.id]), moved]);
  };
  const align = (how: 'l' | 'c' | 'r' | 't' | 'm' | 'b') => {
    const { list } = absSiblings();
    if (!list.length) return;
    const off = offsetOf(list[0].id);
    const bound = list.length > 1 ? union(list) : { x: -off.x, y: -off.y, w: SHEET_W, h: SHEET_H };
    const ids = list.map((e) => e.id);
    setList((l) => {
      let n = l;
      for (const eid of ids)
        n = updateIn(n, eid, (e) => {
          const v = { ...e };
          if (how === 'l') v.x = bound.x;
          if (how === 'c') v.x = bound.x + (bound.w - e.w) / 2;
          if (how === 'r') v.x = bound.x + bound.w - e.w;
          if (how === 't') v.y = bound.y;
          if (how === 'm') v.y = bound.y + (bound.h - e.h) / 2;
          if (how === 'b') v.y = bound.y + bound.h - e.h;
          return { ...v, x: r1(v.x), y: r1(v.y) };
        });
      return n;
    });
  };
  const distribute = (axis: 'x' | 'y') => {
    const { list } = absSiblings();
    if (list.length < 3) return;
    const L = axis === 'x' ? 'w' : 'h';
    const sorted = [...list].sort((a, c) => a[axis] - c[axis]);
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const total = last[axis] + last[L] - first[axis];
    const gap = (total - sorted.reduce((t, e) => t + e[L], 0)) / (sorted.length - 1);
    let cur = first[axis];
    const pos: Record<string, number> = {};
    for (const e of sorted) {
      pos[e.id] = r1(cur);
      cur += e[L] + gap;
    }
    setList((l) => sorted.reduce((n, e) => updateIn(n, e.id, (v) => ({ ...v, [axis]: pos[e.id] })), l));
  };
  const selectAll = () => setSel(contextList().filter((e) => !e.locked).map((e) => e.id));

  /* ---------- 키보드 ---------- */
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select')) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (e.code === 'Space') return e.preventDefault(), (space.current = true);
      if (mod && k === 'z') return e.preventDefault(), e.shiftKey ? redo() : undo();
      if (mod && k === 'y') return e.preventDefault(), redo();
      if (mod && k === 'd') return e.preventDefault(), duplicate();
      if (mod && k === 'a') return e.preventDefault(), selectAll();
      if (mod && k === 'g') return e.preventDefault(), e.shiftKey ? ungroup() : group();
      if (mod && k === 'c') return (clip.current = selEls.map((x) => structuredClone(x)));
      if (mod && k === 'v' && clip.current.length) return e.preventDefault(), duplicate(clip.current);
      if (mod && (k === '=' || k === '+')) return e.preventDefault(), setZoom(Math.min(4, scale * 1.25));
      if (mod && k === '-') return e.preventDefault(), setZoom(Math.max(0.2, scale / 1.25));
      if (mod && k === '0') return e.preventDefault(), setZoom(null);
      if (e.key === 'Escape') return sel.length ? setSel([]) : setEntered(null);
      if (!sel.length) return;
      if (e.key === 'Delete' || e.key === 'Backspace') return e.preventDefault(), remove();
      const st = e.shiftKey ? 5 : 0.5;
      const mv: Record<string, [number, number]> = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] };
      if (mv[e.key]) {
        e.preventDefault();
        const ids = sel.filter((x) => isAbs(x) && !info(x)?.el.locked);
        setList((l) => ids.reduce((n, x) => updateIn(n, x, (v) => ({ ...v, x: r1(v.x + mv[e.key][0]), y: r1(v.y + mv[e.key][1]) })), l), 'nudge');
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') space.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  });

  /* ---------- Ctrl+휠 확대 ---------- */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const mx = e.clientX - r.left + el.scrollLeft;
      const my = e.clientY - r.top + el.scrollTop;
      const next = Math.max(0.2, Math.min(4, scale * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
      const ratio = next / scale;
      setZoom(next);
      requestAnimationFrame(() => {
        el.scrollLeft = mx * ratio - (e.clientX - r.left);
        el.scrollTop = my * ratio - (e.clientY - r.top);
      });
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [scale]);

  /* ---------- 마우스: 선택·이동·크기·회전·영역 선택·화면 이동 ---------- */
  const k = 1 / (scale * PX_MM);
  const folds = (() => {
    const [a, b2, c] = s.print.outer;
    return side === 'front' ? [a, a + b2] : [c, c + b2];
  })();
  const toMM = (ev: { clientX: number; clientY: number }) => {
    const r = sheetRef.current!.getBoundingClientRect();
    return { x: (ev.clientX - r.left) * k, y: (ev.clientY - r.top) * k };
  };
  const drag = (onMove: (ev: PointerEvent) => void, onUp: () => void) => {
    const up = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', up);
      onUp();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', up);
  };

  const startPan = (e: React.PointerEvent) => {
    const el = scrollRef.current!;
    const sx = e.clientX;
    const sy = e.clientY;
    const l = el.scrollLeft;
    const t = el.scrollTop;
    drag(
      (ev) => {
        el.scrollLeft = l - (ev.clientX - sx);
        el.scrollTop = t - (ev.clientY - sy);
      },
      () => {},
    );
  };

  const startMove = (e: React.PointerEvent, ids: string[]) => {
    const start = layoutRef.current;
    const list = start[side];
    const items = ids.map((x) => findEl(list, x)?.el).filter((x): x is El => !!x && !x.locked);
    if (!items.length) return;
    const off = offsetOf(items[0].id);
    const u0 = union(items);
    const p0 = toMM(e);
    const thr = 6 * k;
    const others = flatten(list).filter((o) => !ids.includes(o.id) && boxes[o.id]).map((o) => boxes[o.id]);
    const xs = [0, SHEET_W / 2, SHEET_W, ...folds, ...others.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w])];
    const ys = [0, SHEET_H / 2, SHEET_H, ...others.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])];
    const snap = (v: number[], cands: number[]) => {
      let best: { d: number; line: number } | null = null;
      for (const p of v)
        for (const c of cands) {
          const d = c - p;
          if (Math.abs(d) <= thr && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, line: c };
        }
      return best;
    };
    let last = start;
    drag(
      (ev) => {
        const p = toMM(ev);
        let dx = p.x - p0.x;
        let dy = p.y - p0.y;
        const g: { x?: number; y?: number } = {};
        if (!ev.altKey) {
          const ux = u0.x + off.x + dx;
          const uy = u0.y + off.y + dy;
          const bx = snap([ux, ux + u0.w / 2, ux + u0.w], xs);
          const by = snap([uy, uy + u0.h / 2, uy + u0.h], ys);
          if (bx) (dx += bx.d), (g.x = bx.line);
          if (by) (dy += by.d), (g.y = by.line);
        }
        setGuides(g);
        let n = list;
        for (const it of items) n = updateIn(n, it.id, (v) => ({ ...v, x: r1(it.x + dx), y: r1(it.y + dy) }));
        last = { ...start, [side]: n };
        setLayout(last);
      },
      () => {
        setGuides({});
        if (last !== start) commit({ ...last, [side]: normGroups(last[side]) }, start);
      },
    );
  };

  const startTransform = (e: React.PointerEvent, mode: 'rotate' | Handle, el: El) => {
    e.stopPropagation();
    e.preventDefault();
    if (el.locked) return;
    const start = layoutRef.current;
    const off = offsetOf(el.id);
    const cx = el.x + el.w / 2;
    const cy = el.y + el.h / 2;
    const p0 = toMM(e);
    let last = start;
    drag(
      (ev) => {
        const p = toMM(ev);
        const dx = p.x - p0.x;
        const dy = p.y - p0.y;
        let n: El;
        if (mode === 'rotate') {
          let a = (Math.atan2(p.y - (cy + off.y), p.x - (cx + off.x)) * 180) / Math.PI + 90;
          a = ((a % 360) + 360) % 360;
          if (ev.shiftKey) a = Math.round(a / 15) * 15;
          else for (const t of [0, 90, 180, 270, 360]) if (Math.abs(a - t) < 3) a = t % 360;
          n = { ...el, rot: Math.round(a) % 360 };
        } else {
          const [lx, ly] = rot(dx, dy, -el.rot);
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
          if ((ev.shiftKey || el.type === 'image') && mode.length === 2 && !(el.type === 'image' && ev.shiftKey)) {
            const ratio = el.w / el.h;
            if (w / h > ratio) h = w / ratio;
            else w = h * ratio;
            if (mode.includes('w')) l = r - w;
            else r = l + w;
            if (mode.includes('n')) t = bt - h;
            else bt = t + h;
          }
          const [ox, oy] = rot((l + r) / 2, (t + bt) / 2, el.rot);
          n = { ...el, w: r1(w), h: r1(h), x: r1(cx + ox - w / 2), y: r1(cy + oy - h / 2) };
        }
        last = { ...start, [side]: updateIn(start[side], el.id, () => n) };
        setLayout(last);
      },
      () => {
        if (last !== start) commit({ ...last, [side]: normGroups(last[side]) }, start);
      },
    );
  };

  /** 클릭한 곳에서 실제로 고를 요소: 들어가지 않은 그룹은 그룹째로 */
  const pickTarget = (innerId: string) => {
    const path = pathTo(els, innerId);
    for (const node of path) if (node.type === 'group' && node.id !== entered) return node;
    return path[path.length - 1];
  };

  const onSheetDown = (e: React.PointerEvent) => {
    if (space.current || e.button === 1) return e.preventDefault(), startPan(e);
    if (e.button !== 0) return;
    const t = (e.target as HTMLElement).closest('[data-id]') as HTMLElement | null;
    const target = t ? pickTarget(t.dataset.id!) : null;
    // 최상위 프레임(대지)의 빈 곳을 누르면 Figma처럼 영역 선택. 끌지 않고 떼면 프레임 선택
    const board =
      target && !target.locked && target.type === 'frame' && !entered && t!.dataset.id === target.id && els.some((x) => x.id === target.id) && !sel.includes(target.id)
        ? target
        : null;
    if (!target || target.locked || board) {
      // 빈 곳: 영역 선택
      if (!e.shiftKey) setSel([]);
      if (!target) setEntered(null);
      const p0 = toMM(e);
      const base = e.shiftKey ? sel : [];
      let mq: Box | null = null;
      drag(
        (ev) => {
          const p = toMM(ev);
          mq = { x: Math.min(p0.x, p.x), y: Math.min(p0.y, p.y), w: Math.abs(p.x - p0.x), h: Math.abs(p.y - p0.y) };
          setMarquee(mq);
        },
        () => {
          setMarquee(null);
          if (!mq || mq.w < 1 || mq.h < 1) {
            if (board) setSel(e.shiftKey ? [...new Set([...base, board.id])] : [board.id]);
            return;
          }
          const ids = (board ? [...(board.children ?? []), ...els.filter((x) => x.type !== 'frame')] : contextList())
            .filter((x) => !x.locked)
            .filter((x) => {
              const bx = sheetBox(x.id);
              return bx && hit(bx, mq!);
            })
            .map((x) => x.id);
          setSel([...new Set([...base, ...ids])]);
        },
      );
      return;
    }
    if (e.shiftKey) return setSel((c) => (c.includes(target.id) ? c.filter((x) => x !== target.id) : [...c, target.id]));
    const ids = sel.includes(target.id) ? sel : [target.id];
    if (!sel.includes(target.id)) setSel([target.id]);
    const movable = ids.filter(isAbs);
    if (movable.includes(target.id)) startMove(e, movable);
  };

  const onSheetDbl = (e: React.MouseEvent) => {
    const t = (e.target as HTMLElement).closest('[data-id]') as HTMLElement | null;
    if (!t) return;
    const path = pathTo(els, t.dataset.id!);
    const g = path.find((n) => n.type === 'group' && n.id !== entered);
    if (g) {
      setEntered(g.id);
      const inner = path[path.indexOf(g) + 1];
      if (inner) setSel([inner.id]);
      return;
    }
    const target = path[path.length - 1];
    if (target?.type === 'text') setTimeout(() => document.querySelector<HTMLTextAreaElement>('.props textarea')?.focus(), 0);
  };

  const onOverflow = useCallback((eid: string, o: boolean) => setOver((m) => (m[eid] === o ? m : { ...m, [eid]: o })), []);

  /* ---------- 이미지 ---------- */
  const addImage = async (f: File, bg: boolean) => {
    const src = await readImage(f, 2400, f.type === 'image/png' ? 'image/png' : 'image/jpeg');
    const [iw, ih] = await imgSize(src);
    if (bg) {
      const el = newEl('image', { src, x: 0, y: 0, w: SHEET_W, h: SHEET_H, locked: true });
      setList((l) => [el, ...l]);
      setSel([el.id]);
    } else {
      const w = 60;
      add(newEl('image', { src, w, h: r1((w * ih) / iw) }));
    }
  };

  if (!theme) return <p className="pad">테마를 찾을 수 없습니다. <a href="#design">목록으로</a></p>;
  if (!b) return <p className="pad">미리볼 주보가 없습니다. 먼저 주보를 하나 만드세요.</p>;
  const ctx = { b, s, theme, qrBase: viewerBaseUrl(db) };
  const isFree = theme.layout === 'free';
  const overIds = Object.keys(over).filter((x) => over[x] && info(x));
  const frames = flatten(els).filter((x) => x.type === 'frame' && x.id !== single?.id && !(single && pathTo(single.children ?? [], x.id).length));
  const enteredBox = entered ? sheetBox(entered) : null;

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
            인쇄에 이 디자인 사용 {isFree ? '(사용 중)' : '(지금은 고정 6칸으로 인쇄됨)'}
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
          <div className="zoom">
            <button onClick={() => setZoom(Math.max(0.2, scale / 1.25))} aria-label="축소">−</button>
            <button onClick={() => setZoom(null)} title="화면에 맞춤 (Ctrl+0)">{Math.round(scale * 100)}%</button>
            <button onClick={() => setZoom(Math.min(4, scale * 1.25))} aria-label="확대">+</button>
          </div>
          <button onClick={undo} disabled={!past.current.length} title="Ctrl+Z">되돌리기</button>
          <button onClick={redo} disabled={!future.current.length} title="Ctrl+Shift+Z">다시</button>
          <button
            className={armed === 'reset' ? 'danger' : ''}
            onBlur={() => setArmed('')}
            onClick={() => (armed === 'reset' ? (commit(fixLayout(panelsToFrames(s, theme))), setSel([]), setArmed('')) : setArmed('reset'))}
          >
            {armed === 'reset' ? '한 번 더: 기본 디자인으로 덮어쓰기' : '기본 디자인으로 다시 채우기'}
          </button>
        </div>
      </div>

      <div className="dz-grid">
        <aside className="dz-tools">
          <div className="seg">
            {(['front', 'back'] as Side[]).map((x) => (
              <button key={x} className={side === x ? 'on' : ''} onClick={() => (setSide(x), setSel([]), setEntered(null))}>
                {x === 'front' ? '바깥면' : '안쪽면'}
              </button>
            ))}
          </div>
          <h3 className="sub-h">넣기</h3>
          <p className="hint tight">프레임을 선택하고 넣으면 프레임 안에 쌓입니다.</p>
          <div className="toolgrid">
            <button onClick={() => add(newEl('frame'))}>프레임</button>
            <button onClick={() => add(newEl('text'))}>글상자</button>
            <button onClick={() => add(newEl('field'))}>데이터 칸</button>
            <button onClick={() => add(newEl('block'))}>데이터 목록</button>
            <button onClick={() => add(newEl('rect'))}>사각형</button>
            <button onClick={() => add(newEl('rect', { radius: 6 }))}>둥근 사각형</button>
            <button onClick={() => add(newEl('ellipse'))}>원</button>
            <button onClick={() => add(newEl('line'))}>선</button>
            <button onClick={() => add(newEl('qr'))}>QR</button>
            <label className="btn filebtn">
              이미지
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => (e.target.files?.[0] && addImage(e.target.files[0], false), (e.target.value = ''))} />
            </label>
            <label className="btn filebtn wide2">
              배경 그림 (종이 전체)
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => (e.target.files?.[0] && addImage(e.target.files[0], true), (e.target.value = ''))} />
            </label>
          </div>

          <h3 className="sub-h">레이어</h3>
          <Layers els={els} sel={sel} over={over} onPick={(x, add2) => setSel((c) => (add2 ? (c.includes(x) ? c.filter((y) => y !== x) : [...c, x]) : [x]))} onLock={(x) => setList((l) => updateIn(l, x, (v) => ({ ...v, locked: !v.locked })))} />

          <details className="keys">
            <summary>단축키</summary>
            <p>Shift+클릭: 여러 개 선택 · 빈 곳 끌기: 영역 선택 · Ctrl+A 전체</p>
            <p>Ctrl+G 그룹 · Ctrl+Shift+G 그룹 풀기 · 그룹 더블클릭: 안으로</p>
            <p>모서리 끌기: 크기(Shift 비율) · 위 동그라미: 회전(Shift 15°)</p>
            <p>방향키 0.5mm(Shift 5mm) · Alt 끌기: 자석 끔</p>
            <p>Ctrl+C/V/D · Delete · Ctrl+Z / Ctrl+Shift+Z</p>
            <p>Ctrl+휠 · Ctrl +/−/0: 확대·축소·맞춤 · Space+끌기: 화면 이동</p>
          </details>
        </aside>

        <div className="dz-canvas">
          {overIds.length > 0 && (
            <p className="warn">
              글이 넘치는 칸 {overIds.length}개 ·{' '}
              <button className="linkbtn" onClick={() => setSel(overIds)}>
                선택하기
              </button>{' '}
              · 칸을 키우거나 "넘치면 자동 축소"를 켜세요
            </p>
          )}
          <div className="dz-scroll" ref={scrollRef}>
            <div className="dz-stage" style={{ width: SHEET_W * PX_MM * scale + 48, height: SHEET_H * PX_MM * scale + 48 }}>
              <div style={{ width: SHEET_W * PX_MM * scale, height: SHEET_H * PX_MM * scale }}>
                <div
                  ref={sheetRef}
                  className={`sheet ed-sheet${space.current ? ' panning' : ''}`}
                  style={{ ...themeVars(theme), transform: `scale(${scale})`, transformOrigin: '0 0' }}
                  onPointerDown={onSheetDown}
                  onDoubleClick={onSheetDbl}
                >
                  <div className="free-root">
                    <FreeSheet els={els} ctx={ctx} onOverflow={onOverflow} />
                  </div>
                  {folds.map((f) => (
                    <div key={f} className="g-fold" style={{ left: `${f}mm` }} />
                  ))}
                  {s.print.safe ? <div className="safe" style={{ inset: `${s.print.safe}mm` }} /> : null}
                  {overIds.map((x) => {
                    const bx = sheetBox(x);
                    return bx && <div key={'o' + x} className="g-over" style={{ left: `${bx.x}mm`, top: `${bx.y}mm`, width: `${bx.w}mm`, height: `${bx.h}mm` }} />;
                  })}
                  {enteredBox && <div className="g-entered" style={{ left: `${enteredBox.x}mm`, top: `${enteredBox.y}mm`, width: `${enteredBox.w}mm`, height: `${enteredBox.h}mm` }} />}
                  {guides.x !== undefined && <div className="g-snap gx" style={{ left: `${guides.x}mm` }} />}
                  {guides.y !== undefined && <div className="g-snap gy" style={{ top: `${guides.y}mm` }} />}
                  {marquee && <div className="g-marquee" style={{ left: `${marquee.x}mm`, top: `${marquee.y}mm`, width: `${marquee.w}mm`, height: `${marquee.h}mm` }} />}
                  {selEls.map((el) => {
                    const abs = isAbs(el.id);
                    const bx = sheetBox(el.id);
                    if (!bx) return null;
                    const handles = selEls.length === 1 && abs && !el.locked && el.type !== 'group';
                    return (
                      <div
                        key={'s' + el.id}
                        className={`selbox${el.locked ? ' locked' : ''}${abs ? '' : ' inflow'}`}
                        style={{
                          left: `${bx.x}mm`, top: `${bx.y}mm`, width: `${bx.w}mm`, height: `${bx.h}mm`,
                          transform: abs && el.rot ? `rotate(${el.rot}deg)` : undefined, '--hs': `${10 / scale}px`, '--bw': `${1.5 / scale}px`,
                        } as React.CSSProperties}
                      >
                        {handles && HANDLES.map((h) => <div key={h} className={`hd hd-${h}`} onPointerDown={(e) => startTransform(e, h, el)} />)}
                        {handles && <div className="hd-rot" onPointerDown={(e) => startTransform(e, 'rotate', el)} />}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
          <p className="hint">
            파란 점선 = 접는 선 · 빨간 점선 = 프린터 여백 · 옅은 점선 = 프레임 · 안내선은 인쇄되지 않습니다
            {entered && (
              <>
                {' '}
                · 그룹 안 편집 중{' '}
                <button className="linkbtn" onClick={() => (setEntered(null), setSel([]))}>
                  나가기 (Esc)
                </button>
              </>
            )}
          </p>
        </div>

        <aside className="dz-props">
          {selEls.length === 0 && <p className="hint">요소를 선택하면 여기서 속성을 바꿉니다. 빈 곳을 끌면 여러 개를 고를 수 있습니다.</p>}
          {selEls.length > 1 && (
            <div className="props">
              <h3>{selEls.length}개 선택</h3>
              <AlignBar onAlign={align} onDist={distribute} n={absSiblings().list.length} />
              <div className="pactions">
                <button onClick={group}>그룹으로 묶기</button>
                <button onClick={wrapFrame}>프레임으로 묶기</button>
                <button onClick={() => duplicate()}>복제</button>
                <button className="ghost" onClick={remove}>삭제</button>
              </div>
            </div>
          )}
          {single && singleInfo && (
            <Props
              el={single}
              parent={singleInfo.parent}
              patch={patch}
              onDup={() => duplicate()}
              onDel={remove}
              onOrder={reorder}
              onAlign={align}
              onUngroup={ungroup}
              onEnter={() => (setEntered(single.id), setSel(single.children?.[0] ? [single.children[0].id] : []))}
              onWrap={wrapFrame}
              onOut={outOfFrame}
              onInto={intoFrame}
              onPick={(x) => setSel([x])}
              frames={frames}
              linkOpts={s.links.map((l) => [l.id, l.label] as [string, string])}
              resolve={(c) => col(c, theme, single.sec)}
            />
          )}
        </aside>
      </div>
    </div>
  );
}

/* ---------- 레이어 트리 ---------- */
function Layers({ els, sel, over, onPick, onLock, depth = 0 }: { els: El[]; sel: string[]; over: Record<string, boolean>; onPick: (id: string, add: boolean) => void; onLock: (id: string) => void; depth?: number }) {
  return (
    <ul className="layers">
      {[...els].reverse().map((e) => (
        <li key={e.id}>
          <div className={`lrow${sel.includes(e.id) ? ' on' : ''}`} style={{ paddingLeft: depth * 12 }}>
            <button className="lname" onClick={(ev) => onPick(e.id, ev.shiftKey)}>
              {over[e.id] && <span className="dot" title="글이 넘칩니다" />}
              {TYPE_LABEL[e.type]}
              <small>
                {e.type === 'text'
                  ? e.text.slice(0, 12)
                  : e.type === 'field'
                    ? FIELDS.find((f) => f[0] === e.key)?.[1]
                    : e.type === 'block'
                      ? BLOCKS.find((f) => f[0] === e.key)?.[1]
                      : e.type === 'frame'
                        ? e.dir === 'v' ? '세로 쌓기' : '가로 쌓기'
                        : ''}
              </small>
            </button>
            <button className="icon" title={e.locked ? '잠금 풀기' : '잠그기'} aria-label={e.locked ? '잠금 풀기' : '잠그기'} onClick={() => onLock(e.id)}>
              {e.locked ? '🔒' : '·'}
            </button>
          </div>
          {e.children && e.children.length > 0 && (
            <Layers els={e.type === 'frame' ? [...e.children].reverse() : e.children} sel={sel} over={over} onPick={onPick} onLock={onLock} depth={depth + 1} />
          )}
        </li>
      ))}
    </ul>
  );
}

function AlignBar({ onAlign, onDist, n }: { onAlign: (h: 'l' | 'c' | 'r' | 't' | 'm' | 'b') => void; onDist: (a: 'x' | 'y') => void; n: number }) {
  return (
    <div className="alignbar">
      <span className="pl">{n > 1 ? '정렬' : '종이에 맞춰 정렬'}</span>
      <div className="pactions">
        <button onClick={() => onAlign('l')} title="왼쪽">⇤</button>
        <button onClick={() => onAlign('c')} title="가로 가운데">↔</button>
        <button onClick={() => onAlign('r')} title="오른쪽">⇥</button>
        <button onClick={() => onAlign('t')} title="위">⤒</button>
        <button onClick={() => onAlign('m')} title="세로 가운데">↕</button>
        <button onClick={() => onAlign('b')} title="아래">⤓</button>
      </div>
      {n >= 3 && (
        <div className="pactions">
          <button onClick={() => onDist('x')}>가로 간격 같게</button>
          <button onClick={() => onDist('y')}>세로 간격 같게</button>
        </div>
      )}
    </div>
  );
}

/* ---------- 속성 ---------- */
function Num({ label, value, on, step = 0.5 }: { label: string; value: number; on: (v: number) => void; step?: number }) {
  return (
    <label className="pfield">
      <span>{label}</span>
      <input type="number" step={step} value={value} onChange={(e) => on(+e.target.value || 0)} />
    </label>
  );
}

function Color({ label, value, on, resolve, allowNone }: { label: string; value: string; on: (v: string) => void; resolve: (c: string) => string; allowNone?: boolean }) {
  const mode = value === 'transparent' ? 'none' : value.startsWith('@') ? value : 'custom';
  return (
    <label className="pfield">
      <span>{label}</span>
      <div className="crow">
        <select
          value={mode}
          onChange={(e) => {
            const v = e.target.value;
            on(v === 'none' ? 'transparent' : v === 'custom' ? (value.startsWith('@') ? resolve(value) : '#ffffff') : v);
          }}
        >
          <option value="custom">직접</option>
          {TOKENS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
          {allowNone && <option value="none">없음</option>}
        </select>
        {mode === 'custom' ? (
          <input type="color" value={value} onChange={(e) => on(e.target.value)} />
        ) : (
          <span className="swatch" style={{ background: mode === 'none' ? 'repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 0 0/8px 8px' : resolve(value) }} />
        )}
      </div>
    </label>
  );
}

function Seg<T extends string>({ label, value, opts, on }: { label: string; value: T; opts: [T, string][]; on: (v: T) => void }) {
  return (
    <div className="pfield">
      <span>{label}</span>
      <div className="mseg">
        {opts.map(([v, l]) => (
          <button key={v} className={value === v ? 'on' : ''} onClick={() => on(v)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

function Props(p: {
  el: El;
  parent: El | null;
  patch: (x: Partial<El>, key?: string) => void;
  onDup: () => void;
  onDel: () => void;
  onOrder: (d: 'up' | 'down' | 'top' | 'bottom') => void;
  onAlign: (h: 'l' | 'c' | 'r' | 't' | 'm' | 'b') => void;
  onUngroup: () => void;
  onEnter: () => void;
  onWrap: () => void;
  onOut: () => void;
  onInto: (frameId: string) => void;
  onPick: (id: string) => void;
  frames: El[];
  linkOpts: [string, string][];
  resolve: (c: string) => string;
}) {
  const { el, parent, patch, resolve } = p;
  const inFlow = parent?.type === 'frame';
  const texty = el.type === 'text' || el.type === 'field';
  const boxy = ['rect', 'text', 'field', 'block', 'frame'].includes(el.type);
  const modes: [SizeMode, string][] = [
    ['fixed', '고정'],
    ['hug', '내용 맞춤'],
    ['fill', '채우기'],
  ];
  const usesToken = [el.fill, el.stroke, el.color].some((c) => c.startsWith('@'));

  return (
    <div className="props">
      <h3>
        {TYPE_LABEL[el.type]}
        {inFlow && <small> · 프레임 안</small>}
      </h3>
      <div className="pactions">
        <button onClick={p.onDup}>복제</button>
        <button onClick={() => patch({ locked: !el.locked })}>{el.locked ? '잠금 풀기' : '잠그기'}</button>
        <button className="ghost" onClick={p.onDel}>삭제</button>
      </div>
      <div className="pactions">
        {inFlow ? (
          <>
            <button onClick={() => p.onOrder('down')}>순서 위로</button>
            <button onClick={() => p.onOrder('up')}>순서 아래로</button>
            <button onClick={p.onOut}>프레임에서 빼기</button>
          </>
        ) : (
          <>
            <button onClick={() => p.onOrder('top')}>맨 앞</button>
            <button onClick={() => p.onOrder('up')}>앞으로</button>
            <button onClick={() => p.onOrder('down')}>뒤로</button>
            <button onClick={() => p.onOrder('bottom')}>맨 뒤</button>
          </>
        )}
      </div>
      {!inFlow && <AlignBar onAlign={p.onAlign} onDist={() => {}} n={1} />}
      {el.type === 'group' && (
        <div className="pactions">
          <button onClick={p.onEnter}>안의 요소 편집</button>
          <button onClick={p.onUngroup}>그룹 풀기</button>
        </div>
      )}
      {!inFlow && el.type !== 'frame' && (
        <div className="pactions">
          <button onClick={p.onWrap}>프레임으로 감싸기</button>
          {p.frames.length > 0 && (
            <select className="mini-sel" value="" onChange={(e) => e.target.value && p.onInto(e.target.value)}>
              <option value="">프레임에 넣기…</option>
              {p.frames.map((f, i) => (
                <option key={f.id} value={f.id}>
                  프레임 {i + 1} ({f.dir === 'v' ? '세로' : '가로'}, {f.children?.length ?? 0}개)
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* 내용 */}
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
            {FIELDS.map(([k2, l]) => (
              <option key={k2} value={k2}>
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
            {BLOCKS.map(([k2, l]) => (
              <option key={k2} value={k2}>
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
            {p.linkOpts.map(([k2, l]) => (
              <option key={k2} value={k2}>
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

      {/* 오토 레이아웃 */}
      {el.type === 'frame' && (
        <div className="pgrid">
          <h4 className="wide">오토 레이아웃</h4>
          <Seg label="방향" value={el.dir} opts={[['v', '세로 ↓'], ['h', '가로 →']]} on={(v) => patch({ dir: v })} />
          <Num label="간격 (mm)" value={el.gap} on={(v) => patch({ gap: Math.max(0, v) }, 'gap')} />
          <Num label="안쪽 여백 좌우" value={el.padX} on={(v) => patch({ padX: Math.max(0, v) }, 'px')} />
          <Num label="안쪽 여백 위아래" value={el.padY} on={(v) => patch({ padY: Math.max(0, v) }, 'py')} />
          <Seg label="정렬 (가로지르는 방향)" value={el.alignItems} opts={[['start', '앞'], ['center', '가운데'], ['end', '끝'], ['stretch', '늘이기']]} on={(v) => patch({ alignItems: v })} />
          <Seg label="배치 (쌓는 방향)" value={el.justify} opts={[['start', '앞'], ['center', '가운데'], ['end', '끝'], ['between', '양끝']]} on={(v) => patch({ justify: v })} />
          <label className="check wide">
            <input type="checkbox" checked={el.fit} onChange={(e) => patch({ fit: e.target.checked })} />
            넘치면 안의 내용 전체를 자동 축소
          </label>
          <div className="wide">
            <span className="pl">안의 요소 ({el.children?.length ?? 0})</span>
            <ul className="kids">
              {(el.children ?? []).map((c2, i) => (
                <li key={c2.id}>
                  <button className="lname" onClick={() => p.onPick(c2.id)}>
                    {i + 1}. {TYPE_LABEL[c2.type]}{' '}
                    <small>{c2.type === 'field' ? FIELDS.find((f) => f[0] === c2.key)?.[1] : c2.type === 'block' ? BLOCKS.find((f) => f[0] === c2.key)?.[1] : c2.type === 'text' ? c2.text.slice(0, 10) : ''}</small>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* 크기·위치 */}
      <div className="pgrid">
        {inFlow ? (
          <>
            <Seg label="너비" value={el.wMode} opts={modes} on={(v) => patch({ wMode: v })} />
            <Seg label="높이" value={el.hMode} opts={modes} on={(v) => patch({ hMode: v })} />
            {el.wMode === 'fixed' && <Num label="너비 (mm)" value={el.w} on={(v) => patch({ w: Math.max(1, v) }, 'w')} />}
            {el.hMode === 'fixed' && <Num label="높이 (mm)" value={el.h} on={(v) => patch({ h: Math.max(1, v) }, 'h')} />}
          </>
        ) : (
          <>
            <Num label="X (mm)" value={el.x} on={(v) => patch({ x: v }, 'x')} />
            <Num label="Y (mm)" value={el.y} on={(v) => patch({ y: v }, 'y')} />
            {el.type !== 'group' && (
              <>
                <Num label="너비" value={el.w} on={(v) => patch({ w: Math.max(1, v) }, 'w')} />
                <Num label="높이" value={el.h} on={(v) => patch({ h: Math.max(1, v) }, 'h')} />
                <Num label="회전 (°)" value={el.rot} step={1} on={(v) => patch({ rot: v }, 'rot')} />
              </>
            )}
          </>
        )}
        <label className="pfield">
          <span>투명도 {Math.round(el.opacity * 100)}%</span>
          <input type="range" min={0} max={100} value={Math.round(el.opacity * 100)} onChange={(e) => patch({ opacity: +e.target.value / 100 }, 'op')} />
        </label>
      </div>

      {/* 모양 */}
      {(boxy || el.type === 'ellipse' || el.type === 'line') && (
        <div className="pgrid">
          {el.type !== 'line' && <Color label="채우기" value={el.fill} allowNone resolve={resolve} on={(v) => patch({ fill: v }, 'fill')} />}
          <Color label={el.type === 'line' ? '선 색' : '테두리 색'} value={el.stroke} resolve={resolve} on={(v) => patch({ stroke: v }, 'stroke')} />
          <Num label={el.type === 'line' ? '선 두께' : '테두리 두께'} value={el.strokeW} step={0.1} on={(v) => patch({ strokeW: Math.max(0, v) }, 'sw')} />
          {el.type !== 'ellipse' && el.type !== 'line' && <Num label="모서리 둥글기" value={el.radius} on={(v) => patch({ radius: Math.max(0, v) }, 'rad')} />}
          {(texty || el.type === 'block') && (
            <>
              <Num label="안쪽 여백 좌우" value={el.padX} on={(v) => patch({ padX: Math.max(0, v) }, 'px')} />
              <Num label="안쪽 여백 위아래" value={el.padY} on={(v) => patch({ padY: Math.max(0, v) }, 'py')} />
            </>
          )}
        </div>
      )}

      {/* 글자 */}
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
          <Color label="글자색" value={el.color} resolve={resolve} on={(v) => patch({ color: v }, 'color')} />
          {texty && (
            <>
              <Seg label="가로 정렬" value={el.align} opts={[['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽']]} on={(v) => patch({ align: v })} />
              <Seg label="세로 정렬" value={el.valign} opts={[['top', '위'], ['middle', '가운데'], ['bottom', '아래']]} on={(v) => patch({ valign: v })} />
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

      {(usesToken || el.type === 'block' || el.type === 'frame') && (
        <div className="pgrid">
          <label className="pfield wide">
            <span>테마 색을 가져올 영역</span>
            <select value={el.sec ?? ''} onChange={(e) => patch({ sec: (e.target.value || undefined) as SectionId | undefined })}>
              <option value="">기본</option>
              {SECTION_ORDER.map((x) => (
                <option key={x} value={x}>
                  {SECTION_LABELS[x]}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
    </div>
  );
}
