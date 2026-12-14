import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UiIcon } from '../icons';
import { isRenderableImage } from '../idb';
import { recordInteractionCost, subscribePerf, type PerfSnapshot } from '../perf';
import { PX_MM, r1, SHEET_H, SHEET_W } from '../store';
import type { FitStatus, StudioDoc, StudioEl, StudioPage } from '../types';
import { collectDocUnresolvedVars } from '../vars';
import { ElementNode } from './ElementNode';

type Box = { x: number; y: number; w: number; h: number };
const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
type Handle = (typeof HANDLES)[number];

interface CtxMenu {
  x: number;
  y: number;
  elId: string | null;
}

interface StudioCanvasProps {
  doc: StudioDoc;
  page: StudioPage;
  pageIdx: number;
  selectedIds: string[];
  onSelect: (ids: string[]) => void;
  onChangeElements: (next: StudioEl[], commit: boolean, coalesceKey?: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onOrder: (dir: 'front' | 'forward' | 'backward' | 'back') => void;
  onGroup: () => void;
  onUngroup: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onToggleLock: () => void;
  onSwitchPage: (idx: number) => void;
  showFolds: boolean;
  showSafe: boolean;
  showGrid: boolean;
  snapEnabled?: boolean;
  zoom: number | null;
  onZoomChange: (z: number | null) => void;
  fitMap: Record<string, FitStatus>;
  onFitChange: (id: string, status: FitStatus) => void;
  weeklyMode?: boolean;
  onWeeklyPickElement?: (el: StudioEl) => void;
  onCommitTextElement?: (id: string, text: string) => void;
}

const X_TICKS = Array.from({ length: 30 }, (_, i) => i * 10);
const Y_TICKS = Array.from({ length: 22 }, (_, i) => i * 10);

function rotateVec(x: number, y: number, deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  return [x * Math.cos(rad) - y * Math.sin(rad), x * Math.sin(rad) + y * Math.cos(rad)];
}

function unionBox(els: StudioEl[]): Box {
  const x = Math.min(...els.map((e) => e.x));
  const y = Math.min(...els.map((e) => e.y));
  const maxX = Math.max(...els.map((e) => e.x + e.w));
  const maxY = Math.max(...els.map((e) => e.y + e.h));
  return { x, y, w: maxX - x, h: maxY - y };
}

function intersects(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function elTransformCss(x: number, y: number, rot: number): string {
  return rot ? `translate3d(${x}mm, ${y}mm, 0) rotate(${rot}deg)` : `translate3d(${x}mm, ${y}mm, 0)`;
}

/* ---------- Isolated Memoized Subcomponents (prevent needless reconciliation) ---------- */

const Rulers = memo(function Rulers({ scaledW, scaledH, scale }: { scaledW: number; scaledH: number; scale: number }) {
  return (
    <>
      <div className="ruler-h" style={{ width: scaledW, left: 24 }}>
        {X_TICKS.map((mm) => (
          <div key={mm} className="rtick-h" style={{ left: mm * PX_MM * scale }}>
            <span>{mm / 10}</span>
          </div>
        ))}
      </div>
      <div className="ruler-v" style={{ height: scaledH, top: 24 }}>
        {Y_TICKS.map((mm) => (
          <div key={mm} className="rtick-v" style={{ top: mm * PX_MM * scale }}>
            <span>{mm / 10}</span>
          </div>
        ))}
      </div>
      <div className="ruler-corner">cm</div>
    </>
  );
});

const SlideStrip = memo(function SlideStrip({
  pages,
  pageIdx,
  onSwitchPage,
}: {
  pages: StudioPage[];
  pageIdx: number;
  onSwitchPage: (idx: number) => void;
}) {
  return (
    <div className="slide-strip">
      {pages.map((p, idx) => (
        <button
          key={p.id}
          type="button"
          className={`slide-thumb${idx === pageIdx ? ' active' : ''}`}
          onClick={() => onSwitchPage(idx)}
        >
          <div className="slide-mini-canvas" style={{ background: p.bg }}>
            <div className="slide-mini-inner">
              {p.elements.slice(0, 24).map((el) =>
                el.hidden ? null : (
                  <div
                    key={el.id}
                    className="mini-el"
                    style={{
                      left: `${(el.x / SHEET_W) * 100}%`,
                      top: `${(el.y / SHEET_H) * 100}%`,
                      width: `${(el.w / SHEET_W) * 100}%`,
                      height: `${(el.h / SHEET_H) * 100}%`,
                      background:
                        el.fill !== 'transparent'
                          ? el.fill
                          : el.type === 'data'
                            ? el.softColor || '#e2e8f0'
                            : el.type === 'text'
                              ? 'rgba(31,35,41,0.18)'
                              : el.type === 'icon'
                                ? el.color
                                : 'rgba(100,116,139,0.2)',
                      borderRadius: el.type === 'ellipse' ? '50%' : el.radius > 10 ? 99 : 1,
                    }}
                  />
                ),
              )}
            </div>
          </div>
          <div className="slide-meta">
            <strong>
              {idx + 1}. {p.name}
            </strong>
            <span>{p.subtitle}</span>
          </div>
        </button>
      ))}
    </div>
  );
});

/** Isolated live frame-time / FPS telemetry pill — never triggers canvas re-renders */
const PerfBadge = memo(function PerfBadge() {
  const [snap, setSnap] = useState<PerfSnapshot>({ fps: 60, lastFrameMs: 0, interactionMs: 0 });
  useEffect(() => subscribePerf(setSnap), []);
  const fast = snap.interactionMs <= 2;
  return (
    <div
      className={`perf-pill${fast ? ' fast' : ''}`}
      title="GPU 직결 무렌더(0-render) 엔진 실시간 프레임 속도 및 마지막 인터랙션 연산 시간"
    >
      <span className="perf-dot" />
      <span>{snap.fps}fps</span>
      <span className="perf-sep">·</span>
      <span>{snap.interactionMs > 0 ? `${snap.interactionMs}ms` : 'GPU'}</span>
    </div>
  );
});

export const StudioCanvas = memo(function StudioCanvas({
  doc,
  page,
  pageIdx,
  selectedIds,
  onSelect,
  onChangeElements,
  onDuplicate,
  onDelete,
  onOrder,
  onGroup,
  onUngroup,
  onCopy,
  onPaste,
  onToggleLock,
  onSwitchPage,
  showFolds,
  showSafe,
  showGrid,
  snapEnabled = true,
  zoom,
  onZoomChange,
  fitMap,
  onFitChange,
  weeklyMode = false,
  onWeeklyPickElement,
  onCommitTextElement,
}: StudioCanvasProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  // Imperative GPU overlay refs (0 React renders during hover / drag / resize / rotate / marquee!)
  const hoverBoxRef = useRef<HTMLDivElement>(null);
  const snapXRef = useRef<HTMLDivElement>(null);
  const snapYRef = useRef<HTMLDivElement>(null);
  const snapXLabelRef = useRef<HTMLSpanElement>(null);
  const snapYLabelRef = useRef<HTMLSpanElement>(null);
  const marqueeRef = useRef<HTMLDivElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const multiSelRef = useRef<HTMLDivElement>(null);
  const floatingBarRef = useRef<HTMLDivElement>(null);
  const activeHoverIdRef = useRef<string | null>(null);
  const interactingRef = useRef(false);
  const snapEnabledRef = useRef(snapEnabled);
  snapEnabledRef.current = snapEnabled;

  const [fitScale, setFitScale] = useState(0.72);
  const [compactViewport, setCompactViewport] = useState(false);
  const scale = zoom ?? fitScale;
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const mmPerPx = 1 / (scale * PX_MM);

  const [spaceDown, setSpaceDown] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [ctxMenu, setCtxMenu] = useState<CtxMenu | null>(null);

  const elsRef = useRef(page.elements);
  elsRef.current = page.elements;
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;

  useEffect(() => {
    if (editingId && !selectedIds.includes(editingId)) setEditingId(null);
  }, [selectedIds, editingId]);

  useEffect(() => {
    setEditingId(null);
    setCtxMenu(null);
  }, [page.id]);

  // Fit-to-viewport auto scale (adapts cleanly for mobile & hidden tab transitions)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const calc = () => {
      if (el.clientWidth < 60 || el.clientHeight < 60) return;
      const compact = el.clientWidth < 680;
      setCompactViewport(compact);
      const padX = compact ? 20 : 112;
      const padY = compact ? 44 : 112;
      const s = Math.max(
        0.2,
        Math.min(1.35, (el.clientWidth - padX) / (SHEET_W * PX_MM), (el.clientHeight - padY) / (SHEET_H * PX_MM)),
      );
      setFitScale(s);
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Spacebar pan mode + blur cleanup
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select')) return;
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setSpaceDown(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    const onBlur = () => {
      setSpaceDown(false);
      setIsPanning(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // rAF-coalesced Ctrl + Wheel zoom anchored on cursor
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let wheelRaf = 0;
    let pendingDelta = 0;
    let clientX = 0;
    let clientY = 0;

    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      pendingDelta += e.deltaY;
      clientX = e.clientX;
      clientY = e.clientY;
      if (wheelRaf) return;
      wheelRaf = requestAnimationFrame(() => {
        wheelRaf = 0;
        const t0 = performance.now();
        const curScale = scaleRef.current;
        const rect = el.getBoundingClientRect();
        const mx = clientX - rect.left + el.scrollLeft;
        const my = clientY - rect.top + el.scrollTop;
        const factor = Math.pow(1.0018, -pendingDelta);
        pendingDelta = 0;
        const next = Math.max(0.25, Math.min(3.5, curScale * factor));
        const ratio = next / curScale;
        onZoomChange(next);
        requestAnimationFrame(() => {
          el.scrollLeft = mx * ratio - (clientX - rect.left);
          el.scrollTop = my * ratio - (clientY - rect.top);
          recordInteractionCost(performance.now() - t0);
        });
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      if (wheelRaf) cancelAnimationFrame(wheelRaf);
    };
  }, [onZoomChange]);

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [ctxMenu]);

  const panels = useMemo(() => {
    const [a, b, c] = doc.foldWidths;
    if (doc.format === 'bifold-a4') {
      const half = SHEET_W / 2;
      return {
        folds: [half],
        labels:
          pageIdx === 0
            ? [
                { x: 0, w: half, title: `뒷표지 (${half}mm)` },
                { x: half, w: half, title: `앞표지 (${half}mm)` },
              ]
            : [
                { x: 0, w: half, title: `안쪽 왼쪽 (${half}mm)` },
                { x: half, w: half, title: `안쪽 오른쪽 (${half}mm)` },
              ],
      };
    }
    if (pageIdx === 0) {
      return {
        folds: [a, a + b],
        labels: [
          { x: 0, w: a, title: `접는 면 · 예배안내 (${a}mm)` },
          { x: a, w: b, title: `뒷표지 · 교회소식 (${b}mm)` },
          { x: a + b, w: c, title: `앞표지 (${c}mm)` },
        ],
      };
    }
    return {
      folds: [c, c + b],
      labels: [
        { x: 0, w: c, title: `안쪽 왼쪽 · 교회비전 (${c}mm)` },
        { x: c, w: b, title: `안쪽 가운데 · 예배순서 (${b}mm)` },
        { x: c + b, w: a, title: `안쪽 오른쪽 · 말씀 (${a}mm)` },
      ],
    };
  }, [doc.foldWidths, doc.format, pageIdx]);

  const hideHover = () => {
    activeHoverIdRef.current = null;
    if (hoverBoxRef.current) hoverBoxRef.current.style.display = 'none';
  };

  const showHud = (xMm: number, yMm: number, text: string) => {
    const hud = hudRef.current;
    if (!hud) return;
    hud.textContent = text;
    hud.style.display = 'block';
    hud.style.transform = `translate3d(${xMm}mm, ${yMm}mm, 0) translate(-50%, -100%) scale(${1 / scaleRef.current})`;
  };

  const hideHud = () => {
    if (hudRef.current) hudRef.current.style.display = 'none';
  };

  const setSnapGuideDom = (
    xSnap: { line: number; label: string } | null,
    ySnap: { line: number; label: string } | null,
  ) => {
    const inv = 1 / scaleRef.current;
    if (snapXRef.current) {
      if (!xSnap) {
        snapXRef.current.style.display = 'none';
      } else {
        snapXRef.current.style.display = 'block';
        snapXRef.current.style.transform = `translate3d(${xSnap.line}mm, 0, 0)`;
        if (snapXLabelRef.current) {
          snapXLabelRef.current.textContent = xSnap.label;
          snapXLabelRef.current.style.display = xSnap.label ? 'block' : 'none';
          snapXLabelRef.current.style.transform = `translateX(-50%) scale(${inv})`;
        }
      }
    }
    if (snapYRef.current) {
      if (!ySnap) {
        snapYRef.current.style.display = 'none';
      } else {
        snapYRef.current.style.display = 'block';
        snapYRef.current.style.transform = `translate3d(0, ${ySnap.line}mm, 0)`;
        if (snapYLabelRef.current) {
          snapYLabelRef.current.textContent = ySnap.label;
          snapYLabelRef.current.style.display = ySnap.label ? 'block' : 'none';
          snapYLabelRef.current.style.transform = `translateY(-50%) scale(${inv})`;
        }
      }
    }
  };

  type SnapCand = { pos: number; label: string };
  const buildSnapCands = (excludeIds: string[], startList: StudioEl[]) => {
    const siblings = startList.filter((x) => !excludeIds.includes(x.id) && !x.hidden);
    const xCands: SnapCand[] = [
      { pos: 0, label: '종이 끝' },
      { pos: SHEET_W / 2, label: '종이 중앙' },
      { pos: SHEET_W, label: '종이 끝' },
      ...(doc.safeMargin > 0
        ? [
            { pos: doc.safeMargin, label: '안전선' },
            { pos: SHEET_W - doc.safeMargin, label: '안전선' },
          ]
        : []),
      ...panels.folds.map((f) => ({ pos: f, label: '접는 선' })),
      ...panels.labels.map((p) => ({ pos: r1(p.x + p.w / 2), label: '칸 중앙' })),
      ...siblings.flatMap((o) => [
        { pos: o.x, label: '' },
        { pos: r1(o.x + o.w / 2), label: '요소 중앙' },
        { pos: r1(o.x + o.w), label: '' },
      ]),
    ];
    const yCands: SnapCand[] = [
      { pos: 0, label: '종이 끝' },
      { pos: SHEET_H / 2, label: '세로 중앙' },
      { pos: SHEET_H, label: '종이 끝' },
      ...(doc.safeMargin > 0
        ? [
            { pos: doc.safeMargin, label: '안전선' },
            { pos: SHEET_H - doc.safeMargin, label: '안전선' },
          ]
        : []),
      ...siblings.flatMap((o) => [
        { pos: o.y, label: '' },
        { pos: r1(o.y + o.h / 2), label: '요소 중앙' },
        { pos: r1(o.y + o.h), label: '' },
      ]),
    ];
    return { xCands, yCands };
  };

  const findBestSnap = (vals: number[], cands: SnapCand[], threshold: number) => {
    let bestDelta = Infinity;
    let bestLine = 0;
    let bestLabel = '';
    let found = false;
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i];
      for (let j = 0; j < cands.length; j++) {
        const d = cands[j].pos - v;
        const ad = Math.abs(d);
        if (ad <= threshold && ad < Math.abs(bestDelta)) {
          bestDelta = d;
          bestLine = cands[j].pos;
          bestLabel = cands[j].label;
          found = true;
        }
      }
    }
    return found ? { delta: bestDelta, line: bestLine, label: bestLabel } : null;
  };

  const runRafDrag = (
    onFrame: (ev: PointerEvent) => void,
    onEnd: (lastEv: PointerEvent | null) => void,
  ) => {
    let rafId = 0;
    let latestEv: PointerEvent | null = null;
    interactingRef.current = true;
    document.body.dataset.interacting = '1';
    hideHover();

    const move = (ev: PointerEvent) => {
      latestEv = ev;
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (!latestEv) return;
        const t0 = performance.now();
        onFrame(latestEv);
        recordInteractionCost(performance.now() - t0);
      });
    };

    const up = (ev: PointerEvent) => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      interactingRef.current = false;
      delete document.body.dataset.interacting;
      onEnd(latestEv ?? ev);
    };

    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', up);
  };

  const startPan = (e: React.PointerEvent) => {
    const sc = scrollRef.current;
    if (!sc) return;
    setIsPanning(true);
    const sx = e.clientX;
    const sy = e.clientY;
    const sl = sc.scrollLeft;
    const st = sc.scrollTop;
    runRafDrag(
      (ev) => {
        sc.scrollLeft = sl - (ev.clientX - sx);
        sc.scrollTop = st - (ev.clientY - sy);
      },
      () => setIsPanning(false),
    );
  };

  /** ZERO-REACT-RENDER 120fps GPU Drag Pipeline with Magnetic Smart Guides */
  const startMove = (e: React.PointerEvent, ids: string[]) => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    const startList = elsRef.current;
    const moving = startList.filter((x) => ids.includes(x.id) && !x.locked && !x.hidden);
    if (!moving.length) return;

    const sheetRect = sheet.getBoundingClientRect();
    const k = mmPerPx;
    const p0x = (e.clientX - sheetRect.left) * k;
    const p0y = (e.clientY - sheetRect.top) * k;
    const u0 = unionBox(moving);
    const threshold = 6 * k;

    // Pre-cache DOM handles once on pointerdown (zero querySelector during drag!)
    const domEntries = moving.map((el) => {
      const elNode = sheet.querySelector<HTMLElement>(`[data-el-id="${el.id}"]`);
      const selNode = sheet.querySelector<HTMLElement>(`[data-sel-id="${el.id}"]`);
      if (elNode) elNode.style.willChange = 'transform';
      if (selNode) selNode.style.willChange = 'transform';
      return { el, elNode, selNode };
    });

    const { xCands, yCands } = buildSnapCands(ids, startList);

    let finalDx = 0;
    let finalDy = 0;
    let moved = false;

    runRafDrag(
      (ev) => {
        let dx = (ev.clientX - sheetRect.left) * k - p0x;
        let dy = (ev.clientY - sheetRect.top) * k - p0y;
        if (!moved && Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) return;
        if (!moved) {
          moved = true;
          if (floatingBarRef.current) floatingBarRef.current.style.visibility = 'hidden';
        }

        let snapX: { line: number; label: string } | null = null;
        let snapY: { line: number; label: string } | null = null;
        if (snapEnabledRef.current && !ev.altKey) {
          const ux = u0.x + dx;
          const uy = u0.y + dy;
          const sx = findBestSnap([ux, ux + u0.w / 2, ux + u0.w], xCands, threshold);
          const sy = findBestSnap([uy, uy + u0.h / 2, uy + u0.h], yCands, threshold);
          if (sx) {
            dx += sx.delta;
            snapX = { line: sx.line, label: sx.label };
          }
          if (sy) {
            dy += sy.delta;
            snapY = { line: sy.line, label: sy.label };
          }
        }

        finalDx = dx;
        finalDy = dy;

        for (let i = 0; i < domEntries.length; i++) {
          const { el, elNode, selNode } = domEntries[i];
          const nx = r1(el.x + dx);
          const ny = r1(el.y + dy);
          const tf = elTransformCss(nx, ny, el.rot);
          if (elNode) elNode.style.transform = tf;
          if (selNode) selNode.style.transform = tf;
        }

        if (multiSelRef.current && domEntries.length > 1) {
          multiSelRef.current.style.transform = `translate3d(${r1(u0.x + dx)}mm, ${r1(u0.y + dy)}mm, 0)`;
        }

        setSnapGuideDom(snapX, snapY);
        const nx = r1(u0.x + dx);
        const ny = r1(u0.y + dy);
        showHud(nx + u0.w / 2, ny - 4, `X ${nx} · Y ${ny} mm`);
      },
      () => {
        for (const { elNode, selNode } of domEntries) {
          if (elNode) elNode.style.willChange = '';
          if (selNode) selNode.style.willChange = '';
        }
        if (floatingBarRef.current) floatingBarRef.current.style.visibility = '';
        setSnapGuideDom(null, null);
        hideHud();

        if (moved) {
          const idMap = new Map(moving.map((m) => [m.id, m]));
          const next = startList.map((el) => {
            const orig = idMap.get(el.id);
            if (!orig) return el;
            return { ...el, x: r1(orig.x + finalDx), y: r1(orig.y + finalDy) };
          });
          onChangeElements(next, true);
        }
      },
    );
  };

  /** ZERO-REACT-RENDER 120fps GPU Resize / Rotate Pipeline with Magnetic Edge Snap */
  const startTransform = (e: React.PointerEvent, mode: 'rotate' | Handle, el: StudioEl) => {
    e.stopPropagation();
    e.preventDefault();
    if (el.locked) return;
    const sheet = sheetRef.current;
    if (!sheet) return;

    const startList = elsRef.current;
    const sheetRect = sheet.getBoundingClientRect();
    const k = mmPerPx;
    const p0x = (e.clientX - sheetRect.left) * k;
    const p0y = (e.clientY - sheetRect.top) * k;
    const cx = el.x + el.w / 2;
    const cy = el.y + el.h / 2;
    const threshold = 5.5 * k;
    const { xCands, yCands } = buildSnapCands([el.id], startList);

    const elNode = sheet.querySelector<HTMLElement>(`[data-el-id="${el.id}"]`);
    const selNode = sheet.querySelector<HTMLElement>(`[data-sel-id="${el.id}"]`);
    if (elNode) elNode.style.willChange = 'transform, width, height';
    if (selNode) selNode.style.willChange = 'transform, width, height';
    if (floatingBarRef.current) floatingBarRef.current.style.visibility = 'hidden';

    let finalEl: StudioEl = el;
    let changed = false;

    runRafDrag(
      (ev) => {
        const px = (ev.clientX - sheetRect.left) * k;
        const py = (ev.clientY - sheetRect.top) * k;
        changed = true;

        if (mode === 'rotate') {
          let angle = (Math.atan2(py - cy, px - cx) * 180) / Math.PI - 90;
          angle = ((angle % 360) + 360) % 360;
          if (ev.shiftKey) {
            angle = Math.round(angle / 15) * 15;
          } else {
            for (const snap of [0, 90, 180, 270, 360]) {
              if (Math.abs(angle - snap) < 3.5) angle = snap % 360;
            }
          }
          const finalDeg = Math.round(angle) % 360;
          finalEl = { ...el, rot: finalDeg };
          const tf = elTransformCss(el.x, el.y, finalDeg);
          if (elNode) elNode.style.transform = tf;
          if (selNode) selNode.style.transform = tf;
          showHud(cx, el.y + el.h + 12, `${finalDeg}°`);
        } else {
          const [lx, ly] = rotateVec(px - p0x, py - p0y, -el.rot);
          const fromCenter = ev.altKey;
          let left = -el.w / 2;
          let right = el.w / 2;
          let top = -el.h / 2;
          let bottom = el.h / 2;

          if (fromCenter) {
            if (mode.includes('w')) {
              left += lx;
              right -= lx;
            } else if (mode.includes('e')) {
              right += lx;
              left -= lx;
            }
            if (mode.includes('n')) {
              top += ly;
              bottom -= ly;
            } else if (mode.includes('s')) {
              bottom += ly;
              top -= ly;
            }
          } else {
            if (mode.includes('w')) left += lx;
            if (mode.includes('e')) right += lx;
            if (mode.includes('n')) top += ly;
            if (mode.includes('s')) bottom += ly;
          }

          // Magnetic edge snap for unrotated elements while resizing (not in center/aspect mode)
          let snapX: { line: number; label: string } | null = null;
          let snapY: { line: number; label: string } | null = null;
          const isCorner = mode.length === 2;
          const autoRatio = el.type === 'image' || el.type === 'icon' || el.type === 'qr';
          const keepAspect = isCorner ? (autoRatio ? !ev.shiftKey : ev.shiftKey) : ev.shiftKey;

          if (el.rot === 0 && !keepAspect && !fromCenter && snapEnabledRef.current) {
            if (mode.includes('w')) {
              const s = findBestSnap([cx + left], xCands, threshold);
              if (s) {
                left += s.delta;
                snapX = { line: s.line, label: s.label };
              }
            } else if (mode.includes('e')) {
              const s = findBestSnap([cx + right], xCands, threshold);
              if (s) {
                right += s.delta;
                snapX = { line: s.line, label: s.label };
              }
            }
            if (mode.includes('n')) {
              const s = findBestSnap([cy + top], yCands, threshold);
              if (s) {
                top += s.delta;
                snapY = { line: s.line, label: s.label };
              }
            } else if (mode.includes('s')) {
              const s = findBestSnap([cy + bottom], yCands, threshold);
              if (s) {
                bottom += s.delta;
                snapY = { line: s.line, label: s.label };
              }
            }
          }
          setSnapGuideDom(snapX, snapY);

          let w = Math.max(2, right - left);
          let h = Math.max(2, bottom - top);

          if (keepAspect && el.h > 0) {
            const ratio = el.w / el.h;
            if (mode === 'n' || mode === 's') {
              w = h * ratio;
            } else if (mode === 'e' || mode === 'w') {
              h = w / ratio;
            } else if (w / h > ratio) {
              h = w / ratio;
            } else {
              w = h * ratio;
            }

            if (fromCenter) {
              left = -w / 2;
              right = w / 2;
              top = -h / 2;
              bottom = h / 2;
            } else {
              if (mode.includes('w')) left = right - w;
              else if (mode.includes('e')) right = left + w;
              else {
                left = -w / 2;
                right = w / 2;
              }
              if (mode.includes('n')) top = bottom - h;
              else if (mode.includes('s')) bottom = top + h;
              else {
                top = -h / 2;
                bottom = h / 2;
              }
            }
          }

          const [ox, oy] = rotateVec((left + right) / 2, (top + bottom) / 2, el.rot);
          const rw = r1(w);
          const rh = r1(h);
          const rx = r1(cx + ox - w / 2);
          const ry = r1(cy + oy - h / 2);
          finalEl = { ...el, x: rx, y: ry, w: rw, h: rh };

          const tf = elTransformCss(rx, ry, el.rot);
          if (elNode) {
            elNode.style.transform = tf;
            elNode.style.width = `${rw}mm`;
            elNode.style.height = `${rh}mm`;
          }
          if (selNode) {
            selNode.style.transform = tf;
            selNode.style.width = `${rw}mm`;
            selNode.style.height = `${rh}mm`;
          }
          const suffix = [keepAspect ? '비율고정' : '', fromCenter ? '중심기준' : ''].filter(Boolean).join(' · ');
          showHud(rx + rw / 2, ry + rh + 6, suffix ? `${rw} × ${rh} mm (${suffix})` : `${rw} × ${rh} mm`);
        }
      },
      () => {
        if (elNode) elNode.style.willChange = '';
        if (selNode) selNode.style.willChange = '';
        if (floatingBarRef.current) floatingBarRef.current.style.visibility = '';
        setSnapGuideDom(null, null);
        hideHud();
        if (changed) {
          const next = startList.map((item) => (item.id === el.id ? finalEl : item));
          onChangeElements(next, true);
        }
      },
    );
  };

  const onSheetPointerDown = (e: React.PointerEvent) => {
    setCtxMenu(null);
    if (spaceDown || e.button === 1) {
      e.preventDefault();
      startPan(e);
      return;
    }
    if (e.button !== 0) return;

    const hitEl = (e.target as HTMLElement).closest('[data-el-id]') as HTMLElement | null;
    const hitId = hitEl?.dataset.elId ?? null;
    const target = hitId ? elsRef.current.find((x) => x.id === hitId) : null;

    // Weekly Text Mode: shapes/positions are locked — clicking text edits inline, clicking data block jumps to its tab!
    if (weeklyMode) {
      if (!target) {
        setEditingId(null);
        onSelect([]);
        return;
      }
      if (target.type === 'text') {
        onSelect([target.id]);
        setEditingId(target.id);
        onWeeklyPickElement?.(target);
        return;
      }
      if (target.type === 'data') {
        setEditingId(null);
        onSelect([target.id]);
        onWeeklyPickElement?.(target);
        return;
      }
      setEditingId(null);
      onSelect([]);
      return;
    }

    // Empty sheet or locked background -> ZERO-RENDER Marquee selection
    if (!target || target.locked) {
      setEditingId(null);
      const base = e.shiftKey ? selectedIdsRef.current : [];
      if (!e.shiftKey) onSelect(target ? [target.id] : []);
      const sheetRect = sheetRef.current!.getBoundingClientRect();
      const k = mmPerPx;
      const p0x = (e.clientX - sheetRect.left) * k;
      const p0y = (e.clientY - sheetRect.top) * k;
      let mq: Box | null = null;

      runRafDrag(
        (ev) => {
          const px = (ev.clientX - sheetRect.left) * k;
          const py = (ev.clientY - sheetRect.top) * k;
          mq = {
            x: Math.min(p0x, px),
            y: Math.min(p0y, py),
            w: Math.abs(px - p0x),
            h: Math.abs(py - p0y),
          };
          if (marqueeRef.current) {
            marqueeRef.current.style.display = 'block';
            marqueeRef.current.style.transform = `translate3d(${mq.x}mm, ${mq.y}mm, 0)`;
            marqueeRef.current.style.width = `${mq.w}mm`;
            marqueeRef.current.style.height = `${mq.h}mm`;
          }
        },
        () => {
          if (marqueeRef.current) marqueeRef.current.style.display = 'none';
          if (!mq || mq.w < 1.5 || mq.h < 1.5) return;
          const hitIds = elsRef.current
            .filter((x) => !x.locked && !x.hidden && intersects({ x: x.x, y: x.y, w: x.w, h: x.h }, mq!))
            .map((x) => x.id);
          onSelect([...new Set([...base, ...hitIds])]);
        },
      );
      return;
    }

    if (editingId && editingId !== target.id) setEditingId(null);

    if (e.shiftKey) {
      const cur = selectedIdsRef.current;
      const next = cur.includes(target.id) ? cur.filter((id) => id !== target.id) : [...cur, target.id];
      onSelect(next);
      return;
    }

    const cur = selectedIdsRef.current;
    const activeIds = cur.includes(target.id) ? cur : [target.id];
    if (!cur.includes(target.id)) onSelect([target.id]);
    startMove(e, activeIds);
  };

  const onSheetDoubleClick = (e: React.MouseEvent) => {
    const hitEl = (e.target as HTMLElement).closest('[data-el-id]') as HTMLElement | null;
    if (!hitEl) return;
    const target = elsRef.current.find((x) => x.id === hitEl.dataset.elId);
    if (!target || target.locked) return;
    if (target.type === 'text') {
      onSelect([target.id]);
      setEditingId(target.id);
    }
  };

  const onSheetContextMenu = (e: React.MouseEvent) => {
    if (weeklyMode) return;
    e.preventDefault();
    const hitEl = (e.target as HTMLElement).closest('[data-el-id]') as HTMLElement | null;
    const hitId = hitEl?.dataset.elId ?? null;
    if (hitId && !selectedIdsRef.current.includes(hitId)) {
      onSelect([hitId]);
    }
    setCtxMenu({ x: e.clientX, y: e.clientY, elId: hitId });
  };

  /** ZERO-REACT-RENDER imperative hover outline */
  const onSheetPointerMove = (e: React.PointerEvent) => {
    if (interactingRef.current || isPanning) return;
    const hitEl = (e.target as HTMLElement).closest('[data-el-id]') as HTMLElement | null;
    const id = hitEl?.dataset.elId ?? null;
    if (id === activeHoverIdRef.current) return;
    activeHoverIdRef.current = id;

    const hb = hoverBoxRef.current;
    if (!hb) return;
    if (!id || selectedIdsRef.current.includes(id)) {
      hb.style.display = 'none';
      return;
    }
    const el = elsRef.current.find((x) => x.id === id);
    if (!el || el.locked || el.hidden || (weeklyMode && el.type !== 'text' && el.type !== 'data')) {
      hb.style.display = 'none';
      return;
    }
    hb.style.display = 'block';
    hb.style.transform = elTransformCss(el.x, el.y, el.rot);
    hb.style.width = `${el.w}mm`;
    hb.style.height = `${el.h}mm`;
    hb.style.borderWidth = `${1 / scaleRef.current}px`;
  };

  const handleCommitInlineText = useCallback(
    (id: string, text: string) => {
      if (onCommitTextElement) {
        onCommitTextElement(id, text);
        return;
      }
      const next = elsRef.current.map((e) => (e.id === id ? { ...e, text } : e));
      onChangeElements(next, true, `inline-text:${id}`);
    },
    [onCommitTextElement, onChangeElements],
  );

  const selectedEls = useMemo(
    () => page.elements.filter((e) => selectedIds.includes(e.id) && !e.hidden),
    [page.elements, selectedIds],
  );
  const selBounds = selectedEls.length > 0 ? unionBox(selectedEls) : null;
  const singleSel = selectedEls.length === 1 ? selectedEls[0] : null;
  const overflowEls = useMemo(
    () => page.elements.filter((e) => fitMap[e.id]?.over && !e.hidden),
    [page.elements, fitMap],
  );
  const shrunkEls = useMemo(
    () => page.elements.filter((e) => {
      const f = fitMap[e.id];
      return !!f && !f.over && f.scale < 0.99 && !e.hidden;
    }),
    [page.elements, fitMap],
  );

  const unresolvedVars = useMemo(
    () => collectDocUnresolvedVars([page], doc.data),
    [page, doc.data],
  );

  const scaledW = SHEET_W * PX_MM * scale;
  const scaledH = SHEET_H * PX_MM * scale;

  return (
    <div className="canvas-shell">
      {(overflowEls.length > 0 || shrunkEls.length > 0 || unresolvedVars.length > 0) && (
        <div
          className={`canvas-banner${overflowEls.length > 0 || unresolvedVars.length > 0 ? ' is-error' : ' is-shrunk'}`}
        >
          <div className="banner-msgs">
            {unresolvedVars.length > 0 && (
              <span className="banner-over">
                미연결 변수: {unresolvedVars.map((v) => `{{${v}}}`).join(', ')} (데이터 관리에서 등록하거나 오타를 확인하세요)
              </span>
            )}
            {overflowEls.length > 0 && (
              <span className="banner-over">
                넘침 경고 {overflowEls.length}개 (최소 축소 하한 도달 — 내용을 줄이거나 칸을 넓혀 주세요)
              </span>
            )}
            {shrunkEls.length > 0 && (
              <span className="banner-shrink">
                자동 축소 {shrunkEls.length}개 (
                {shrunkEls.map((e) => `${e.name} ${Math.round((fitMap[e.id]?.scale ?? 1) * 100)}%`).join(', ')})
              </span>
            )}
          </div>
          {overflowEls.length > 0 && (
            <button type="button" onClick={() => onSelect(overflowEls.map((x) => x.id))}>
              넘친 요소 선택
            </button>
          )}
        </div>
      )}

      <div
        className={`canvas-scroll${spaceDown ? ' cursor-grab' : ''}${isPanning ? ' cursor-grabbing' : ''}`}
        ref={scrollRef}
        onPointerDown={(e) => {
          if (e.target === scrollRef.current) {
            onSelect([]);
            setEditingId(null);
            setCtxMenu(null);
          }
        }}
      >
        <div
          className="canvas-stage"
          style={{
            minWidth: compactViewport ? scaledW + 20 : scaledW + 76,
            minHeight: compactViewport ? scaledH + 40 : scaledH + 84,
          }}
        >
          <div
            className="panel-guide-strip"
            style={{ width: scaledW, marginLeft: compactViewport ? 0 : 24 }}
          >
            {panels.labels.map((p) => (
              <div key={p.title} style={{ width: `${(p.w / SHEET_W) * 100}%` }}>
                {p.title}
              </div>
            ))}
          </div>

          <div
            className="artboard-frame"
            style={{
              width: scaledW + (compactViewport ? 0 : 24),
              height: scaledH + (compactViewport ? 0 : 24),
            }}
          >
            {!compactViewport && <Rulers scaledW={scaledW} scaledH={scaledH} scale={scale} />}

            <div
              className="artboard-mount"
              style={{
                width: scaledW,
                height: scaledH,
                left: compactViewport ? 0 : 24,
                top: compactViewport ? 0 : 24,
              }}
            >
              <div
                ref={sheetRef}
                className="studio-sheet"
                style={{
                  background: page.bg,
                  transform: `scale(${scale})`,
                  transformOrigin: '0 0',
                }}
                onPointerDown={onSheetPointerDown}
                onPointerMove={onSheetPointerMove}
                onPointerLeave={hideHover}
                onDoubleClick={onSheetDoubleClick}
                onContextMenu={onSheetContextMenu}
              >
                {isRenderableImage(page.bgImage) && (
                  <div
                    className="sheet-bg-img"
                    style={{
                      backgroundImage: `url(${page.bgImage})`,
                      opacity: page.bgImageOpacity ?? 0.25,
                    }}
                  />
                )}

                {showGrid && <div className="sheet-grid-overlay" />}

                <div className="sheet-elements">
                  {page.elements.map((el) => (
                    <ElementNode
                      key={el.id}
                      el={el}
                      data={doc.data}
                      isEditing={editingId === el.id}
                      onCommitText={handleCommitInlineText}
                      onStopEdit={() => setEditingId(null)}
                      onFitChange={onFitChange}
                    />
                  ))}
                </div>

                {showFolds &&
                  panels.folds.map((f) => <div key={f} className="guide-fold" style={{ left: `${f}mm` }} />)}

                {showSafe && doc.safeMargin > 0 && (
                  <div className="guide-safe" style={{ inset: `${doc.safeMargin}mm` }} />
                )}

                {/* Amber badges for auto-shrunk blocks */}
                {shrunkEls.map((e) => {
                  const pct = Math.round((fitMap[e.id]?.scale ?? 1) * 100);
                  return (
                    <div
                      key={`sh-${e.id}`}
                      className="guide-shrunk"
                      style={{
                        transform: `translate3d(${e.x}mm, ${e.y}mm, 0)`,
                        width: `${e.w}mm`,
                        height: `${e.h}mm`,
                      }}
                    >
                      <span className="fit-chip shrunk" style={{ transform: `scale(${1 / scale})` }}>
                        자동 축소 {pct}%
                      </span>
                    </div>
                  );
                })}

                {/* Red badges for overflowing blocks (hit minimum scale floor) */}
                {overflowEls.map((e) => {
                  const pct = Math.round((fitMap[e.id]?.scale ?? 1) * 100);
                  return (
                    <div
                      key={`ov-${e.id}`}
                      className="guide-overflow"
                      style={{
                        transform: `translate3d(${e.x}mm, ${e.y}mm, 0)`,
                        width: `${e.w}mm`,
                        height: `${e.h}mm`,
                      }}
                    >
                      <span className="fit-chip over" style={{ transform: `scale(${1 / scale})` }}>
                        넘침 ({pct}%)
                      </span>
                    </div>
                  );
                })}

                {/* Permanent Imperative Overlays (0 React renders during hover/snap/marquee/HUD!) */}
                <div className="paper-crop-ring" />
                <div ref={hoverBoxRef} className="guide-hover" style={{ display: 'none' }} />
                <div ref={snapXRef} className="guide-snap-x" style={{ display: 'none' }}>
                  <span ref={snapXLabelRef} className="snap-label x" />
                </div>
                <div ref={snapYRef} className="guide-snap-y" style={{ display: 'none' }}>
                  <span ref={snapYLabelRef} className="snap-label y" />
                </div>
                <div ref={marqueeRef} className="guide-marquee" style={{ display: 'none' }} />
                <div ref={hudRef} className="canvas-hud-pill" style={{ display: 'none' }} />

                {selectedEls.length > 1 && selBounds && (
                  <div
                    ref={multiSelRef}
                    className="sel-multi-box"
                    style={{
                      transform: `translate3d(${selBounds.x}mm, ${selBounds.y}mm, 0)`,
                      width: `${selBounds.w}mm`,
                      height: `${selBounds.h}mm`,
                      borderWidth: `${1.5 / scale}px`,
                    }}
                  />
                )}

                {selectedEls.map((el) => {
                  const showHandles = !weeklyMode && selectedEls.length === 1 && !el.locked && editingId !== el.id;
                  return (
                    <div
                      key={`sel-${el.id}`}
                      data-sel-id={el.id}
                      className={`sel-box${el.locked || weeklyMode ? ' is-locked' : ''}`}
                      style={
                        {
                          transform: elTransformCss(el.x, el.y, el.rot),
                          width: `${el.w}mm`,
                          height: `${el.h}mm`,
                          '--bw': `${1.5 / scale}px`,
                          '--hs': `${9 / scale}px`,
                        } as React.CSSProperties
                      }
                    >
                      {showHandles &&
                        HANDLES.map((h) => (
                          <div
                            key={h}
                            className={`sel-hd hd-${h}`}
                            onPointerDown={(ev) => startTransform(ev, h, el)}
                          />
                        ))}
                      {showHandles && (
                        <>
                          <div className="sel-rot-stem" />
                          <div
                            className="sel-rot-hd"
                            title="드래그하여 회전 (Shift: 15° 단위)"
                            onPointerDown={(ev) => startTransform(ev, 'rotate', el)}
                          >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                              <polyline points="21 3 21 9 15 9" />
                            </svg>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {!weeklyMode && selBounds && !editingId && (
                <div
                  ref={floatingBarRef}
                  className="floating-toolbar"
                  style={{
                    left: Math.max(12, Math.min(scaledW - 12, (selBounds.x + selBounds.w / 2) * PX_MM * scale)),
                    top: selBounds.y * PX_MM * scale - 46,
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <button type="button" title="복제 (Ctrl+D)" onClick={onDuplicate}>
                    <UiIcon.Copy />
                  </button>
                  <button type="button" title="앞으로" onClick={() => onOrder('forward')}>
                    ▲
                  </button>
                  <button type="button" title="뒤로" onClick={() => onOrder('backward')}>
                    ▼
                  </button>
                  {selectedEls.length >= 2 && (
                    <button type="button" title="그룹 묶기 (Ctrl+G)" onClick={onGroup}>
                      <UiIcon.Group />
                    </button>
                  )}
                  {singleSel?.type === 'group' && (
                    <button type="button" title="그룹 풀기 (Ctrl+Shift+G)" onClick={onUngroup}>
                      해제
                    </button>
                  )}
                  <button type="button" title="잠금 / 해제" onClick={onToggleLock}>
                    <UiIcon.Lock locked={selectedEls.every((x) => x.locked)} />
                  </button>
                  <div className="ft-sep" />
                  <button type="button" className="danger-icon" title="삭제 (Del)" onClick={onDelete}>
                    <UiIcon.Trash />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="canvas-footer">
        <SlideStrip pages={doc.pages} pageIdx={pageIdx} onSwitchPage={onSwitchPage} />

        <div className="zoom-bar">
          <PerfBadge />
          <span className="canvas-tip">더블클릭: 글자 바로 수정 · Space+드래그: 이동</span>
          <div className="zoom-controls">
            <button type="button" onClick={() => onZoomChange(Math.max(0.25, scale / 1.2))} aria-label="축소">
              −
            </button>
            <button type="button" onClick={() => onZoomChange(null)} title="화면에 맞춤 (Ctrl+0)">
              {Math.round(scale * 100)}%
            </button>
            <button type="button" onClick={() => onZoomChange(Math.min(3.5, scale * 1.2))} aria-label="확대">
              +
            </button>
          </div>
        </div>
      </div>

      {ctxMenu && (
        <div
          className="ctx-menu"
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {selectedIds.length > 0 && (
            <>
              <button type="button" onClick={() => (onCopy(), setCtxMenu(null))}>
                복사 <span>Ctrl+C</span>
              </button>
              <button type="button" onClick={() => (onDuplicate(), setCtxMenu(null))}>
                복제 <span>Ctrl+D</span>
              </button>
            </>
          )}
          <button type="button" onClick={() => (onPaste(), setCtxMenu(null))}>
            붙여넣기 <span>Ctrl+V</span>
          </button>
          {selectedIds.length > 0 && (
            <>
              <div className="ctx-sep" />
              <button type="button" onClick={() => (onOrder('front'), setCtxMenu(null))}>
                맨 앞으로 가져오기
              </button>
              <button type="button" onClick={() => (onOrder('forward'), setCtxMenu(null))}>
                앞으로 가져오기
              </button>
              <button type="button" onClick={() => (onOrder('backward'), setCtxMenu(null))}>
                뒤로 보내기
              </button>
              <button type="button" onClick={() => (onOrder('back'), setCtxMenu(null))}>
                맨 뒤로 보내기
              </button>
              <div className="ctx-sep" />
              {selectedIds.length >= 2 && (
                <button type="button" onClick={() => (onGroup(), setCtxMenu(null))}>
                  그룹으로 묶기 <span>Ctrl+G</span>
                </button>
              )}
              {singleSel?.type === 'group' && (
                <button type="button" onClick={() => (onUngroup(), setCtxMenu(null))}>
                  그룹 풀기 <span>Ctrl+Shift+G</span>
                </button>
              )}
              <button type="button" onClick={() => (onToggleLock(), setCtxMenu(null))}>
                잠금 / 잠금 해제
              </button>
              <button type="button" className="danger" onClick={() => (onDelete(), setCtxMenu(null))}>
                삭제 <span>Del</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
});
