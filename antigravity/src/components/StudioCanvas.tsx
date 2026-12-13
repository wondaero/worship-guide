import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UiIcon } from '../icons';
import { PX_MM, r1, SHEET_H, SHEET_W } from '../store';
import type { StudioDoc, StudioEl, StudioPage } from '../types';
import { ElementNode } from './ElementNode';

type Box = { x: number; y: number; w: number; h: number };
const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
type Handle = (typeof HANDLES)[number];

interface SnapLine {
  axis: 'x' | 'y';
  pos: number;
}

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
  zoom: number | null;
  onZoomChange: (z: number | null) => void;
  overflowMap: Record<string, boolean>;
  onOverflow: (id: string, over: boolean) => void;
}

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

export function StudioCanvas({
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
  zoom,
  onZoomChange,
  overflowMap,
  onOverflow,
}: StudioCanvasProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  const [fitScale, setFitScale] = useState(0.72);
  const scale = zoom ?? fitScale;
  const mmPerPx = 1 / (scale * PX_MM);

  const [spaceDown, setSpaceDown] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [marquee, setMarquee] = useState<Box | null>(null);
  const [snapLines, setSnapLines] = useState<SnapLine[]>([]);
  const [hudBadge, setHudBadge] = useState<{ x: number; y: number; text: string } | null>(null);
  const [ctxMenu, setCtxMenu] = useState<CtxMenu | null>(null);

  const elsRef = useRef(page.elements);
  elsRef.current = page.elements;

  // Clear inline edit when changing pages or selection
  useEffect(() => {
    if (editingId && !selectedIds.includes(editingId)) setEditingId(null);
  }, [selectedIds, editingId]);

  useEffect(() => {
    setEditingId(null);
    setCtxMenu(null);
  }, [page.id]);

  // Fit-to-viewport auto scale
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const calc = () => {
      const padX = 112;
      const padY = 112;
      const s = Math.max(
        0.25,
        Math.min(1.35, (el.clientWidth - padX) / (SHEET_W * PX_MM), (el.clientHeight - padY) / (SHEET_H * PX_MM)),
      );
      setFitScale(s);
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Spacebar pan mode (reactive!) + blur reset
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

  // Ctrl + Wheel zoom anchored on cursor
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left + el.scrollLeft;
      const my = e.clientY - rect.top + el.scrollTop;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const next = Math.max(0.25, Math.min(3.5, scale * factor));
      const ratio = next / scale;
      onZoomChange(next);
      requestAnimationFrame(() => {
        el.scrollLeft = mx * ratio - (e.clientX - rect.left);
        el.scrollTop = my * ratio - (e.clientY - rect.top);
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [scale, onZoomChange]);

  // Close context menu on any outside click
  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [ctxMenu]);

  // Fold lines and panel titles for front / back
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

  const toMM = useCallback(
    (ev: { clientX: number; clientY: number }) => {
      const rect = sheetRef.current!.getBoundingClientRect();
      return {
        x: (ev.clientX - rect.left) * mmPerPx,
        y: (ev.clientY - rect.top) * mmPerPx,
      };
    },
    [mmPerPx],
  );

  const runDrag = (onMove: (ev: PointerEvent) => void, onEnd: () => void) => {
    const up = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', up);
      onEnd();
    };
    window.addEventListener('pointermove', onMove);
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
    runDrag(
      (ev) => {
        sc.scrollLeft = sl - (ev.clientX - sx);
        sc.scrollTop = st - (ev.clientY - sy);
      },
      () => setIsPanning(false),
    );
  };

  const startMove = (e: React.PointerEvent, ids: string[]) => {
    const startList = elsRef.current;
    const moving = startList.filter((x) => ids.includes(x.id) && !x.locked && !x.hidden);
    if (!moving.length) return;

    const u0 = unionBox(moving);
    const p0 = toMM(e);
    const threshold = 5.5 * mmPerPx;

    // Candidate snap lines: page edges, fold lines, panel centers, and sibling elements
    const panelCenters = panels.labels.map((p) => p.x + p.w / 2);
    const siblings = startList.filter((x) => !ids.includes(x.id) && !x.hidden);
    const xCands = [
      0,
      doc.safeMargin,
      SHEET_W / 2,
      SHEET_W - doc.safeMargin,
      SHEET_W,
      ...panels.folds,
      ...panelCenters,
      ...siblings.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w]),
    ];
    const yCands = [
      0,
      doc.safeMargin,
      SHEET_H / 2,
      SHEET_H - doc.safeMargin,
      SHEET_H,
      ...siblings.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h]),
    ];

    const findBestSnap = (vals: number[], cands: number[]) => {
      let best: { delta: number; line: number } | null = null;
      for (const v of vals) {
        for (const c of cands) {
          const d = c - v;
          if (Math.abs(d) <= threshold && (!best || Math.abs(d) < Math.abs(best.delta))) {
            best = { delta: d, line: c };
          }
        }
      }
      return best;
    };

    let latest = startList;
    let moved = false;

    runDrag(
      (ev) => {
        const p = toMM(ev);
        let dx = p.x - p0.x;
        let dy = p.y - p0.y;
        if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) moved = true;
        if (!moved) return;

        const activeSnaps: SnapLine[] = [];
        if (!ev.altKey) {
          const ux = u0.x + dx;
          const uy = u0.y + dy;
          const sx = findBestSnap([ux, ux + u0.w / 2, ux + u0.w], xCands);
          const sy = findBestSnap([uy, uy + u0.h / 2, uy + u0.h], yCands);
          if (sx) {
            dx += sx.delta;
            activeSnaps.push({ axis: 'x', pos: sx.line });
          }
          if (sy) {
            dy += sy.delta;
            activeSnaps.push({ axis: 'y', pos: sy.line });
          }
        }
        setSnapLines(activeSnaps);
        const nx = r1(u0.x + dx);
        const ny = r1(u0.y + dy);
        setHudBadge({ x: nx + u0.w / 2, y: ny - 6, text: `X ${nx} · Y ${ny} mm` });

        latest = startList.map((el) => {
          const orig = moving.find((m) => m.id === el.id);
          if (!orig) return el;
          return { ...el, x: r1(orig.x + dx), y: r1(orig.y + dy) };
        });
        onChangeElements(latest, false);
      },
      () => {
        setSnapLines([]);
        setHudBadge(null);
        if (moved) onChangeElements(latest, true);
      },
    );
  };

  const startTransform = (e: React.PointerEvent, mode: 'rotate' | Handle, el: StudioEl) => {
    e.stopPropagation();
    e.preventDefault();
    if (el.locked) return;

    const startList = elsRef.current;
    const cx = el.x + el.w / 2;
    const cy = el.y + el.h / 2;
    const p0 = toMM(e);
    let latest = startList;
    let changed = false;

    runDrag(
      (ev) => {
        const p = toMM(ev);
        changed = true;
        let nextEl: StudioEl;
        if (mode === 'rotate') {
          let angle = (Math.atan2(p.y - cy, p.x - cx) * 180) / Math.PI + 90;
          angle = ((angle % 360) + 360) % 360;
          if (ev.shiftKey) {
            angle = Math.round(angle / 15) * 15;
          } else {
            for (const snap of [0, 90, 180, 270, 360]) {
              if (Math.abs(angle - snap) < 3.5) angle = snap % 360;
            }
          }
          const finalDeg = Math.round(angle) % 360;
          nextEl = { ...el, rot: finalDeg };
          setHudBadge({ x: cx, y: el.y - 10, text: `${finalDeg}°` });
        } else {
          const [lx, ly] = rotateVec(p.x - p0.x, p.y - p0.y, -el.rot);
          let left = -el.w / 2;
          let right = el.w / 2;
          let top = -el.h / 2;
          let bottom = el.h / 2;
          if (mode.includes('w')) left += lx;
          if (mode.includes('e')) right += lx;
          if (mode.includes('n')) top += ly;
          if (mode.includes('s')) bottom += ly;

          let w = Math.max(2, right - left);
          let h = Math.max(2, bottom - top);

          const isCorner = mode.length === 2;
          const keepAspect =
            isCorner &&
            ((el.type === 'image' && !ev.shiftKey) || (el.type !== 'image' && ev.shiftKey) || el.type === 'qr');
          if (keepAspect && el.h > 0) {
            const ratio = el.w / el.h;
            if (w / h > ratio) h = w / ratio;
            else w = h * ratio;
            if (mode.includes('w')) left = right - w;
            else right = left + w;
            if (mode.includes('n')) top = bottom - h;
            else bottom = top + h;
          }

          const [ox, oy] = rotateVec((left + right) / 2, (top + bottom) / 2, el.rot);
          const rw = r1(w);
          const rh = r1(h);
          const rx = r1(cx + ox - w / 2);
          const ry = r1(cy + oy - h / 2);
          nextEl = { ...el, x: rx, y: ry, w: rw, h: rh };
          setHudBadge({ x: rx + rw / 2, y: ry + rh + 5, text: `${rw} × ${rh} mm` });
        }

        latest = startList.map((item) => (item.id === el.id ? nextEl : item));
        onChangeElements(latest, false);
      },
      () => {
        setHudBadge(null);
        if (changed) onChangeElements(latest, true);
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
    const target = hitId ? page.elements.find((x) => x.id === hitId) : null;

    // Empty sheet or locked background -> Marquee selection
    if (!target || target.locked) {
      setEditingId(null);
      const base = e.shiftKey ? selectedIds : [];
      if (!e.shiftKey) onSelect(target ? [target.id] : []);
      const p0 = toMM(e);
      let mq: Box | null = null;
      runDrag(
        (ev) => {
          const p = toMM(ev);
          mq = {
            x: Math.min(p0.x, p.x),
            y: Math.min(p0.y, p.y),
            w: Math.abs(p.x - p0.x),
            h: Math.abs(p.y - p0.y),
          };
          setMarquee(mq);
        },
        () => {
          setMarquee(null);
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
      const next = selectedIds.includes(target.id)
        ? selectedIds.filter((id) => id !== target.id)
        : [...selectedIds, target.id];
      onSelect(next);
      return;
    }

    const activeIds = selectedIds.includes(target.id) ? selectedIds : [target.id];
    if (!selectedIds.includes(target.id)) onSelect([target.id]);
    startMove(e, activeIds);
  };

  const onSheetDoubleClick = (e: React.MouseEvent) => {
    const hitEl = (e.target as HTMLElement).closest('[data-el-id]') as HTMLElement | null;
    if (!hitEl) return;
    const target = page.elements.find((x) => x.id === hitEl.dataset.elId);
    if (!target || target.locked) return;
    if (target.type === 'text') {
      onSelect([target.id]);
      setEditingId(target.id);
    }
  };

  const onSheetContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    const hitEl = (e.target as HTMLElement).closest('[data-el-id]') as HTMLElement | null;
    const hitId = hitEl?.dataset.elId ?? null;
    if (hitId && !selectedIds.includes(hitId)) {
      onSelect([hitId]);
    }
    setCtxMenu({ x: e.clientX, y: e.clientY, elId: hitId });
  };

  const onSheetPointerMove = (e: React.PointerEvent) => {
    if (isPanning || marquee) return;
    const hitEl = (e.target as HTMLElement).closest('[data-el-id]') as HTMLElement | null;
    const id = hitEl?.dataset.elId ?? null;
    if (id !== hoverId) setHoverId(id);
  };

  const handleCommitInlineText = useCallback(
    (id: string, text: string) => {
      const next = elsRef.current.map((e) => (e.id === id ? { ...e, text } : e));
      onChangeElements(next, true, `inline-text:${id}`);
    },
    [onChangeElements],
  );

  const selectedEls = useMemo(
    () => page.elements.filter((e) => selectedIds.includes(e.id) && !e.hidden),
    [page.elements, selectedIds],
  );
  const selBounds = selectedEls.length > 0 ? unionBox(selectedEls) : null;
  const singleSel = selectedEls.length === 1 ? selectedEls[0] : null;
  const hoverEl = hoverId && !selectedIds.includes(hoverId) ? page.elements.find((e) => e.id === hoverId) : null;
  const overflowEls = page.elements.filter((e) => overflowMap[e.id] && !e.hidden);

  // Ruler ticks every 10mm (1cm)
  const xTicks = useMemo(() => Array.from({ length: 30 }, (_, i) => i * 10), []);
  const yTicks = useMemo(() => Array.from({ length: 22 }, (_, i) => i * 10), []);

  const scaledW = SHEET_W * PX_MM * scale;
  const scaledH = SHEET_H * PX_MM * scale;

  return (
    <div className="canvas-shell">
      {/* Top overflow warning bar if any block overflows */}
      {overflowEls.length > 0 && (
        <div className="canvas-banner">
          <span>
            내용이 영역을 넘친 블록이 {overflowEls.length}개 있습니다. 크기를 넓히거나 우측에서 자동 축소를 확인하세요.
          </span>
          <button type="button" onClick={() => onSelect(overflowEls.map((x) => x.id))}>
            넘친 요소 선택
          </button>
        </div>
      )}

      {/* Main scrollable workspace */}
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
        <div className="canvas-stage" style={{ minWidth: scaledW + 76, minHeight: scaledH + 84 }}>
          {/* Fold panel header strip above artboard */}
          <div className="panel-guide-strip" style={{ width: scaledW }}>
            {panels.labels.map((p) => (
              <div key={p.title} style={{ width: `${(p.w / SHEET_W) * 100}%` }}>
                {p.title}
              </div>
            ))}
          </div>

          <div className="artboard-frame" style={{ width: scaledW + 24, height: scaledH + 24 }}>
            {/* Top Horizontal Ruler */}
            <div className="ruler-h" style={{ width: scaledW, left: 24 }}>
              {xTicks.map((mm) => (
                <div key={mm} className="rtick-h" style={{ left: mm * PX_MM * scale }}>
                  <span>{mm / 10}</span>
                </div>
              ))}
            </div>

            {/* Left Vertical Ruler */}
            <div className="ruler-v" style={{ height: scaledH, top: 24 }}>
              {yTicks.map((mm) => (
                <div key={mm} className="rtick-v" style={{ top: mm * PX_MM * scale }}>
                  <span>{mm / 10}</span>
                </div>
              ))}
            </div>

            <div className="ruler-corner">cm</div>

            {/* Actual A4 Sheet (297 x 210 mm) */}
            <div className="artboard-mount" style={{ width: scaledW, height: scaledH, left: 24, top: 24 }}>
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
                onPointerLeave={() => setHoverId(null)}
                onDoubleClick={onSheetDoubleClick}
                onContextMenu={onSheetContextMenu}
              >
                {/* Page background image */}
                {page.bgImage && (
                  <div
                    className="sheet-bg-img"
                    style={{
                      backgroundImage: `url(${page.bgImage})`,
                      opacity: page.bgImageOpacity ?? 0.25,
                    }}
                  />
                )}

                {/* Optional subtle 5mm grid */}
                {showGrid && <div className="sheet-grid-overlay" />}

                {/* Rendered elements */}
                <div className="sheet-elements">
                  {page.elements.map((el) => (
                    <ElementNode
                      key={el.id}
                      el={el}
                      data={doc.data}
                      isEditing={editingId === el.id}
                      onCommitText={handleCommitInlineText}
                      onStopEdit={() => setEditingId(null)}
                      onOverflow={onOverflow}
                    />
                  ))}
                </div>

                {/* Fold lines */}
                {showFolds &&
                  panels.folds.map((f) => <div key={f} className="guide-fold" style={{ left: `${f}mm` }} />)}

                {/* Safe print margin */}
                {showSafe && doc.safeMargin > 0 && (
                  <div className="guide-safe" style={{ inset: `${doc.safeMargin}mm` }} />
                )}

                {/* Overflow outlines */}
                {overflowEls.map((e) => (
                  <div
                    key={`ov-${e.id}`}
                    className="guide-overflow"
                    style={{ left: `${e.x}mm`, top: `${e.y}mm`, width: `${e.w}mm`, height: `${e.h}mm` }}
                  />
                ))}

                {/* Hover highlight */}
                {hoverEl && !hoverEl.locked && (
                  <div
                    className="guide-hover"
                    style={{
                      left: `${hoverEl.x}mm`,
                      top: `${hoverEl.y}mm`,
                      width: `${hoverEl.w}mm`,
                      height: `${hoverEl.h}mm`,
                      transform: hoverEl.rot ? `rotate(${hoverEl.rot}deg)` : undefined,
                      borderWidth: `${1 / scale}px`,
                    }}
                  />
                )}

                {/* Smart snap guides */}
                {snapLines.map((line, i) =>
                  line.axis === 'x' ? (
                    <div key={i} className="guide-snap-x" style={{ left: `${line.pos}mm` }} />
                  ) : (
                    <div key={i} className="guide-snap-y" style={{ top: `${line.pos}mm` }} />
                  ),
                )}

                {/* Marquee box */}
                {marquee && (
                  <div
                    className="guide-marquee"
                    style={{
                      left: `${marquee.x}mm`,
                      top: `${marquee.y}mm`,
                      width: `${marquee.w}mm`,
                      height: `${marquee.h}mm`,
                    }}
                  />
                )}

                {/* Multi-select bounding outline */}
                {selectedEls.length > 1 && selBounds && (
                  <div
                    className="sel-multi-box"
                    style={{
                      left: `${selBounds.x}mm`,
                      top: `${selBounds.y}mm`,
                      width: `${selBounds.w}mm`,
                      height: `${selBounds.h}mm`,
                      borderWidth: `${1.5 / scale}px`,
                    }}
                  />
                )}

                {/* Individual selection outlines & handles */}
                {selectedEls.map((el) => {
                  const showHandles = selectedEls.length === 1 && !el.locked && editingId !== el.id;
                  return (
                    <div
                      key={`sel-${el.id}`}
                      className={`sel-box${el.locked ? ' is-locked' : ''}`}
                      style={
                        {
                          left: `${el.x}mm`,
                          top: `${el.y}mm`,
                          width: `${el.w}mm`,
                          height: `${el.h}mm`,
                          transform: el.rot ? `rotate(${el.rot}deg)` : undefined,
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
                          <div className="sel-rot-hd" onPointerDown={(ev) => startTransform(ev, 'rotate', el)} />
                        </>
                      )}
                    </div>
                  );
                })}

                {/* Floating dimension / angle HUD while dragging/resizing/rotating */}
                {hudBadge && (
                  <div
                    className="canvas-hud-pill"
                    style={{
                      left: `${hudBadge.x}mm`,
                      top: `${hudBadge.y}mm`,
                      transform: `translate(-50%, -100%) scale(${1 / scale})`,
                    }}
                  >
                    {hudBadge.text}
                  </div>
                )}
              </div>

              {/* Floating Quick Context Toolbar above selected element (Canva/MiriCanvas style) */}
              {selBounds && !editingId && !hudBadge && (
                <div
                  className="floating-toolbar"
                  style={{
                    left: Math.max(12, Math.min(scaledW - 12, (selBounds.x + selBounds.w / 2) * PX_MM * scale)),
                    top: Math.max(8, selBounds.y * PX_MM * scale - 44),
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

      {/* Bottom PPT-style Slide Sorter + Zoom Pill */}
      <div className="canvas-footer">
        <div className="slide-strip">
          {doc.pages.map((p, idx) => (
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

        <div className="zoom-bar">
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

      {/* Right-click Context Menu */}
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
}
