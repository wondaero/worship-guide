import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { UiIcon } from './icons';
import { clearFitCache, ensureFontsForList, recordInteractionCost } from './perf';
import {
  cloneWithNewIds,
  createEl,
  flushPendingSave,
  loadDoc,
  r1,
  scheduleSaveDoc,
  SHEET_H,
  SHEET_W,
} from './store';
import { createInitialDoc, TEMPLATES } from './templates';
import type { BulletinData, StudioDoc, StudioEl, StudioPage, UploadedAsset } from './types';
import { ContentDrawer } from './components/ContentDrawer';
import { ElementNode } from './components/ElementNode';
import { LeftStudioPanel, type LeftTab } from './components/LeftStudioPanel';
import { MobilePreviewModal } from './components/MobilePreviewModal';
import { RightInspector } from './components/RightInspector';
import { StudioCanvas } from './components/StudioCanvas';

export default function App() {
  const [doc, setDoc] = useState<StudioDoc>(() => loadDoc() ?? createInitialDoc('olive-classic'));
  const [pageIdx, setPageIdx] = useState(0);
  const [leftTab, setLeftTab] = useState<LeftTab>('templates');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showFolds, setShowFolds] = useState(true);
  const [showSafe, setShowSafe] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const [overflowMap, setOverflowMap] = useState<Record<string, boolean>>({});
  const [showContentDrawer, setShowContentDrawer] = useState(false);
  const [showMobilePreview, setShowMobilePreview] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [saveErr, setSaveErr] = useState('');
  const [toast, setToast] = useState('');

  const pastRef = useRef<StudioDoc[]>([]);
  const futureRef = useRef<StudioDoc[]>([]);
  const lastCoalesceRef = useRef({ key: '', time: 0 });
  const clipboardRef = useRef<StudioEl[]>([]);
  const docRef = useRef(doc);
  docRef.current = doc;
  const pageIdxRef = useRef(pageIdx);
  pageIdxRef.current = pageIdx;
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;
  const importInputRef = useRef<HTMLInputElement>(null);

  const page = doc.pages[pageIdx] ?? doc.pages[0];

  // Ensure fonts used on active doc load cleanly, and clear fit cache when web fonts finish loading
  useEffect(() => {
    const fonts = new Set<string>();
    for (const p of doc.pages) {
      for (const el of p.elements) {
        if (el.font) fonts.add(el.font);
      }
    }
    ensureFontsForList(fonts);
  }, [doc.templateId, doc.pages]);

  useEffect(() => {
    const onFontsLoaded = () => clearFitCache();
    document.fonts?.addEventListener?.('loadingdone', onFontsLoaded);
    return () => document.fonts?.removeEventListener?.('loadingdone', onFontsLoaded);
  }, []);

  // Flush any pending idle save on tab close / hide
  useEffect(() => {
    const flush = () => flushPendingSave();
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('beforeunload', flush);
      window.removeEventListener('pagehide', flush);
    };
  }, []);

  // Mount print sheets ONLY during print (cuts live DOM nodes & React work in half!)
  useEffect(() => {
    const onBeforePrint = () => flushSync(() => setIsPrinting(true));
    const onAfterPrint = () => setIsPrinting(false);
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
    };
  }, []);

  const triggerPrint = useCallback(() => {
    flushSync(() => setIsPrinting(true));
    requestAnimationFrame(() => {
      window.print();
    });
  }, []);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? '' : cur));
    }, 2200);
  }, []);

  const commitDoc = useCallback((next: StudioDoc, coalesceKey = '') => {
    const t0 = performance.now();
    const now = Date.now();
    const shouldCoalesce =
      coalesceKey !== '' &&
      lastCoalesceRef.current.key === coalesceKey &&
      now - lastCoalesceRef.current.time < 900;

    if (!shouldCoalesce) {
      pastRef.current.push(docRef.current);
      if (pastRef.current.length > 80) pastRef.current.shift();
      futureRef.current = [];
    }
    lastCoalesceRef.current = { key: coalesceKey, time: now };

    const stamped: StudioDoc = { ...next, updatedAt: now };
    setDoc(stamped);
    scheduleSaveDoc(stamped, setSaveErr);
    recordInteractionCost(performance.now() - t0);
  }, []);

  const previewDoc = useCallback((next: StudioDoc) => {
    setDoc(next);
  }, []);

  const undo = useCallback(() => {
    const prev = pastRef.current.pop();
    if (!prev) return;
    futureRef.current.push(docRef.current);
    setDoc(prev);
    scheduleSaveDoc(prev, setSaveErr);
    setSelectedIds([]);
  }, []);

  const redo = useCallback(() => {
    const next = futureRef.current.pop();
    if (!next) return;
    pastRef.current.push(docRef.current);
    setDoc(next);
    scheduleSaveDoc(next, setSaveErr);
    setSelectedIds([]);
  }, []);

  const updateCurrentPageElements = useCallback(
    (nextEls: StudioEl[], commit: boolean, coalesceKey = '') => {
      const cur = docRef.current;
      const pIdx = pageIdxRef.current;
      const pages = cur.pages.map((p, idx) => (idx === pIdx ? { ...p, elements: nextEls } : p));
      const next = { ...cur, pages };
      if (commit) commitDoc(next, coalesceKey);
      else previewDoc(next);
    },
    [commitDoc, previewDoc],
  );

  const patchPage = useCallback(
    (patch: Partial<StudioPage>) => {
      const cur = docRef.current;
      const pIdx = pageIdxRef.current;
      const pages = cur.pages.map((p, idx) => (idx === pIdx ? { ...p, ...patch } : p));
      commitDoc({ ...cur, pages }, 'page');
    },
    [commitDoc],
  );

  const patchDoc = useCallback(
    (patch: Partial<StudioDoc>) => {
      commitDoc({ ...docRef.current, ...patch }, 'doc');
    },
    [commitDoc],
  );

  const patchSelectedEl = useCallback(
    (patch: Partial<StudioEl>, coalesceKey = '') => {
      const ids = selectedIdsRef.current;
      if (ids.length !== 1) return;
      const id = ids[0];
      const curPage = docRef.current.pages[pageIdxRef.current];
      const nextEls = curPage.elements.map((e) => (e.id === id ? { ...e, ...patch } : e));
      updateCurrentPageElements(nextEls, true, coalesceKey ? `${id}:${coalesceKey}` : '');
    },
    [updateCurrentPageElements],
  );

  const patchElementById = useCallback(
    (id: string, patch: Partial<StudioEl>) => {
      const curPage = docRef.current.pages[pageIdxRef.current];
      const nextEls = curPage.elements.map((e) => (e.id === id ? { ...e, ...patch } : e));
      updateCurrentPageElements(nextEls, true);
    },
    [updateCurrentPageElements],
  );

  const addElement = useCallback(
    (el: StudioEl) => {
      const curPage = docRef.current.pages[pageIdxRef.current];
      const offset = (curPage.elements.length % 6) * 3;
      const placed: StudioEl = {
        ...el,
        x: r1(Math.max(4, Math.min(SHEET_W - el.w - 4, SHEET_W / 2 - el.w / 2 + offset))),
        y: r1(Math.max(4, Math.min(SHEET_H - el.h - 4, SHEET_H / 2 - el.h / 2 + offset))),
      };
      updateCurrentPageElements([...curPage.elements, placed], true);
      setSelectedIds([placed.id]);
    },
    [updateCurrentPageElements],
  );

  const selectedEls = useMemo(
    () => page.elements.filter((e) => selectedIds.includes(e.id)),
    [page.elements, selectedIds],
  );

  const duplicateSelected = useCallback(
    (source?: StudioEl[]) => {
      const curPage = docRef.current.pages[pageIdxRef.current];
      const ids = selectedIdsRef.current;
      const list = source ?? curPage.elements.filter((e) => ids.includes(e.id));
      if (!list.length) return;
      const copies = list.map((e) => {
        const c = cloneWithNewIds(e);
        c.x = r1(Math.min(SHEET_W - c.w, c.x + 5));
        c.y = r1(Math.min(SHEET_H - c.h, c.y + 5));
        c.locked = false;
        return c;
      });
      updateCurrentPageElements([...curPage.elements, ...copies], true);
      setSelectedIds(copies.map((c) => c.id));
    },
    [updateCurrentPageElements],
  );

  const deleteSelected = useCallback(() => {
    const ids = selectedIdsRef.current;
    if (!ids.length) return;
    const curPage = docRef.current.pages[pageIdxRef.current];
    const next = curPage.elements.filter((e) => !ids.includes(e.id));
    updateCurrentPageElements(next, true);
    setSelectedIds([]);
  }, [updateCurrentPageElements]);

  const reorderSelected = useCallback(
    (dir: 'front' | 'forward' | 'backward' | 'back') => {
      const ids = selectedIdsRef.current;
      if (ids.length !== 1) return;
      const id = ids[0];
      const curPage = docRef.current.pages[pageIdxRef.current];
      const list = [...curPage.elements];
      const idx = list.findIndex((e) => e.id === id);
      if (idx < 0) return;
      const [item] = list.splice(idx, 1);
      const target =
        dir === 'front'
          ? list.length
          : dir === 'back'
            ? 0
            : dir === 'forward'
              ? Math.min(list.length, idx + 1)
              : Math.max(0, idx - 1);
      list.splice(target, 0, item);
      updateCurrentPageElements(list, true);
    },
    [updateCurrentPageElements],
  );

  const reorderLayerById = useCallback(
    (id: string, dir: 'up' | 'down') => {
      const curPage = docRef.current.pages[pageIdxRef.current];
      const list = [...curPage.elements];
      const idx = list.findIndex((e) => e.id === id);
      if (idx < 0) return;
      const nextIdx = dir === 'up' ? Math.min(list.length - 1, idx + 1) : Math.max(0, idx - 1);
      if (nextIdx === idx) return;
      const [item] = list.splice(idx, 1);
      list.splice(nextIdx, 0, item);
      updateCurrentPageElements(list, true);
    },
    [updateCurrentPageElements],
  );

  const groupSelected = useCallback(() => {
    const curPage = docRef.current.pages[pageIdxRef.current];
    const ids = selectedIdsRef.current;
    const items = curPage.elements.filter((e) => ids.includes(e.id) && !e.locked);
    if (items.length < 2) return;
    const minX = Math.min(...items.map((e) => e.x));
    const minY = Math.min(...items.map((e) => e.y));
    const maxX = Math.max(...items.map((e) => e.x + e.w));
    const maxY = Math.max(...items.map((e) => e.y + e.h));
    const groupEl = createEl('group', {
      name: `그룹 (${items.length})`,
      x: r1(minX),
      y: r1(minY),
      w: r1(maxX - minX),
      h: r1(maxY - minY),
      children: items.map((e) => ({
        ...e,
        x: r1(e.x - minX),
        y: r1(e.y - minY),
      })),
    });
    const itemIds = items.map((e) => e.id);
    const remaining = curPage.elements.filter((e) => !itemIds.includes(e.id));
    updateCurrentPageElements([...remaining, groupEl], true);
    setSelectedIds([groupEl.id]);
  }, [updateCurrentPageElements]);

  const ungroupSelected = useCallback(() => {
    const curPage = docRef.current.pages[pageIdxRef.current];
    const ids = selectedIdsRef.current;
    if (ids.length !== 1) return;
    const grp = curPage.elements.find((e) => e.id === ids[0]);
    if (!grp || grp.type !== 'group') return;
    const children = (grp.children ?? []).map((c) => ({
      ...c,
      x: r1(c.x + grp.x),
      y: r1(c.y + grp.y),
    }));
    const idx = curPage.elements.findIndex((e) => e.id === grp.id);
    const next = [...curPage.elements];
    next.splice(idx, 1, ...children);
    updateCurrentPageElements(next, true);
    setSelectedIds(children.map((c) => c.id));
  }, [updateCurrentPageElements]);

  const alignSelected = useCallback(
    (how: 'l' | 'c' | 'r' | 't' | 'm' | 'b') => {
      const curPage = docRef.current.pages[pageIdxRef.current];
      const ids = selectedIdsRef.current;
      const items = curPage.elements.filter((e) => ids.includes(e.id) && !e.locked);
      if (!items.length) return;
      const bound =
        items.length > 1
          ? {
              x: Math.min(...items.map((e) => e.x)),
              y: Math.min(...items.map((e) => e.y)),
              w: Math.max(...items.map((e) => e.x + e.w)) - Math.min(...items.map((e) => e.x)),
              h: Math.max(...items.map((e) => e.y + e.h)) - Math.min(...items.map((e) => e.y)),
            }
          : { x: 0, y: 0, w: SHEET_W, h: SHEET_H };

      const idSet = new Set(items.map((e) => e.id));
      const next = curPage.elements.map((e) => {
        if (!idSet.has(e.id)) return e;
        let { x, y } = e;
        if (how === 'l') x = bound.x;
        if (how === 'c') x = bound.x + (bound.w - e.w) / 2;
        if (how === 'r') x = bound.x + bound.w - e.w;
        if (how === 't') y = bound.y;
        if (how === 'm') y = bound.y + (bound.h - e.h) / 2;
        if (how === 'b') y = bound.y + bound.h - e.h;
        return { ...e, x: r1(x), y: r1(y) };
      });
      updateCurrentPageElements(next, true);
    },
    [updateCurrentPageElements],
  );

  const distributeSelected = useCallback(
    (axis: 'x' | 'y') => {
      const curPage = docRef.current.pages[pageIdxRef.current];
      const ids = selectedIdsRef.current;
      const items = curPage.elements.filter((e) => ids.includes(e.id) && !e.locked);
      if (items.length < 3) return;
      const dim = axis === 'x' ? 'w' : 'h';
      const sorted = [...items].sort((a, b) => a[axis] - b[axis]);
      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      const span = last[axis] + last[dim] - first[axis];
      const sum = sorted.reduce((acc, item) => acc + item[dim], 0);
      const gap = (span - sum) / (sorted.length - 1);
      const positions: Record<string, number> = {};
      let cursor = first[axis];
      for (const item of sorted) {
        positions[item.id] = r1(cursor);
        cursor += item[dim] + gap;
      }
      const next = curPage.elements.map((e) =>
        positions[e.id] !== undefined ? { ...e, [axis]: positions[e.id] } : e,
      );
      updateCurrentPageElements(next, true);
    },
    [updateCurrentPageElements],
  );

  const toggleLockSelected = useCallback(() => {
    const curPage = docRef.current.pages[pageIdxRef.current];
    const ids = selectedIdsRef.current;
    const items = curPage.elements.filter((e) => ids.includes(e.id));
    if (!items.length) return;
    const allLocked = items.every((e) => e.locked);
    const idSet = new Set(ids);
    const next = curPage.elements.map((e) => (idSet.has(e.id) ? { ...e, locked: !allLocked } : e));
    updateCurrentPageElements(next, true);
  }, [updateCurrentPageElements]);

  const applyTemplate = useCallback(
    (templateId: string) => {
      const tpl = TEMPLATES.find((t) => t.id === templateId);
      if (!tpl) return;
      const built = tpl.build(docRef.current.data);
      commitDoc({
        ...docRef.current,
        templateId: tpl.id,
        palette: built.palette,
        pages: built.pages,
      });
      setSelectedIds([]);
      setOverflowMap({});
      notify(`"${tpl.name}" 템플릿을 적용했습니다.`);
    },
    [commitDoc, notify],
  );

  const updateBulletinData = useCallback(
    (nextData: BulletinData) => {
      commitDoc({ ...docRef.current, data: nextData }, 'bulletin-data');
    },
    [commitDoc],
  );

  const addUploadAsset = useCallback(
    (asset: UploadedAsset) => {
      commitDoc({ ...docRef.current, uploads: [asset, ...docRef.current.uploads] });
    },
    [commitDoc],
  );

  const removeUploadAsset = useCallback(
    (id: string) => {
      commitDoc({
        ...docRef.current,
        uploads: docRef.current.uploads.filter((a) => a.id !== id),
      });
    },
    [commitDoc],
  );

  const handleSetPageBgImage = useCallback(
    (src: string) => {
      patchPage({ bgImage: src, bgImageOpacity: 0.25 });
      notify('페이지 배경 이미지로 적용했습니다.');
    },
    [patchPage, notify],
  );

  const handleOpenContentDrawer = useCallback(() => setShowContentDrawer(true), []);

  const handleCopy = useCallback(() => {
    const curPage = docRef.current.pages[pageIdxRef.current];
    const ids = selectedIdsRef.current;
    const items = curPage.elements.filter((e) => ids.includes(e.id));
    if (items.length) {
      clipboardRef.current = items.map((x) => structuredClone(x));
      notify(`${items.length}개 요소 복사됨`);
    }
  }, [notify]);

  const handlePaste = useCallback(() => {
    if (clipboardRef.current.length) duplicateSelected(clipboardRef.current);
  }, [duplicateSelected]);

  const handleSwitchPage = useCallback((idx: number) => {
    const t0 = performance.now();
    setPageIdx(idx);
    setSelectedIds([]);
    requestAnimationFrame(() => recordInteractionCost(performance.now() - t0));
  }, []);

  const exportProjectJson = () => {
    const blob = new Blob([JSON.stringify(docRef.current, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${docRef.current.data.date || 'bulletin'}-studio.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('프로젝트 JSON 파일을 저장했습니다.');
  };

  const importProjectJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed?.version === 1 && Array.isArray(parsed.pages) && parsed.data) {
        commitDoc(parsed as StudioDoc);
        setPageIdx(0);
        setSelectedIds([]);
        notify('프로젝트를 불러왔습니다.');
      } else {
        notify('올바른 주보 스튜디오 파일이 아닙니다.');
      }
    } catch {
      notify('파일을 읽는 중 오류가 발생했습니다.');
    }
  };

  const onOverflow = useCallback((id: string, over: boolean) => {
    setOverflowMap((prev) => (prev[id] === over ? prev : { ...prev, [id]: over }));
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select')) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && key === 'd') {
        e.preventDefault();
        duplicateSelected();
        return;
      }
      if (mod && key === 'c') {
        handleCopy();
        return;
      }
      if (mod && key === 'v') {
        if (clipboardRef.current.length) {
          e.preventDefault();
          handlePaste();
        }
        return;
      }
      if (mod && key === 'a') {
        e.preventDefault();
        const curPage = docRef.current.pages[pageIdxRef.current];
        setSelectedIds(curPage.elements.filter((x) => !x.locked && !x.hidden).map((x) => x.id));
        return;
      }
      if (mod && key === 'g') {
        e.preventDefault();
        if (e.shiftKey) ungroupSelected();
        else groupSelected();
        return;
      }
      if (mod && (key === '=' || key === '+')) {
        e.preventDefault();
        setZoom((z) => Math.min(3.5, (z ?? 0.75) * 1.2));
        return;
      }
      if (mod && key === '-') {
        e.preventDefault();
        setZoom((z) => Math.max(0.25, (z ?? 0.75) / 1.2));
        return;
      }
      if (mod && key === '0') {
        e.preventDefault();
        setZoom(null);
        return;
      }
      if (e.key === 'Escape') {
        setSelectedIds([]);
        setShowContentDrawer(false);
        setShowMobilePreview(false);
        return;
      }
      const ids = selectedIdsRef.current;
      if (!ids.length) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelected();
        return;
      }

      const step = e.shiftKey ? 5 : 0.5;
      const moveMap: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      if (moveMap[e.key]) {
        e.preventDefault();
        const [dx, dy] = moveMap[e.key];
        const idSet = new Set(ids);
        const curPage = docRef.current.pages[pageIdxRef.current];
        const next = curPage.elements.map((el) =>
          idSet.has(el.id) && !el.locked ? { ...el, x: r1(el.x + dx), y: r1(el.y + dy) } : el,
        );
        updateCurrentPageElements(next, true, 'nudge');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    undo,
    redo,
    duplicateSelected,
    deleteSelected,
    groupSelected,
    ungroupSelected,
    handleCopy,
    handlePaste,
    updateCurrentPageElements,
  ]);

  return (
    <>
      <div className="studio-app no-print">
        <header className="studio-topbar">
          <div className="tb-left">
            <div className="tb-brand">
              <span className="tb-logo">A</span>
              <h1>주보 스튜디오</h1>
            </div>
            <div className="tb-sep" />
            <input
              className="tb-title-input"
              value={doc.title}
              onChange={(e) => patchDoc({ title: e.target.value })}
              aria-label="문서 제목"
            />
            <div className="tb-undo">
              <button type="button" onClick={undo} disabled={!pastRef.current.length} title="실행 취소 (Ctrl+Z)">
                <UiIcon.Undo />
              </button>
              <button type="button" onClick={redo} disabled={!futureRef.current.length} title="다시 실행 (Ctrl+Shift+Z)">
                <UiIcon.Redo />
              </button>
            </div>
          </div>

          <div className="tb-center">
            <button
              type="button"
              className={`tb-toggle${showFolds ? ' active' : ''}`}
              onClick={() => setShowFolds((v) => !v)}
            >
              접는 선
            </button>
            <button
              type="button"
              className={`tb-toggle${showSafe ? ' active' : ''}`}
              onClick={() => setShowSafe((v) => !v)}
            >
              인쇄 안전선
            </button>
            <button
              type="button"
              className={`tb-toggle${showGrid ? ' active' : ''}`}
              onClick={() => setShowGrid((v) => !v)}
            >
              5mm 격자
            </button>
          </div>

          <div className="tb-right">
            <button type="button" className="tb-btn soft" onClick={handleOpenContentDrawer}>
              <UiIcon.EditDoc />
              <span>주보 내용 입력</span>
            </button>
            <button type="button" className="tb-btn" onClick={() => setShowMobilePreview(true)}>
              <UiIcon.Phone />
              <span>모바일</span>
            </button>
            <button type="button" className="tb-btn" onClick={exportProjectJson} title="JSON 파일로 백업">
              <UiIcon.Download />
              <span>저장</span>
            </button>
            <button
              type="button"
              className="tb-btn"
              onClick={() => importInputRef.current?.click()}
              title="JSON 파일 불러오기"
            >
              불러오기
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importProjectJson(f);
                e.target.value = '';
              }}
            />
            <button type="button" className="tb-btn primary" onClick={triggerPrint}>
              <UiIcon.Print />
              <span>A4 인쇄</span>
            </button>
          </div>
        </header>

        {saveErr && <div className="global-warn">{saveErr}</div>}

        <div className="studio-main">
          <LeftStudioPanel
            tab={leftTab}
            onTabChange={setLeftTab}
            doc={doc}
            page={page}
            selectedIds={selectedIds}
            overflowMap={overflowMap}
            onApplyTemplate={applyTemplate}
            onAddElement={addElement}
            onUploadAsset={addUploadAsset}
            onRemoveAsset={removeUploadAsset}
            onSetPageBgImage={handleSetPageBgImage}
            onSelect={setSelectedIds}
            onPatchElement={patchElementById}
            onReorderLayer={reorderLayerById}
            onOpenContentDrawer={handleOpenContentDrawer}
          />

          <StudioCanvas
            doc={doc}
            page={page}
            pageIdx={pageIdx}
            selectedIds={selectedIds}
            onSelect={setSelectedIds}
            onChangeElements={updateCurrentPageElements}
            onDuplicate={duplicateSelected}
            onDelete={deleteSelected}
            onOrder={reorderSelected}
            onGroup={groupSelected}
            onUngroup={ungroupSelected}
            onCopy={handleCopy}
            onPaste={handlePaste}
            onToggleLock={toggleLockSelected}
            onSwitchPage={handleSwitchPage}
            showFolds={showFolds}
            showSafe={showSafe}
            showGrid={showGrid}
            zoom={zoom}
            onZoomChange={setZoom}
            overflowMap={overflowMap}
            onOverflow={onOverflow}
          />

          <RightInspector
            doc={doc}
            page={page}
            selectedEls={selectedEls}
            onPatchEl={patchSelectedEl}
            onPatchPage={patchPage}
            onPatchDoc={patchDoc}
            onAlign={alignSelected}
            onDistribute={distributeSelected}
            onGroup={groupSelected}
            onUngroup={ungroupSelected}
            onDuplicate={duplicateSelected}
            onDelete={deleteSelected}
            onOrder={reorderSelected}
            onOpenContentDrawer={handleOpenContentDrawer}
          />
        </div>

        {showContentDrawer && (
          <ContentDrawer
            data={doc.data}
            onChange={updateBulletinData}
            onClose={() => setShowContentDrawer(false)}
          />
        )}

        {showMobilePreview && (
          <MobilePreviewModal doc={doc} onClose={() => setShowMobilePreview(false)} />
        )}

        {toast && <div className="studio-toast">{toast}</div>}
      </div>

      {/* Print-only exact A4 sheets: mounted ONLY while printing so runtime DOM stays minimal */}
      {isPrinting && (
        <div className="print-only-sheets">
          {doc.pages.map((p, idx) => (
            <div key={p.id} className="print-sheet" style={{ background: p.bg }}>
              {p.bgImage && (
                <div
                  className="sheet-bg-img"
                  style={{ backgroundImage: `url(${p.bgImage})`, opacity: p.bgImageOpacity ?? 0.25 }}
                />
              )}
              <div
                className="print-sheet-inner"
                style={
                  idx === 1 && (doc.backOffsetX || doc.backOffsetY)
                    ? { transform: `translate(${doc.backOffsetX}mm, ${doc.backOffsetY}mm)` }
                    : undefined
                }
              >
                {p.elements.map((el) => (
                  <ElementNode key={el.id} el={el} data={doc.data} interactive={false} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
