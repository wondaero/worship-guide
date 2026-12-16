import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Session } from '@supabase/supabase-js';
import { UiIcon } from './icons';
import { getStorageSummary, isRenderableImage } from './idb';
import { clearFitCache, ensureFontsForList, recordInteractionCost } from './perf';
import { buildShareUrl, useAppRoute } from './router';
import {
  buildNextWeeklyBulletin,
  cloneWithNewIds,
  composeBulletinData,
  createDesignSnapshot,
  createEl,
  extractChurchInfo,
  extractWeeklyBulletin,
  flushPendingSave,
  getStoredDocJsonBytes,
  loadDoc,
  loadDocAsync,
  lockPublishedBulletinsDesign,
  normalizeStudioDoc,
  r1,
  scheduleSaveDoc,
  setStorageUsageListener,
  SHEET_H,
  SHEET_W,
  sortBulletinsDesc,
  uid,
} from './store';
import {
  fetchAdminDocFromCloud,
  getAdminSession,
  isSupabaseConfigured,
  signOutAdmin,
  subscribeAuth,
  syncAdminDocToCloud,
} from './supabase';
import { createBlankPages, createInitialDoc, swapSeasonPalette, TEMPLATES } from './templates';
import type {
  BulletinData,
  BulletinStatus,
  ChurchInfoData,
  FitStatus,
  RotationGroup,
  SavedTemplate,
  StudioDoc,
  StudioEl,
  StudioPage,
  UploadedAsset,
} from './types';
import { formatSlugFromDate, renameRotationVarInDoc, snapshotRotationVars } from './vars';
import { ElementNode } from './components/ElementNode';
import { LeftStudioPanel, type LeftTab } from './components/LeftStudioPanel';
import { RightInspector } from './components/RightInspector';
import { StudioCanvas } from './components/StudioCanvas';
import { WeeklyQuickEditor, type WeeklyTab } from './components/WeeklyQuickEditor';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { DataManagementPage } from './pages/DataManagementPage';
import { DesignHubPage } from './pages/DesignHubPage';
import { PrintPage } from './pages/PrintPage';
import { PublicViewerPage } from './pages/PublicViewerPage';

type StudioMode = 'design' | 'weekly';
type MobilePane = 'panel' | 'canvas' | 'inspector';

const DESIGN_AUTOSAVE_KEY = 'antigravity.designAutoSave';
const DESIGN_SEASONS = ['일반주일', '봄·부활절', '여름·수련회', '가을·추수감사', '겨울·성탄절', '신년·송구영신', '특별집회'] as const;

interface DesignDraft {
  sourceKind: 'existing' | 'blank' | 'template';
  editingDesignId?: string;
  name: string;
  season: string;
  baseTemplateId?: string;
  baseTemplateName?: string;
  templateId: string;
  palette: string[];
  pages: StudioPage[];
  dirty: boolean;
}

interface SaveDesignModalState {
  mode: 'save-as' | 'save-new';
  name: string;
  season: string;
  applyToActive: boolean;
  afterLeave?: () => void;
}

type PendingTemplateConfirm =
  | { kind: 'builtin'; id: string; name: string }
  | { kind: 'custom'; id: string; name: string };

interface ToastState {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface PendingNextWeekConfirm {
  date: string;
  issue: string;
  changes: Array<{ title: string; from: string; to: string }>;
}

interface PendingDeleteBulletinConfirm {
  id: string;
  date: string;
  issue: string;
  isLatest: boolean;
  prevDate?: string;
  prevIssue?: string;
}

/** 최신 주보를 잘못 만들어 삭제할 때 Auto 로테이션 커서를 이전 주보 기준으로 원복 */
function restoreRotationsForBulletin(
  rotations: RotationGroup[],
  prevVars: Record<string, string>,
): RotationGroup[] {
  return rotations.map((g) => {
    if (!g.auto || g.members.length === 0) return g;
    const prevName = prevVars[g.title];
    if (prevName) {
      const found = g.members.indexOf(prevName);
      if (found >= 0) return { ...g, activeIndex: found };
    }
    const len = g.members.length;
    const prevIdx = (g.activeIndex - 1 + len) % len;
    return { ...g, activeIndex: prevIdx };
  });
}

/** Keep church, active bulletin (with slug/status/designId/vars preserved), and projected data cleanly in sync */
function syncDocData(doc: StudioDoc, nextData: BulletinData): StudioDoc {
  const church = extractChurchInfo(nextData);
  const now = Date.now();
  const activeId = doc.activeBulletinId || doc.bulletins[0]?.id || 'b-1';
  const prevBulletin = doc.bulletins.find((b) => b.id === activeId);
  const otherSlugs = doc.bulletins.filter((b) => b.id !== activeId).map((b) => b.slug);
  // Draft bulletins auto-update slug when date changes; published bulletins keep stable URL slug
  const nextSlug =
    prevBulletin && prevBulletin.status === 'published'
      ? prevBulletin.slug
      : prevBulletin && prevBulletin.date === nextData.date
        ? prevBulletin.slug
        : formatSlugFromDate(nextData.date, otherSlugs);

  const updatedBulletin = extractWeeklyBulletin(nextData, activeId, now, {
    slug: nextSlug,
    status: prevBulletin?.status ?? 'published',
    designId: prevBulletin?.designId ?? 'active',
    vars: prevBulletin?.vars ?? nextData.vars ?? snapshotRotationVars(doc.rotations),
    publishedAt: prevBulletin?.publishedAt,
  });
  const exists = doc.bulletins.some((b) => b.id === activeId);
  const bulletins = exists
    ? doc.bulletins.map((b) => (b.id === activeId ? updatedBulletin : b))
    : [updatedBulletin, ...doc.bulletins];
  return {
    ...doc,
    church,
    bulletins,
    activeBulletinId: activeId,
    data: composeBulletinData(church, updatedBulletin),
    title: `${updatedBulletin.date} 주일예배 주보`,
  };
}

export default function App() {
  const [route, navigate] = useAppRoute();
  const [doc, setDoc] = useState<StudioDoc>(() => loadDoc() ?? createInitialDoc('olive-classic'));
  const [adminSession, setAdminSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [cloudStatus, setCloudStatus] = useState<'local' | 'syncing' | 'synced' | 'error'>(
    isSupabaseConfigured ? 'syncing' : 'local',
  );
  const [cloudConflict, setCloudConflict] = useState<{ serverUpdatedAt: number } | null>(null);
  const [mobilePane, setMobilePane] = useState<MobilePane>('panel');
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [weeklyTab, setWeeklyTab] = useState<WeeklyTab>('basic');
  const [pageIdx, setPageIdx] = useState(0);
  const [leftTab, setLeftTab] = useState<LeftTab>('elements');
  const [designView, setDesignView] = useState<'hub' | 'editor'>('hub');
  const [designDraft, setDesignDraft] = useState<DesignDraft | null>(null);
  const [designAutoSave, setDesignAutoSave] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DESIGN_AUTOSAVE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [saveDesignModal, setSaveDesignModal] = useState<SaveDesignModalState | null>(null);
  const [pendingLeaveAction, setPendingLeaveAction] = useState<(() => void) | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showFolds, setShowFolds] = useState(true);
  const [showSafe, setShowSafe] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [zoom, setZoom] = useState<number | null>(null);
  const [fitMap, setFitMap] = useState<Record<string, FitStatus>>({});
  const [pendingTemplate, setPendingTemplate] = useState<PendingTemplateConfirm | null>(null);
  const [pendingNextWeek, setPendingNextWeek] = useState<PendingNextWeekConfirm | null>(null);
  const [pendingDeleteBulletin, setPendingDeleteBulletin] = useState<PendingDeleteBulletinConfirm | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [printOverride, setPrintOverride] = useState<{
    pages: StudioDoc['pages'];
    offset?: { x: number; y: number };
  } | null>(null);
  const [storageLabel, setStorageLabel] = useState('저장됨');
  const [saveErr, setSaveErr] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);

  const isDesignEditor = route.page === 'design' && designView === 'editor' && designDraft !== null;
  const isDesignHub = route.page === 'design' && !isDesignEditor;
  const mode: StudioMode = isDesignEditor ? 'design' : 'weekly';

  const pastRef = useRef<StudioDoc[]>([]);
  const futureRef = useRef<StudioDoc[]>([]);
  const lastCoalesceRef = useRef({ key: '', time: 0 });
  const draftPastRef = useRef<DesignDraft[]>([]);
  const draftFutureRef = useRef<DesignDraft[]>([]);
  const draftCoalesceRef = useRef({ key: '', time: 0 });
  const designAutoSaveTimerRef = useRef<number | null>(null);
  const cloudSyncTimerRef = useRef<number | null>(null);
  const cloudBaselineMsRef = useRef<number>(0);
  const cloudConflictRef = useRef(false);
  cloudConflictRef.current = cloudConflict !== null;
  const toastTimerRef = useRef<number | null>(null);
  const clipboardRef = useRef<StudioEl[]>([]);
  const docRef = useRef(doc);
  docRef.current = doc;
  const designDraftRef = useRef(designDraft);
  designDraftRef.current = designDraft;
  const isDesignEditorRef = useRef(isDesignEditor);
  isDesignEditorRef.current = isDesignEditor;
  const pageIdxRef = useRef(pageIdx);
  pageIdxRef.current = pageIdx;
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const adminSessionRef = useRef(adminSession);
  adminSessionRef.current = adminSession;
  const importInputRef = useRef<HTMLInputElement>(null);

  const canvasDoc = useMemo<StudioDoc>(
    () =>
      isDesignEditor && designDraft
        ? {
            ...doc,
            pages: designDraft.pages,
            palette: designDraft.palette,
            templateId: designDraft.templateId,
          }
        : doc,
    [doc, isDesignEditor, designDraft],
  );

  const page = canvasDoc.pages[pageIdx] ?? canvasDoc.pages[0];
  const sortedBulletins = useMemo(() => sortBulletinsDesc(doc.bulletins), [doc.bulletins]);
  const activeBulletin = useMemo(
    () => doc.bulletins.find((b) => b.id === doc.activeBulletinId) ?? sortedBulletins[0],
    [doc.bulletins, doc.activeBulletinId, sortedBulletins],
  );

  // Supabase Auth session bootstrap
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let alive = true;
    getAdminSession().then((sess) => {
      if (!alive) return;
      setAdminSession(sess);
      setAuthReady(true);
    });
    const unsub = subscribeAuth((sess) => {
      if (!alive) return;
      setAdminSession(sess);
      setAuthReady(true);
    });
    return () => {
      alive = false;
      unsub();
    };
  }, []);

  // Load cloud doc once admin is signed in (auto-seeds ONLY on confirmed empty DB, never on read errors!)
  const cloudHydratedRef = useRef(false);

  useEffect(() => {
    if (!isSupabaseConfigured || !adminSession) {
      cloudHydratedRef.current = false;
      cloudBaselineMsRef.current = 0;
      setCloudConflict(null);
      return;
    }
    let alive = true;
    cloudHydratedRef.current = false;
    setCloudStatus('syncing');
    fetchAdminDocFromCloud(docRef.current).then(async (res) => {
      if (!alive) return;
      if (res.status === 'ok') {
        cloudHydratedRef.current = true;
        cloudBaselineMsRef.current = res.serverUpdatedAt;
        setCloudConflict(null);
        docRef.current = res.doc;
        setDoc(res.doc);
        scheduleSaveDoc(res.doc, setSaveErr);
        setCloudStatus('synced');
        setSaveErr((cur) => (cur.startsWith('클라우드') || cur.startsWith('초기 클라우드') ? '' : cur));
        return;
      }
      if (res.status === 'error') {
        // Keep cloudHydratedRef = false so subsequent local edits cannot overwrite unreachable cloud data
        setCloudStatus('error');
        setSaveErr(`클라우드 불러오기 오류 (덮어쓰기 방지를 위해 동기화 중지): ${res.error}`);
        return;
      }
      // Confirmed empty DB (0 rows, 0 query errors): seed initial doc once
      const seeded = await syncAdminDocToCloud(docRef.current, { force: true });
      if (!alive) return;
      if (seeded.ok) {
        cloudHydratedRef.current = true;
        cloudBaselineMsRef.current = seeded.serverUpdatedAt ?? Date.now();
        if (seeded.offloadedDoc) {
          docRef.current = seeded.offloadedDoc;
          setDoc(seeded.offloadedDoc);
          scheduleSaveDoc(seeded.offloadedDoc, setSaveErr);
        }
        setCloudStatus('synced');
      } else {
        setCloudStatus('error');
        if (seeded.error) setSaveErr(`초기 클라우드 시드 오류: ${seeded.error}`);
      }
    });
    return () => {
      alive = false;
    };
  }, [adminSession]);

  // Hydrate separated image blobs & full state from IndexedDB on mount
  useEffect(() => {
    let alive = true;
    setStorageUsageListener((info) => {
      if (alive) setStorageLabel(info.label);
    });
    loadDocAsync().then((loaded) => {
      if (!alive) return;
      if (
        !cloudHydratedRef.current &&
        loaded &&
        (loaded.updatedAt || 0) >= (docRef.current.updatedAt || 0)
      ) {
        docRef.current = loaded;
        setDoc(loaded);
      }
      const storedBytes = getStoredDocJsonBytes() || JSON.stringify(docRef.current.bulletins).length + 8192;
      void getStorageSummary(storedBytes).then((info) => {
        if (alive) setStorageLabel(info.label);
      });
    });
    return () => {
      alive = false;
      setStorageUsageListener(null);
    };
  }, []);

  useEffect(() => {
    const fonts = new Set<string>();
    for (const p of canvasDoc.pages) {
      for (const el of p.elements) {
        if (el.font) fonts.add(el.font);
      }
    }
    ensureFontsForList(fonts);
  }, [canvasDoc.templateId, canvasDoc.pages]);

  useEffect(() => {
    const onFontsLoaded = () => clearFitCache();
    document.fonts?.addEventListener?.('loadingdone', onFontsLoaded);
    return () => document.fonts?.removeEventListener?.('loadingdone', onFontsLoaded);
  }, []);

  const notify = useCallback((msg: string, action?: { label: string; onAction: () => void }) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToast({ message: msg, actionLabel: action?.label, onAction: action?.onAction });
    toastTimerRef.current = window.setTimeout(
      () => {
        toastTimerRef.current = null;
        setToast(null);
      },
      action ? 6500 : 2400,
    );
  }, []);

  const reloadFromCloud = useCallback(async () => {
    if (!isSupabaseConfigured || !adminSessionRef.current) return;
    if (cloudSyncTimerRef.current !== null) {
      window.clearTimeout(cloudSyncTimerRef.current);
      cloudSyncTimerRef.current = null;
    }
    setCloudStatus('syncing');
    const res = await fetchAdminDocFromCloud(docRef.current);
    if (res.status === 'ok') {
      cloudHydratedRef.current = true;
      cloudBaselineMsRef.current = res.serverUpdatedAt;
      setCloudConflict(null);
      docRef.current = res.doc;
      setDoc(res.doc);
      scheduleSaveDoc(res.doc, setSaveErr);
      setCloudStatus('synced');
      setSaveErr((cur) => (cur.startsWith('클라우드') ? '' : cur));
      notify('서버의 최신 주보 데이터를 불러왔습니다.');
      return;
    }
    if (res.status === 'empty') {
      cloudHydratedRef.current = true;
      cloudBaselineMsRef.current = res.serverUpdatedAt;
      setCloudConflict(null);
      setCloudStatus('synced');
      notify('서버에 아직 저장된 주보가 없습니다.');
      return;
    }
    setCloudStatus('error');
    setSaveErr(`클라우드 새로고침 오류: ${res.error}`);
  }, [notify]);

  const runCloudSyncNow = useCallback((target: StudioDoc, force = false) => {
    if (!isSupabaseConfigured || !adminSessionRef.current || !cloudHydratedRef.current) return;
    if (!force && cloudConflictRef.current) return;
    setCloudStatus('syncing');
    void syncAdminDocToCloud(target, { expectedServerMs: cloudBaselineMsRef.current, force }).then((res) => {
      if (res.conflict) {
        setCloudStatus('error');
        setCloudConflict({ serverUpdatedAt: res.serverUpdatedAt || Date.now() });
        setSaveErr('다른 기기에서 더 최신 주보가 저장되어 자동 동기화를 중단했습니다.');
        return;
      }
      setCloudStatus(res.ok ? 'synced' : 'error');
      if (res.ok) {
        if (res.serverUpdatedAt) cloudBaselineMsRef.current = res.serverUpdatedAt;
        setCloudConflict(null);
        setSaveErr((cur) => (cur.startsWith('클라우드') || cur.startsWith('다른 기기') ? '' : cur));
        if (res.offloadedDoc && docRef.current.updatedAt === target.updatedAt) {
          docRef.current = res.offloadedDoc;
          setDoc(res.offloadedDoc);
          scheduleSaveDoc(res.offloadedDoc, setSaveErr);
        }
      } else if (res.error) {
        setSaveErr(`클라우드 동기화 오류: ${res.error}`);
      }
    });
  }, []);

  // Guarantee immediate local + cloud save before closing tab or switching away (pagehide + visibilitychange + beforeunload)
  useEffect(() => {
    const flushAll = () => {
      flushPendingSave();
      if (cloudSyncTimerRef.current !== null) {
        window.clearTimeout(cloudSyncTimerRef.current);
        cloudSyncTimerRef.current = null;
        if (!cloudConflictRef.current) runCloudSyncNow(docRef.current);
      }
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') flushAll();
    };
    window.addEventListener('beforeunload', flushAll);
    window.addEventListener('pagehide', flushAll);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      flushAll();
      window.removeEventListener('beforeunload', flushAll);
      window.removeEventListener('pagehide', flushAll);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [runCloudSyncNow]);

  useEffect(() => {
    const onBeforePrint = () => flushSync(() => setIsPrinting(true));
    const onAfterPrint = () => {
      setIsPrinting(false);
      setPrintOverride(null);
    };
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
    };
  }, []);

  const triggerPrint = useCallback((overridePages?: StudioDoc['pages'], offset?: { x: number; y: number }) => {
    const pagesToPrint = overridePages ?? docRef.current.pages;
    const printFonts = new Set<string>();
    for (const p of pagesToPrint) {
      for (const el of p.elements) {
        if (el.font) printFonts.add(el.font);
      }
    }
    ensureFontsForList(printFonts);

    flushSync(() => {
      setPrintOverride(overridePages ? { pages: overridePages, offset } : null);
      setIsPrinting(true);
    });

    const fontsReady = document.fonts?.ready ?? Promise.resolve();
    const timeout = new Promise<void>((resolve) => window.setTimeout(resolve, 1200));
    void Promise.race([fontsReady, timeout]).then(() => {
      requestAnimationFrame(() => {
        window.print();
      });
    });
  }, []);

  const scheduleCloudSync = useCallback(
    (next: StudioDoc) => {
      if (!isSupabaseConfigured || !adminSessionRef.current || !cloudHydratedRef.current) return;
      if (cloudConflictRef.current) return;
      if (cloudSyncTimerRef.current !== null) window.clearTimeout(cloudSyncTimerRef.current);
      setCloudStatus('syncing');
      cloudSyncTimerRef.current = window.setTimeout(() => {
        cloudSyncTimerRef.current = null;
        runCloudSyncNow(next);
      }, 900);
    },
    [runCloudSyncNow],
  );

  const commitDoc = useCallback(
    (next: StudioDoc, coalesceKey = '') => {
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
      docRef.current = stamped;
      setDoc(stamped);
      scheduleSaveDoc(stamped, setSaveErr);
      scheduleCloudSync(stamped);
      recordInteractionCost(performance.now() - t0);
    },
    [scheduleCloudSync],
  );

  const previewDoc = useCallback((next: StudioDoc) => {
    docRef.current = next;
    setDoc(next);
  }, []);

  const getActivePages = useCallback(
    () => (isDesignEditorRef.current && designDraftRef.current ? designDraftRef.current.pages : docRef.current.pages),
    [],
  );

  const commitDraft = useCallback((next: DesignDraft, coalesceKey = '') => {
    const prev = designDraftRef.current;
    const now = Date.now();
    const shouldCoalesce =
      coalesceKey !== '' &&
      draftCoalesceRef.current.key === coalesceKey &&
      now - draftCoalesceRef.current.time < 900;

    if (prev && !shouldCoalesce) {
      draftPastRef.current.push(prev);
      if (draftPastRef.current.length > 80) draftPastRef.current.shift();
      draftFutureRef.current = [];
    }
    draftCoalesceRef.current = { key: coalesceKey, time: now };
    const marked: DesignDraft = { ...next, dirty: true };
    designDraftRef.current = marked;
    setDesignDraft(marked);
  }, []);

  const previewDraft = useCallback((next: DesignDraft) => {
    designDraftRef.current = next;
    setDesignDraft(next);
  }, []);

  const undo = useCallback(() => {
    if (isDesignEditorRef.current && designDraftRef.current) {
      const prev = draftPastRef.current.pop();
      if (!prev) return;
      draftFutureRef.current.push(designDraftRef.current);
      const nextDraft: DesignDraft = { ...prev, dirty: true };
      designDraftRef.current = nextDraft;
      setDesignDraft(nextDraft);
      setSelectedIds([]);
      return;
    }
    const prev = pastRef.current.pop();
    if (!prev) return;
    futureRef.current.push(docRef.current);
    const stamped: StudioDoc = { ...prev, updatedAt: Date.now() };
    docRef.current = stamped;
    setDoc(stamped);
    scheduleSaveDoc(stamped, setSaveErr);
    scheduleCloudSync(stamped);
    setSelectedIds([]);
  }, [scheduleCloudSync]);

  const redo = useCallback(() => {
    if (isDesignEditorRef.current && designDraftRef.current) {
      const next = draftFutureRef.current.pop();
      if (!next) return;
      draftPastRef.current.push(designDraftRef.current);
      const nextDraft: DesignDraft = { ...next, dirty: true };
      designDraftRef.current = nextDraft;
      setDesignDraft(nextDraft);
      setSelectedIds([]);
      return;
    }
    const next = futureRef.current.pop();
    if (!next) return;
    pastRef.current.push(docRef.current);
    const stamped: StudioDoc = { ...next, updatedAt: Date.now() };
    docRef.current = stamped;
    setDoc(stamped);
    scheduleSaveDoc(stamped, setSaveErr);
    scheduleCloudSync(stamped);
    setSelectedIds([]);
  }, [scheduleCloudSync]);

  const updateCurrentPageElements = useCallback(
    (nextEls: StudioEl[], commit: boolean, coalesceKey = '') => {
      const pIdx = pageIdxRef.current;
      if (isDesignEditorRef.current && designDraftRef.current) {
        const curDraft = designDraftRef.current;
        const pages = curDraft.pages.map((p, idx) => (idx === pIdx ? { ...p, elements: nextEls } : p));
        const nextDraft: DesignDraft = { ...curDraft, pages };
        if (commit) commitDraft(nextDraft, coalesceKey);
        else previewDraft(nextDraft);
        return;
      }
      const cur = docRef.current;
      const pages = cur.pages.map((p, idx) => (idx === pIdx ? { ...p, elements: nextEls } : p));
      const next = { ...cur, pages };
      if (commit) commitDoc(next, coalesceKey);
      else previewDoc(next);
    },
    [commitDoc, previewDoc, commitDraft, previewDraft],
  );

  /** Two-way inline text commit: bound fields update doc.church + doc.data cleanly */
  const handleCommitTextElement = useCallback(
    (id: string, text: string) => {
      const pIdx = pageIdxRef.current;
      const curPages = getActivePages();
      const target = curPages[pIdx]?.elements.find((e) => e.id === id);
      if (!target) return;
      const nextEls = curPages[pIdx].elements.map((e) => (e.id === id ? { ...e, text } : e));
      if (isDesignEditorRef.current && designDraftRef.current) {
        updateCurrentPageElements(nextEls, true, `inline-text:${id}`);
        if (target.dataField) {
          const cur = docRef.current;
          commitDoc(syncDocData(cur, { ...cur.data, [target.dataField]: text }), `inline-text:${id}`);
        }
        return;
      }
      const cur = docRef.current;
      const pages = cur.pages.map((p, idx) => (idx === pIdx ? { ...p, elements: nextEls } : p));
      if (target.dataField) {
        const synced = syncDocData({ ...cur, pages }, { ...cur.data, [target.dataField]: text });
        commitDoc(synced, `inline-text:${id}`);
      } else {
        commitDoc({ ...cur, pages }, `inline-text:${id}`);
      }
    },
    [commitDoc, getActivePages, updateCurrentPageElements],
  );

  const patchPage = useCallback(
    (patch: Partial<StudioPage>) => {
      const pIdx = pageIdxRef.current;
      if (isDesignEditorRef.current && designDraftRef.current) {
        const curDraft = designDraftRef.current;
        const pages = curDraft.pages.map((p, idx) => (idx === pIdx ? { ...p, ...patch } : p));
        commitDraft({ ...curDraft, pages }, 'page');
        return;
      }
      const cur = docRef.current;
      const pages = cur.pages.map((p, idx) => (idx === pIdx ? { ...p, ...patch } : p));
      commitDoc({ ...cur, pages }, 'page');
    },
    [commitDoc, commitDraft],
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
      const curPage = getActivePages()[pageIdxRef.current];
      const target = curPage.elements.find((e) => e.id === id);
      const nextEls = curPage.elements.map((e) => (e.id === id ? { ...e, ...patch } : e));
      if (target?.dataField && patch.text !== undefined) {
        if (isDesignEditorRef.current && designDraftRef.current) {
          updateCurrentPageElements(nextEls, true, coalesceKey ? `${id}:${coalesceKey}` : '');
          const cur = docRef.current;
          commitDoc(syncDocData(cur, { ...cur.data, [target.dataField]: patch.text }), coalesceKey ? `${id}:${coalesceKey}` : '');
          return;
        }
        const cur = docRef.current;
        const pages = cur.pages.map((p, idx) => (idx === pageIdxRef.current ? { ...p, elements: nextEls } : p));
        const synced = syncDocData({ ...cur, pages }, { ...cur.data, [target.dataField]: patch.text });
        commitDoc(synced, coalesceKey ? `${id}:${coalesceKey}` : '');
        return;
      }
      updateCurrentPageElements(nextEls, true, coalesceKey ? `${id}:${coalesceKey}` : '');
    },
    [commitDoc, getActivePages, updateCurrentPageElements],
  );

  const patchElementById = useCallback(
    (id: string, patch: Partial<StudioEl>) => {
      const curPage = getActivePages()[pageIdxRef.current];
      const nextEls = curPage.elements.map((e) => (e.id === id ? { ...e, ...patch } : e));
      updateCurrentPageElements(nextEls, true);
    },
    [getActivePages, updateCurrentPageElements],
  );

  const addElement = useCallback(
    (el: StudioEl) => {
      const curPage = getActivePages()[pageIdxRef.current];
      const offset = (curPage.elements.length % 6) * 3;
      const placed: StudioEl = {
        ...el,
        x: r1(Math.max(4, Math.min(SHEET_W - el.w - 4, SHEET_W / 2 - el.w / 2 + offset))),
        y: r1(Math.max(4, Math.min(SHEET_H - el.h - 4, SHEET_H / 2 - el.h / 2 + offset))),
      };
      updateCurrentPageElements([...curPage.elements, placed], true);
      setSelectedIds([placed.id]);
      setMobilePane('canvas');
    },
    [getActivePages, updateCurrentPageElements],
  );

  const selectedEls = useMemo(
    () => page.elements.filter((e) => selectedIds.includes(e.id)),
    [page.elements, selectedIds],
  );

  const duplicateSelected = useCallback(
    (source?: StudioEl[]) => {
      const curPage = getActivePages()[pageIdxRef.current];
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
    [getActivePages, updateCurrentPageElements],
  );

  const deleteSelected = useCallback(() => {
    const ids = selectedIdsRef.current;
    if (!ids.length) return;
    const curPage = getActivePages()[pageIdxRef.current];
    const next = curPage.elements.filter((e) => !ids.includes(e.id));
    updateCurrentPageElements(next, true);
    setSelectedIds([]);
  }, [getActivePages, updateCurrentPageElements]);

  const reorderSelected = useCallback(
    (dir: 'front' | 'forward' | 'backward' | 'back') => {
      const ids = selectedIdsRef.current;
      if (ids.length !== 1) return;
      const id = ids[0];
      const curPage = getActivePages()[pageIdxRef.current];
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
    [getActivePages, updateCurrentPageElements],
  );

  const reorderLayerById = useCallback(
    (id: string, dir: 'up' | 'down') => {
      const curPage = getActivePages()[pageIdxRef.current];
      const list = [...curPage.elements];
      const idx = list.findIndex((e) => e.id === id);
      if (idx < 0) return;
      const nextIdx = dir === 'up' ? Math.min(list.length - 1, idx + 1) : Math.max(0, idx - 1);
      if (nextIdx === idx) return;
      const [item] = list.splice(idx, 1);
      list.splice(nextIdx, 0, item);
      updateCurrentPageElements(list, true);
    },
    [getActivePages, updateCurrentPageElements],
  );

  const groupSelected = useCallback(() => {
    const curPage = getActivePages()[pageIdxRef.current];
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
  }, [getActivePages, updateCurrentPageElements]);

  const ungroupSelected = useCallback(() => {
    const curPage = getActivePages()[pageIdxRef.current];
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
  }, [getActivePages, updateCurrentPageElements]);

  const alignSelected = useCallback(
    (how: 'l' | 'c' | 'r' | 't' | 'm' | 'b') => {
      const curPage = getActivePages()[pageIdxRef.current];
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
    [getActivePages, updateCurrentPageElements],
  );

  const distributeSelected = useCallback(
    (axis: 'x' | 'y') => {
      const curPage = getActivePages()[pageIdxRef.current];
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
    [getActivePages, updateCurrentPageElements],
  );

  const toggleLockSelected = useCallback(() => {
    const curPage = getActivePages()[pageIdxRef.current];
    const ids = selectedIdsRef.current;
    const items = curPage.elements.filter((e) => ids.includes(e.id));
    if (!items.length) return;
    const allLocked = items.every((e) => e.locked);
    const idSet = new Set(ids);
    const next = curPage.elements.map((e) => (idSet.has(e.id) ? { ...e, locked: !allLocked } : e));
    updateCurrentPageElements(next, true);
  }, [getActivePages, updateCurrentPageElements]);

  /* ---------- Design Hub + Isolated Draft Editor + Overwrite / Save-As / Auto-Save ---------- */

  const openDesignFromHub = useCallback((designId: string) => {
    const target = (docRef.current.customTemplates ?? []).find((t) => t.id === designId);
    if (!target) return;
    draftPastRef.current = [];
    draftFutureRef.current = [];
    const draft: DesignDraft = {
      sourceKind: 'existing',
      editingDesignId: target.id,
      name: target.name,
      season: target.season,
      baseTemplateId: target.baseTemplateId,
      templateId: target.id,
      palette: [...target.palette],
      pages: structuredClone(target.pages),
      dirty: false,
    };
    designDraftRef.current = draft;
    setDesignDraft(draft);
    setDesignView('editor');
    setPageIdx(0);
    setSelectedIds([]);
    setFitMap({});
    setLeftTab('elements');
    setMobilePane('canvas');
  }, []);

  const startBlankDesign = useCallback(() => {
    const { pages, palette } = createBlankPages();
    draftPastRef.current = [];
    draftFutureRef.current = [];
    const year = docRef.current.data.date?.slice(0, 4) || String(new Date().getFullYear());
    const draft: DesignDraft = {
      sourceKind: 'blank',
      name: `${year} 새 주보 디자인`,
      season: '일반주일',
      baseTemplateId: 'blank',
      templateId: 'blank',
      palette,
      pages,
      dirty: false,
    };
    designDraftRef.current = draft;
    setDesignDraft(draft);
    setDesignView('editor');
    setPageIdx(0);
    setSelectedIds([]);
    setFitMap({});
    setLeftTab('data');
    setMobilePane('canvas');
  }, []);

  const startFromTemplate = useCallback((templateId: string) => {
    const tpl = TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const built = tpl.build(docRef.current.data);
    draftPastRef.current = [];
    draftFutureRef.current = [];
    const year = docRef.current.data.date?.slice(0, 4) || String(new Date().getFullYear());
    const draft: DesignDraft = {
      sourceKind: 'template',
      name: `${year} ${tpl.name}`,
      season: DESIGN_SEASONS.includes(tpl.tag as (typeof DESIGN_SEASONS)[number]) ? tpl.tag : '일반주일',
      baseTemplateId: tpl.id,
      baseTemplateName: tpl.name,
      templateId: tpl.id,
      palette: built.palette,
      pages: built.pages,
      dirty: false,
    };
    designDraftRef.current = draft;
    setDesignDraft(draft);
    setDesignView('editor');
    setPageIdx(0);
    setSelectedIds([]);
    setFitMap({});
    setLeftTab('elements');
    setMobilePane('canvas');
  }, []);

  const applyDesignFromHub = useCallback(
    (designId: string) => {
      const target = (docRef.current.customTemplates ?? []).find((t) => t.id === designId);
      if (!target) return;
      // Lock immutable snapshots on any previously published bulletins before switching active design
      const locked = lockPublishedBulletinsDesign(docRef.current);
      commitDoc({
        ...locked,
        templateId: target.id,
        palette: [...target.palette],
        pages: structuredClone(target.pages),
      });
      setSelectedIds([]);
      setFitMap({});
      notify(`"${target.name}" 디자인을 현재 주보에 적용했습니다. (이미 발행된 지난 주보는 기존 디자인 유지)`);
    },
    [commitDoc, notify],
  );

  const duplicateDesignFromHub = useCallback(
    (designId: string) => {
      const cur = docRef.current;
      const target = (cur.customTemplates ?? []).find((t) => t.id === designId);
      if (!target) return;
      const now = Date.now();
      const copy: SavedTemplate = {
        ...structuredClone(target),
        id: `custom-${uid()}`,
        name: `${target.name} (복사)`,
        createdAt: now,
        updatedAt: now,
      };
      commitDoc({
        ...cur,
        customTemplates: [copy, ...(cur.customTemplates ?? [])],
      });
      notify(`"${copy.name}" 디자인을 복제했습니다.`);
    },
    [commitDoc, notify],
  );

  const handleOverwriteDesign = useCallback(
    (silent = false) => {
      const draft = designDraftRef.current;
      if (!draft || draft.sourceKind !== 'existing' || !draft.editingDesignId) return;
      const now = Date.now();
      const cur = docRef.current;
      const isActiveDesign = cur.templateId === draft.editingDesignId;
      // If overwriting the active design, lock immutable snapshots for published past bulletins first!
      const base = isActiveDesign ? lockPublishedBulletinsDesign(cur) : cur;
      const nextList = (base.customTemplates ?? []).map((ct) =>
        ct.id === draft.editingDesignId
          ? {
              ...ct,
              palette: [...draft.palette],
              pages: structuredClone(draft.pages),
              updatedAt: now,
            }
          : ct,
      );
      commitDoc({
        ...base,
        customTemplates: nextList,
        ...(isActiveDesign
          ? {
              palette: [...draft.palette],
              pages: structuredClone(draft.pages),
            }
          : {}),
      });
      const cleanDraft: DesignDraft = { ...draft, dirty: false };
      designDraftRef.current = cleanDraft;
      setDesignDraft(cleanDraft);
      if (!silent) {
        notify(
          isActiveDesign
            ? `"${draft.name}"에 덮어쓰기 저장했습니다. (이미 발행된 지난 주보는 기존 스냅샷 유지)`
            : `"${draft.name}"에 덮어쓰기 저장했습니다.`,
        );
      }
    },
    [commitDoc, notify],
  );

  const openSaveDesignModal = useCallback((mode: 'save-as' | 'save-new', afterLeave?: () => void) => {
    const draft = designDraftRef.current;
    if (!draft) return;
    setSaveDesignModal({
      mode,
      name: mode === 'save-as' ? `${draft.name} (새 버전)` : draft.name,
      season: draft.season || '일반주일',
      applyToActive: mode === 'save-new',
      afterLeave,
    });
  }, []);

  const confirmSaveNewDesign = useCallback(() => {
    if (!saveDesignModal) return;
    const draft = designDraftRef.current;
    if (!draft) return;
    const cleanName = saveDesignModal.name.trim() || '새 주보 디자인';
    const now = Date.now();
    const saved: SavedTemplate = {
      id: `custom-${uid()}`,
      name: cleanName,
      season: saveDesignModal.season || '일반주일',
      palette: [...draft.palette],
      pages: structuredClone(draft.pages),
      baseTemplateId: draft.baseTemplateId,
      createdAt: now,
      updatedAt: now,
    };
    const cur = docRef.current;
    const base = saveDesignModal.applyToActive ? lockPublishedBulletinsDesign(cur) : cur;
    commitDoc({
      ...base,
      customTemplates: [saved, ...(base.customTemplates ?? [])],
      ...(saveDesignModal.applyToActive
        ? {
            templateId: saved.id,
            palette: [...saved.palette],
            pages: structuredClone(saved.pages),
          }
        : {}),
    });

    const nextDraft: DesignDraft = {
      sourceKind: 'existing',
      editingDesignId: saved.id,
      name: saved.name,
      season: saved.season,
      baseTemplateId: saved.baseTemplateId,
      templateId: saved.id,
      palette: [...saved.palette],
      pages: structuredClone(saved.pages),
      dirty: false,
    };
    designDraftRef.current = nextDraft;
    setDesignDraft(nextDraft);
    const afterLeave = saveDesignModal.afterLeave;
    setSaveDesignModal(null);
    notify(
      saveDesignModal.applyToActive
        ? `"${saved.name}" 새 디자인을 저장하고 현재 주보에 적용했습니다.`
        : `"${saved.name}" 새 디자인을 목록에 저장했습니다.`,
    );
    if (afterLeave) afterLeave();
  }, [saveDesignModal, commitDoc, notify]);

  const toggleDesignAutoSave = useCallback(() => {
    setDesignAutoSave((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(DESIGN_AUTOSAVE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      notify(next ? '기존 디자인 편집 시 자동 덮어쓰기 저장을 켰습니다.' : '자동 저장을 껐습니다. 저장 버튼으로 수동 저장됩니다.');
      return next;
    });
  }, [notify]);

  // Optional auto-save for existing saved designs (600ms debounce)
  useEffect(() => {
    if (!isDesignEditor || !designAutoSave || !designDraft || designDraft.sourceKind !== 'existing' || !designDraft.dirty) {
      return;
    }
    if (designAutoSaveTimerRef.current !== null) window.clearTimeout(designAutoSaveTimerRef.current);
    designAutoSaveTimerRef.current = window.setTimeout(() => {
      designAutoSaveTimerRef.current = null;
      handleOverwriteDesign(true);
    }, 600);
    return () => {
      if (designAutoSaveTimerRef.current !== null) {
        window.clearTimeout(designAutoSaveTimerRef.current);
        designAutoSaveTimerRef.current = null;
      }
    };
  }, [isDesignEditor, designAutoSave, designDraft, handleOverwriteDesign]);

  const guardDesignLeave = useCallback(
    (action: () => void) => {
      const draft = designDraftRef.current;
      if (isDesignEditorRef.current && draft?.dirty) {
        if (designAutoSave && draft.sourceKind === 'existing' && draft.editingDesignId) {
          handleOverwriteDesign(true);
          action();
          return;
        }
        setPendingLeaveAction(() => action);
        return;
      }
      action();
    },
    [designAutoSave, handleOverwriteDesign],
  );

  const requestApplyTemplate = useCallback((templateId: string) => {
    const tpl = TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    setPendingTemplate({ kind: 'builtin', id: tpl.id, name: tpl.name });
  }, []);

  const requestApplyCustomTemplate = useCallback((id: string) => {
    const tpl = (docRef.current.customTemplates ?? []).find((t) => t.id === id);
    if (!tpl) return;
    setPendingTemplate({ kind: 'custom', id: tpl.id, name: tpl.name });
  }, []);

  const confirmApplyTemplate = useCallback(() => {
    if (!pendingTemplate) return;
    if (isDesignEditorRef.current && designDraftRef.current) {
      const curDraft = designDraftRef.current;
      if (pendingTemplate.kind === 'builtin') {
        const tpl = TEMPLATES.find((t) => t.id === pendingTemplate.id);
        if (tpl) {
          const built = tpl.build(docRef.current.data);
          commitDraft({
            ...curDraft,
            palette: built.palette,
            pages: built.pages,
          });
          setSelectedIds([]);
          setFitMap({});
          notify(`"${tpl.name}" 레이아웃을 현재 편집 화면에 불러왔습니다. (저장 시 반영 · 원본 유지)`);
        }
      } else {
        const tpl = (docRef.current.customTemplates ?? []).find((t) => t.id === pendingTemplate.id);
        if (tpl) {
          commitDraft({
            ...curDraft,
            palette: [...tpl.palette],
            pages: structuredClone(tpl.pages),
          });
          setSelectedIds([]);
          setFitMap({});
          notify(`"${tpl.name}" 레이아웃을 현재 편집 화면에 불러왔습니다.`);
        }
      }
      setPendingTemplate(null);
      return;
    }

    const locked = lockPublishedBulletinsDesign(docRef.current);
    if (pendingTemplate.kind === 'builtin') {
      const tpl = TEMPLATES.find((t) => t.id === pendingTemplate.id);
      if (tpl) {
        const built = tpl.build(locked.data);
        commitDoc({
          ...locked,
          templateId: tpl.id,
          palette: built.palette,
          pages: built.pages,
        });
        setSelectedIds([]);
        setFitMap({});
        notify(`"${tpl.name}" 시즌 템플릿을 적용했습니다. (글자 데이터 유지)`);
      }
    } else {
      const tpl = (locked.customTemplates ?? []).find((t) => t.id === pendingTemplate.id);
      if (tpl) {
        commitDoc({
          ...locked,
          templateId: tpl.id,
          palette: [...tpl.palette],
          pages: structuredClone(tpl.pages),
        });
        setSelectedIds([]);
        setFitMap({});
        notify(`내 디자인 "${tpl.name}"을 적용했습니다. (글자 데이터 유지)`);
      }
    }
    setPendingTemplate(null);
  }, [pendingTemplate, commitDoc, commitDraft, notify]);

  const handleSwapPalette = useCallback(
    (templateId: string) => {
      const tpl = TEMPLATES.find((t) => t.id === templateId);
      if (!tpl) return;
      if (isDesignEditorRef.current && designDraftRef.current) {
        const curDraft = designDraftRef.current;
        const swapped = swapSeasonPalette(
          { ...docRef.current, pages: curDraft.pages, palette: curDraft.palette },
          templateId,
        );
        commitDraft({
          ...curDraft,
          palette: swapped.palette,
          pages: swapped.pages,
        });
        notify(`배치를 유지한 채 "${tpl.name}" 시즌 색감만 적용했습니다.`);
        return;
      }
      const next = swapSeasonPalette(docRef.current, templateId);
      commitDoc(next);
      notify(`배치를 유지한 채 "${tpl.name}" 시즌 색감만 적용했습니다.`);
    },
    [commitDoc, commitDraft, notify],
  );

  const handleTogglePinEl = useCallback(
    (id: string) => {
      const curPage = getActivePages()[pageIdxRef.current];
      const nextEls = curPage.elements.map((e) => (e.id === id ? { ...e, pinned: !e.pinned } : e));
      updateCurrentPageElements(nextEls, true);
    },
    [getActivePages, updateCurrentPageElements],
  );

  const handleHighlightEl = useCallback((id: string) => {
    setSelectedIds([id]);
  }, []);

  const saveCustomTemplate = useCallback(
    (name: string, season: string) => {
      const cur = docRef.current;
      const srcPages = isDesignEditorRef.current && designDraftRef.current ? designDraftRef.current.pages : cur.pages;
      const srcPalette = isDesignEditorRef.current && designDraftRef.current ? designDraftRef.current.palette : cur.palette;
      const now = Date.now();
      const saved: SavedTemplate = {
        id: `custom-${uid()}`,
        name,
        season,
        palette: [...srcPalette],
        pages: structuredClone(srcPages),
        createdAt: now,
        updatedAt: now,
      };
      commitDoc({
        ...cur,
        customTemplates: [saved, ...(cur.customTemplates ?? [])],
      });
      notify(`"${name}" 새 디자인을 목록에 저장했습니다.`);
    },
    [commitDoc, notify],
  );

  const deleteCustomTemplate = useCallback(
    (id: string) => {
      const cur = docRef.current;
      const list = cur.customTemplates ?? [];
      if (list.length <= 1) {
        notify('최소 1개의 디자인은 남아 있어야 합니다.');
        return;
      }
      if (cur.templateId === id) {
        notify('현재 주보에 적용 중인 디자인은 다른 디자인을 먼저 적용한 뒤 삭제할 수 있습니다.');
        return;
      }
      commitDoc({
        ...cur,
        customTemplates: list.filter((t) => t.id !== id),
      });
      notify('선택한 디자인을 삭제했습니다.');
    },
    [commitDoc, notify],
  );

  /* ---------- Weekly Bulletins Archive + Dynamic Rotations ({{vars}}) ---------- */
  const createNextWeekBulletin = useCallback(() => {
    const cur = docRef.current;
    const { bulletin: nextB, nextRotations } = buildNextWeeklyBulletin(cur.bulletins, cur.rotations);
    const changes = cur.rotations
      .map((r, i) => {
        if (!r.auto || r.members.length === 0) return null;
        const from = r.members[Math.min(r.activeIndex, r.members.length - 1)] ?? '';
        const nr = nextRotations[i];
        const to = nr && nr.members.length > 0 ? nr.members[Math.min(nr.activeIndex, nr.members.length - 1)] ?? '' : '';
        if (!to || from === to) return null;
        return { title: r.title, from, to };
      })
      .filter((x): x is { title: string; from: string; to: string } => x !== null);
    setPendingNextWeek({
      date: nextB.date,
      issue: nextB.issue,
      changes,
    });
  }, []);

  const confirmCreateNextWeek = useCallback(() => {
    setPendingNextWeek(null);
    const cur = docRef.current;
    const { bulletin: nextB, nextRotations } = buildNextWeeklyBulletin(cur.bulletins, cur.rotations);
    const nextBulletins = [nextB, ...cur.bulletins];
    const nextData = composeBulletinData(cur.church, nextB);
    commitDoc({
      ...cur,
      title: `${nextB.date} 주일예배 주보`,
      rotations: nextRotations,
      bulletins: nextBulletins,
      activeBulletinId: nextB.id,
      data: nextData,
    });
    setSelectedIds([]);
    setFitMap({});
    const autoCount = nextRotations.filter((r) => r.auto && r.members.length > 0).length;
    notify(`${nextB.date} (${nextB.issue}) 새 주보 생성 · Auto ${autoCount}개 순환`, {
      label: '되돌리기',
      onAction: () => {
        undo();
        notify('다음 주 주보 생성과 로테이션 순환을 되돌렸습니다.');
      },
    });
  }, [commitDoc, notify, undo]);

  const handleChangeRotations = useCallback(
    (nextRotations: RotationGroup[], renamed?: { oldTitle: string; newTitle: string }) => {
      let cur = docRef.current;
      if (renamed) {
        cur = renameRotationVarInDoc(cur, renamed.oldTitle, renamed.newTitle);
      }
      const active = cur.bulletins.find((b) => b.id === cur.activeBulletinId) ?? cur.bulletins[0];
      commitDoc(
        {
          ...cur,
          rotations: nextRotations,
          data: active ? composeBulletinData(cur.church, active) : cur.data,
        },
        renamed ? '' : 'rotations',
      );
    },
    [commitDoc],
  );

  const handleOverrideActiveVar = useCallback(
    (title: string, value: string) => {
      const cur = docRef.current;
      const key = title.trim();
      if (!key) return;
      const bulletins = cur.bulletins.map((b) =>
        b.id === cur.activeBulletinId ? { ...b, vars: { ...(b.vars || {}), [key]: value }, updatedAt: Date.now() } : b,
      );
      const active = bulletins.find((b) => b.id === cur.activeBulletinId) ?? bulletins[0];
      commitDoc(
        {
          ...cur,
          bulletins,
          data: composeBulletinData(cur.church, active),
        },
        `var-${key}`,
      );
    },
    [commitDoc],
  );

  const handleSyncAllRotationsToActiveBulletin = useCallback(() => {
    const cur = docRef.current;
    const snap = snapshotRotationVars(cur.rotations);
    const bulletins = cur.bulletins.map((b) =>
      b.id === cur.activeBulletinId ? { ...b, vars: { ...(b.vars || {}), ...snap }, updatedAt: Date.now() } : b,
    );
    const active = bulletins.find((b) => b.id === cur.activeBulletinId) ?? bulletins[0];
    commitDoc({
      ...cur,
      bulletins,
      data: composeBulletinData(cur.church, active),
    });
    notify('현재 로테이션 활성값을 이번 주 주보에 모두 반영했습니다.');
  }, [commitDoc, notify]);

  const handleChangeChurch = useCallback(
    (nextChurch: ChurchInfoData) => {
      const cur = docRef.current;
      const active = cur.bulletins.find((b) => b.id === cur.activeBulletinId) ?? cur.bulletins[0];
      commitDoc(
        {
          ...cur,
          church: nextChurch,
          data: active ? composeBulletinData(nextChurch, active) : cur.data,
        },
        'church-info',
      );
    },
    [commitDoc],
  );

  const handleSetBulletinStatus = useCallback(
    (bulletinId: string, status: BulletinStatus) => {
      const cur = docRef.current;
      const now = Date.now();
      const target = cur.bulletins.find((b) => b.id === bulletinId);
      let nextSnapshots = cur.designSnapshots;
      let nextDesignId = target?.designId ?? 'active';

      if (status === 'published' && target) {
        const snap = createDesignSnapshot(cur, target.date);
        nextDesignId = snap.id;
        if (!cur.designSnapshots?.[snap.id]) {
          nextSnapshots = { ...(cur.designSnapshots ?? {}), [snap.id]: snap };
        }
      } else if (status === 'draft') {
        nextDesignId = 'active';
      }

      const bulletins = cur.bulletins.map((b) =>
        b.id === bulletinId
          ? {
              ...b,
              status,
              designId: nextDesignId,
              publishedAt: status === 'published' ? b.publishedAt || now : undefined,
              updatedAt: now,
            }
          : b,
      );
      const active = bulletins.find((b) => b.id === cur.activeBulletinId) ?? bulletins[0];
      commitDoc({
        ...cur,
        designSnapshots: nextSnapshots,
        bulletins,
        data: composeBulletinData(cur.church, active),
      });
    },
    [commitDoc],
  );

  const handleTogglePublish = useCallback(
    (bulletinId: string) => {
      const target = docRef.current.bulletins.find((b) => b.id === bulletinId);
      if (!target) return;
      const nextStatus: BulletinStatus = target.status === 'published' ? 'draft' : 'published';
      handleSetBulletinStatus(bulletinId, nextStatus);
      notify(
        nextStatus === 'published'
          ? '주보를 발행하고 현재 시즌 디자인을 스냅샷으로 보존했습니다.'
          : '주보를 임시저장(비공개)으로 전환했습니다.',
      );
    },
    [handleSetBulletinStatus, notify],
  );

  const handleCopyShareUrl = useCallback(
    (slug: string) => {
      const url = buildShareUrl(slug);
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(url).then(
          () => notify(`공유 링크를 복사했습니다: ${url}`),
          () => notify(`공유 주소: ${url}`),
        );
      } else {
        notify(`공유 주소: ${url}`);
      }
    },
    [notify],
  );

  const selectBulletin = useCallback(
    (id: string) => {
      const cur = docRef.current;
      const target = cur.bulletins.find((b) => b.id === id);
      if (!target) return;
      const next: StudioDoc = {
        ...cur,
        activeBulletinId: target.id,
        title: `${target.date} 주일예배 주보`,
        data: composeBulletinData(cur.church, target),
        updatedAt: Date.now(),
      };
      docRef.current = next;
      setDoc(next);
      scheduleSaveDoc(next, setSaveErr);
      setSelectedIds([]);
      setFitMap({});
      notify(`${target.date} (${target.issue}) 주보를 열었습니다.`);
    },
    [notify],
  );

  const deleteBulletin = useCallback((id: string) => {
    const cur = docRef.current;
    const sorted = sortBulletinsDesc(cur.bulletins);
    const target = sorted.find((b) => b.id === id);
    if (!target || sorted.length <= 1) return;
    const isLatest = sorted[0]?.id === id;
    const prev = sorted.find((b) => b.id !== id);
    setPendingDeleteBulletin({
      id: target.id,
      date: target.date,
      issue: target.issue,
      isLatest,
      prevDate: prev?.date,
      prevIssue: prev?.issue,
    });
  }, []);

  const confirmDeleteBulletin = useCallback(
    (rollbackRotations: boolean) => {
      if (!pendingDeleteBulletin) return;
      const targetId = pendingDeleteBulletin.id;
      setPendingDeleteBulletin(null);
      const cur = docRef.current;
      const remaining = cur.bulletins.filter((b) => b.id !== targetId);
      if (!remaining.length) return;
      const fallback = sortBulletinsDesc(remaining)[0];
      const nextRotations = rollbackRotations
        ? restoreRotationsForBulletin(cur.rotations, fallback.vars || {})
        : cur.rotations;
      commitDoc({
        ...cur,
        rotations: nextRotations,
        bulletins: remaining,
        activeBulletinId: fallback.id,
        title: `${fallback.date} 주일예배 주보`,
        data: composeBulletinData(cur.church, fallback),
      });
      setSelectedIds([]);
      setFitMap({});
      notify(
        rollbackRotations
          ? '최신 주보를 삭제하고 로테이션 순번을 이전 주로 되돌렸습니다.'
          : '선택한 주차 주보를 삭제했습니다.',
        {
          label: '되돌리기',
          onAction: () => {
            undo();
            notify('주보 삭제를 되돌렸습니다.');
          },
        },
      );
    },
    [pendingDeleteBulletin, commitDoc, notify, undo],
  );

  const updateBulletinData = useCallback(
    (nextData: BulletinData) => {
      const synced = syncDocData(docRef.current, nextData);
      commitDoc(synced, 'bulletin-data');
    },
    [commitDoc],
  );

  const handleWeeklyPickElement = useCallback(
    (el: StudioEl) => {
      setMobilePane('panel');
      if (el.type === 'text') {
        if (el.dataField) setWeeklyTab('basic');
        return;
      }
      if (el.type === 'data') {
        switch (el.dataKind) {
          case 'services':
            setWeeklyTab('order');
            break;
          case 'sermon-card':
          case 'cover-meta':
            setWeeklyTab('basic');
            break;
          case 'news':
            setWeeklyTab('news');
            break;
          case 'serve-next':
          case 'cleaning':
            setWeeklyTab('serve');
            break;
          case 'essay':
            setWeeklyTab('essay');
            break;
          case 'worship-times':
          case 'accounts':
          case 'church-info':
          case 'vision':
            navigate({ page: 'data' });
            notify('교회 고정 정보(예배시간·계좌·비전)는 데이터 관리 화면에서 수정합니다.');
            break;
        }
      }
    },
    [navigate, notify],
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

  const switchMode = useCallback(
    (nextMode: StudioMode) => {
      guardDesignLeave(() => {
        setSelectedIds([]);
        setShowMobileMenu(false);
        if (nextMode === 'design') {
          setDesignView('hub');
          setDesignDraft(null);
          designDraftRef.current = null;
          setMobilePane('canvas');
          navigate({ page: 'design' });
        } else {
          setDesignView('hub');
          setDesignDraft(null);
          designDraftRef.current = null;
          setMobilePane('panel');
          navigate({ page: 'admin' });
        }
      });
    },
    [guardDesignLeave, navigate],
  );

  const handleOpenContentDrawer = useCallback(() => switchMode('weekly'), [switchMode]);

  const handleCopy = useCallback(() => {
    const curPage = getActivePages()[pageIdxRef.current];
    const ids = selectedIdsRef.current;
    const items = curPage.elements.filter((e) => ids.includes(e.id));
    if (items.length) {
      clipboardRef.current = items.map((x) => structuredClone(x));
      notify(`${items.length}개 요소 복사됨`);
    }
  }, [getActivePages, notify]);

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
      const parsed = normalizeStudioDoc(JSON.parse(text));
      if (parsed) {
        commitDoc(parsed);
        setPageIdx(0);
        setSelectedIds([]);
        setFitMap({});
        notify('프로젝트를 불러왔습니다.');
      } else {
        notify('올바른 주보 스튜디오 파일이 아닙니다.');
      }
    } catch {
      notify('파일을 읽는 중 오류가 발생했습니다.');
    }
  };

  const handleFitChange = useCallback((id: string, status: FitStatus) => {
    setFitMap((prev) => {
      const old = prev[id];
      if (old && old.over === status.over && old.scale === status.scale) return prev;
      return { ...prev, [id]: status };
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select')) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 's' && isDesignEditorRef.current && designDraftRef.current) {
        e.preventDefault();
        if (designDraftRef.current.sourceKind === 'existing') {
          handleOverwriteDesign(false);
        } else {
          openSaveDesignModal('save-new');
        }
        return;
      }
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
        setShowMobileMenu(false);
        setPendingTemplate(null);
        setPendingNextWeek(null);
        setPendingDeleteBulletin(null);
        setSaveDesignModal(null);
        setPendingLeaveAction(null);
        return;
      }

      if (modeRef.current === 'weekly') return;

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
        const curPage = getActivePages()[pageIdxRef.current];
        setSelectedIds(curPage.elements.filter((x) => !x.locked && !x.hidden).map((x) => x.id));
        return;
      }
      if (mod && key === 'g') {
        e.preventDefault();
        if (e.shiftKey) ungroupSelected();
        else groupSelected();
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
        const curPage = getActivePages()[pageIdxRef.current];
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
    getActivePages,
    handleOverwriteDesign,
    openSaveDesignModal,
    updateCurrentPageElements,
  ]);

  const isWeekly = mode === 'weekly';
  const isCanvasRoute = route.page === 'admin' || isDesignEditor;
  const canUndo = isDesignEditor ? draftPastRef.current.length > 0 : pastRef.current.length > 0;
  const canRedo = isDesignEditor ? draftFutureRef.current.length > 0 : futureRef.current.length > 0;
  const pageOverCount = useMemo(
    () => page.elements.filter((e) => !e.hidden && fitMap[e.id]?.over).length,
    [page.elements, fitMap],
  );
  const pageShrunkCount = useMemo(
    () => page.elements.filter((e) => !e.hidden && !fitMap[e.id]?.over && (fitMap[e.id]?.scale ?? 1) < 0.985).length,
    [page.elements, fitMap],
  );

  // 1. Public Church Member Viewer (/view, /view/:yyyymmdd) — standalone, zero editor chrome
  if (route.page === 'viewer') {
    return <PublicViewerPage slug={route.slug} localDoc={doc} onNavigate={navigate} />;
  }

  // 2. Admin Login (/admin/login or Supabase Auth Guard)
  if (route.page === 'login' || (isSupabaseConfigured && authReady && !adminSession)) {
    return (
      <AdminLoginPage
        onLoggedIn={() => {
          void getAdminSession().then(setAdminSession);
        }}
        onNavigate={navigate}
      />
    );
  }

  if (isSupabaseConfigured && !authReady) {
    return (
      <div className="login-shell">
        <div className="pv-loading">관리자 인증을 확인하는 중입니다…</div>
      </div>
    );
  }

  const activeSlug = activeBulletin?.slug || formatSlugFromDate(doc.data.date);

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

            <div className="mode-switch" role="tablist" aria-label="관리자 페이지">
              <button
                type="button"
                role="tab"
                aria-selected={route.page === 'admin'}
                className={route.page === 'admin' ? 'active' : ''}
                onClick={() => switchMode('weekly')}
              >
                <span className="mode-lbl-full">주보 작성</span>
                <span className="mode-lbl-short">작성</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={route.page === 'data'}
                className={route.page === 'data' ? 'active' : ''}
                onClick={() =>
                  guardDesignLeave(() => {
                    setShowMobileMenu(false);
                    setDesignView('hub');
                    setDesignDraft(null);
                    designDraftRef.current = null;
                    navigate({ page: 'data' });
                  })
                }
              >
                <span className="mode-lbl-full">데이터 관리</span>
                <span className="mode-lbl-short">데이터</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={route.page === 'design'}
                className={route.page === 'design' ? 'active' : ''}
                onClick={() => switchMode('design')}
              >
                <span className="mode-lbl-full">시즌 디자인</span>
                <span className="mode-lbl-short">디자인</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={route.page === 'print'}
                className={route.page === 'print' ? 'active' : ''}
                onClick={() =>
                  guardDesignLeave(() => {
                    setShowMobileMenu(false);
                    setDesignView('hub');
                    setDesignDraft(null);
                    designDraftRef.current = null;
                    navigate({ page: 'print', slug: activeSlug });
                  })
                }
              >
                <span className="mode-lbl-full">인쇄·발행</span>
                <span className="mode-lbl-short">인쇄</span>
              </button>
            </div>

            {isCanvasRoute && (
              <>
                {!isDesignEditor && (
                  <div className="tb-bulletin-pick">
                    <select
                      value={doc.activeBulletinId}
                      onChange={(e) => selectBulletin(e.target.value)}
                      aria-label="상단 주보 선택"
                    >
                      {sortedBulletins.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.date} ({b.issue})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="tb-next-mini"
                      onClick={createNextWeekBulletin}
                      title="가장 최근 주보를 복사해 다음 주(+7일) 주보 만들기 (Auto 로테이션 자동 순환)"
                    >
                      +다음주
                    </button>
                  </div>
                )}

                <div className="tb-undo">
                  <button type="button" onClick={undo} disabled={!canUndo} title="실행 취소 (Ctrl+Z)">
                    <UiIcon.Undo />
                  </button>
                  <button type="button" onClick={redo} disabled={!canRedo} title="다시 실행 (Ctrl+Shift+Z)">
                    <UiIcon.Redo />
                  </button>
                </div>
              </>
            )}
          </div>

          {isCanvasRoute && (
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
                안전선
              </button>
              {!isWeekly && (
                <>
                  <button
                    type="button"
                    className={`tb-toggle${snapEnabled ? ' active' : ''}`}
                    title="이동·크기 조절 시 중앙선·접는 선·다른 요소에 자석처럼 맞춤 (Alt로 임시 해제)"
                    onClick={() => setSnapEnabled((v) => !v)}
                  >
                    자석 스냅
                  </button>
                  <button
                    type="button"
                    className={`tb-toggle${showGrid ? ' active' : ''}`}
                    onClick={() => setShowGrid((v) => !v)}
                  >
                    격자
                  </button>
                </>
              )}
            </div>
          )}

          <div className="tb-right">
            <span
              className="storage-pill tb-desktop-only tb-extra"
              title={
                isSupabaseConfigured
                  ? `Supabase 클라우드 상태: ${cloudStatus} · 로컬 ${storageLabel}`
                  : 'IndexedDB 이미지 분리 저장 + 자동 디바운스 저장 용량'
              }
            >
              {isSupabaseConfigured
                ? cloudStatus === 'syncing'
                  ? '동기화…'
                  : cloudStatus === 'error'
                    ? '동기화 오류'
                    : `클라우드 · ${storageLabel}`
                : `저장 ${storageLabel}`}
            </span>
            <button
              type="button"
              className="tb-btn"
              onClick={() => guardDesignLeave(() => navigate({ page: 'viewer', slug: activeSlug }))}
              title={`교인용 주보 뷰어 열기 (/view/${activeSlug})`}
            >
              <UiIcon.Phone />
              <span>뷰어</span>
            </button>
            <button type="button" className="tb-btn tb-desktop-only tb-extra" onClick={exportProjectJson} title="JSON 파일로 백업">
              <UiIcon.Download />
              <span>저장</span>
            </button>
            <button
              type="button"
              className="tb-btn tb-desktop-only tb-extra"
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
            {isSupabaseConfigured && adminSession && (
              <button
                type="button"
                className="tb-btn tb-desktop-only tb-extra"
                onClick={() => void reloadFromCloud()}
                title="다른 기기에서 저장한 최신 주보를 서버에서 다시 불러오기"
              >
                새로고침
              </button>
            )}
            {isSupabaseConfigured && adminSession && (
              <button
                type="button"
                className="tb-btn tb-desktop-only tb-extra"
                onClick={() => {
                  void signOutAdmin().then(() => navigate({ page: 'login' }));
                }}
              >
                로그아웃
              </button>
            )}
            {route.page !== 'print' && (
              <button
                type="button"
                className="tb-btn primary tb-desktop-only"
                onClick={() => guardDesignLeave(() => navigate({ page: 'print', slug: activeSlug }))}
              >
                <UiIcon.Print />
                <span>A4 인쇄</span>
              </button>
            )}
            <button
              type="button"
              className={`tb-btn tb-mobile-more${showMobileMenu ? ' active' : ''}`}
              onClick={() => setShowMobileMenu((v) => !v)}
              aria-label="더보기 메뉴"
              aria-expanded={showMobileMenu}
            >
              ⋯
            </button>
          </div>
        </header>

        {saveErr && <div className="global-warn">{saveErr}</div>}

        {route.page === 'data' ? (
          <DataManagementPage
            rotations={doc.rotations}
            church={doc.church}
            onChangeRotations={handleChangeRotations}
            onSyncRotationToActiveBulletin={handleOverrideActiveVar}
            onSyncAllRotationsToActiveBulletin={handleSyncAllRotationsToActiveBulletin}
            onChangeChurch={handleChangeChurch}
            onNotify={notify}
          />
        ) : route.page === 'print' ? (
          <PrintPage
            slug={route.slug}
            doc={doc}
            onPatchDoc={patchDoc}
            onSetBulletinStatus={handleSetBulletinStatus}
            onSelectBulletin={selectBulletin}
            onPrintNow={triggerPrint}
            onNavigate={navigate}
            onNotify={notify}
          />
        ) : isDesignHub ? (
          <DesignHubPage
            doc={doc}
            onOpenDesign={openDesignFromHub}
            onApplyDesign={applyDesignFromHub}
            onDuplicateDesign={duplicateDesignFromHub}
            onDeleteDesign={deleteCustomTemplate}
            onStartBlank={startBlankDesign}
            onStartFromTemplate={startFromTemplate}
          />
        ) : (
          <>
            {isDesignEditor && designDraft && (
              <div className="design-editor-bar">
                <div className="deb-left">
                  <button
                    type="button"
                    className="btn-sm"
                    onClick={() =>
                      guardDesignLeave(() => {
                        setDesignView('hub');
                        setDesignDraft(null);
                        designDraftRef.current = null;
                        setSelectedIds([]);
                      })
                    }
                  >
                    ← 디자인 목록
                  </button>
                  <span className={`deb-source-badge ${designDraft.sourceKind}`}>
                    {designDraft.sourceKind === 'existing'
                      ? '내 디자인 편집'
                      : designDraft.sourceKind === 'blank'
                        ? '신규 · 빈 도화지'
                        : `템플릿으로 시작 · ${designDraft.baseTemplateName || ''} (원본 유지)`}
                  </span>
                  <strong className="deb-title">{designDraft.name}</strong>
                  <span className={`deb-status${designDraft.dirty ? ' dirty' : ''}`}>
                    {designDraft.sourceKind === 'existing'
                      ? designDraft.dirty
                        ? designAutoSave
                          ? '자동 저장 중…'
                          : '미저장 변경사항'
                        : '저장됨'
                      : '저장 전 (내 디자인에 새로 추가됩니다)'}
                  </span>
                </div>

                <div className="deb-actions">
                  {designDraft.sourceKind === 'existing' ? (
                    <>
                      <button
                        type="button"
                        className={`deb-auto-toggle${designAutoSave ? ' on' : ''}`}
                        onClick={toggleDesignAutoSave}
                        title="켜면 수정 즉시 이 디자인에 자동 덮어쓰기 저장됩니다"
                      >
                        자동 저장 {designAutoSave ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        className="btn-sm primary-sm"
                        disabled={!designDraft.dirty}
                        onClick={() => handleOverwriteDesign(false)}
                        title="현재 열어둔 내 디자인에 덮어쓰기 저장 (이미 발행된 지난 주보는 기존 디자인 유지)"
                      >
                        덮어쓰기 저장
                      </button>
                      <button
                        type="button"
                        className="btn-sm"
                        onClick={() => openSaveDesignModal('save-as')}
                        title="기존 디자인은 그대로 두고 새 이름으로 사본 저장"
                      >
                        다른 이름으로 저장
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn-sm primary-sm"
                      onClick={() => openSaveDesignModal('save-new')}
                      title="내 디자인 목록에 새 디자인으로 저장 (기본 템플릿 원본은 변경되지 않습니다)"
                    >
                      새 디자인으로 저장
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className={`studio-main${isWeekly ? ' mode-weekly' : ''}`} data-mobile-pane={mobilePane}>
              {isWeekly ? (
                <WeeklyQuickEditor
                  data={doc.data}
                  page={page}
                  pageIdx={pageIdx}
                  foldWidths={doc.foldWidths}
                  fitMap={fitMap}
                  activeTab={weeklyTab}
                  onTabChange={setWeeklyTab}
                  onChangeData={updateBulletinData}
                  onCommitTextEl={handleCommitTextElement}
                  onTogglePinEl={handleTogglePinEl}
                  onHighlightEl={handleHighlightEl}
                  rotations={doc.rotations}
                  activeVars={activeBulletin?.vars ?? {}}
                  onOverrideVar={handleOverrideActiveVar}
                  onOpenDataPage={() => navigate({ page: 'data' })}
                  bulletins={doc.bulletins}
                  activeBulletinId={doc.activeBulletinId}
                  onSelectBulletin={selectBulletin}
                  onCreateNextWeek={createNextWeekBulletin}
                  onDeleteBulletin={deleteBulletin}
                  onTogglePublish={handleTogglePublish}
                  onCopyShareUrl={handleCopyShareUrl}
                  onSwitchToDesign={() => switchMode('design')}
                />
              ) : (
                <LeftStudioPanel
                  tab={leftTab}
                  onTabChange={setLeftTab}
                  doc={canvasDoc}
                  page={page}
                  selectedIds={selectedIds}
                  fitMap={fitMap}
                  onApplyTemplate={requestApplyTemplate}
                  onSwapPalette={handleSwapPalette}
                  onSaveCustomTemplate={saveCustomTemplate}
                  onApplyCustomTemplate={requestApplyCustomTemplate}
                  onDeleteCustomTemplate={deleteCustomTemplate}
                  onAddElement={addElement}
                  onUploadAsset={addUploadAsset}
                  onRemoveAsset={removeUploadAsset}
                  onSetPageBgImage={handleSetPageBgImage}
                  onSelect={setSelectedIds}
                  onPatchElement={patchElementById}
                  onReorderLayer={reorderLayerById}
                  onOpenContentDrawer={handleOpenContentDrawer}
                />
              )}

              <StudioCanvas
                doc={canvasDoc}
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
                showGrid={!isWeekly && showGrid}
                snapEnabled={snapEnabled}
                zoom={zoom}
                onZoomChange={setZoom}
                fitMap={fitMap}
                onFitChange={handleFitChange}
                weeklyMode={isWeekly}
                onWeeklyPickElement={handleWeeklyPickElement}
                onCommitTextElement={handleCommitTextElement}
              />

              {!isWeekly && (
                <RightInspector
                  doc={canvasDoc}
                  page={page}
                  selectedEls={selectedEls}
                  onPatchEl={patchSelectedEl}
                  onPatchPage={patchPage}
                  onPatchDoc={patchDoc}
                  onAlign={alignSelected}
                  onDistribute={distributeSelected}
                  onGroup={groupSelected}
                  onUngroup={ungroupSelected}
                  onDuplicate={() => duplicateSelected()}
                  onDelete={deleteSelected}
                  onOrder={reorderSelected}
                  onOpenContentDrawer={handleOpenContentDrawer}
                />
              )}
            </div>

            {/* Mobile Bottom Navigation Bar (<= 900px) */}
            <nav className="mobile-bottom-nav" aria-label="모바일 화면 전환">
              {isWeekly ? (
                <>
                  <button
                    type="button"
                    className={mobilePane === 'panel' ? 'active' : ''}
                    onClick={() => setMobilePane('panel')}
                  >
                    <UiIcon.EditDoc />
                    <span>글자 수정</span>
                  </button>
                  <button
                    type="button"
                    className={mobilePane === 'canvas' ? 'active' : ''}
                    onClick={() => setMobilePane('canvas')}
                  >
                    <UiIcon.Layers />
                    <span>주보 미리보기</span>
                    {pageOverCount > 0 ? (
                      <em className="mb-badge over">{pageOverCount}</em>
                    ) : pageShrunkCount > 0 ? (
                      <em className="mb-badge shrunk">{pageShrunkCount}</em>
                    ) : null}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className={mobilePane === 'panel' ? 'active' : ''}
                    onClick={() => setMobilePane('panel')}
                  >
                    <UiIcon.Template />
                    <span>추가·템플릿</span>
                  </button>
                  <button
                    type="button"
                    className={mobilePane === 'canvas' ? 'active' : ''}
                    onClick={() => setMobilePane('canvas')}
                  >
                    <UiIcon.Layers />
                    <span>캔버스</span>
                    {pageOverCount > 0 && <em className="mb-badge over">{pageOverCount}</em>}
                  </button>
                  <button
                    type="button"
                    className={mobilePane === 'inspector' ? 'active' : ''}
                    onClick={() => setMobilePane('inspector')}
                  >
                    <UiIcon.Shapes />
                    <span>속성</span>
                    {selectedIds.length > 0 && <em className="mb-badge sel">{selectedIds.length}</em>}
                  </button>
                </>
              )}
            </nav>
          </>
        )}

        {/* Mobile Overflow Menu Sheet */}
        {showMobileMenu && (
          <div className="mobile-menu-backdrop" onPointerDown={() => setShowMobileMenu(false)}>
            <div className="mobile-menu-sheet" onPointerDown={(e) => e.stopPropagation()} role="dialog" aria-label="모바일 메뉴">
              <div className="mm-head">
                <strong>도구 및 저장</strong>
                <span className="storage-pill">저장 {storageLabel}</span>
              </div>

              <div className="mm-section">
                <label className="mm-label">주보 선택 ({sortedBulletins.length}주 보관)</label>
                <div className="mm-row">
                  <select
                    className="wk-issue-select"
                    value={doc.activeBulletinId}
                    onChange={(e) => {
                      selectBulletin(e.target.value);
                      setShowMobileMenu(false);
                    }}
                  >
                    {sortedBulletins.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.date} ({b.issue})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="wk-next-btn"
                    onClick={() => {
                      createNextWeekBulletin();
                      setShowMobileMenu(false);
                    }}
                  >
                    + 다음 주
                  </button>
                </div>
              </div>

              {isCanvasRoute && (
                <div className="mm-section">
                  <label className="mm-label">편집 · 안내선</label>
                  <div className="mm-grid">
                    <button
                      type="button"
                      className="tb-toggle"
                      disabled={!pastRef.current.length}
                      onClick={() => {
                        undo();
                        setShowMobileMenu(false);
                      }}
                    >
                      실행 취소
                    </button>
                    <button
                      type="button"
                      className="tb-toggle"
                      disabled={!futureRef.current.length}
                      onClick={() => {
                        redo();
                        setShowMobileMenu(false);
                      }}
                    >
                      다시 실행
                    </button>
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
                      안전선
                    </button>
                    {!isWeekly && (
                      <>
                        <button
                          type="button"
                          className={`tb-toggle${snapEnabled ? ' active' : ''}`}
                          onClick={() => setSnapEnabled((v) => !v)}
                        >
                          자석 스냅
                        </button>
                        <button
                          type="button"
                          className={`tb-toggle${showGrid ? ' active' : ''}`}
                          onClick={() => setShowGrid((v) => !v)}
                        >
                          격자
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              <div className="mm-section">
                <label className="mm-label">파일 백업 · 이동</label>
                <div className="mm-grid">
                  {route.page === 'design' && (
                    <button
                      type="button"
                      className="tb-btn soft"
                      onClick={() => {
                        setShowMobileMenu(false);
                        handleOpenContentDrawer();
                      }}
                    >
                      <UiIcon.EditDoc />
                      <span>주보 내용</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="tb-btn"
                    onClick={() => {
                      setShowMobileMenu(false);
                      exportProjectJson();
                    }}
                  >
                    <UiIcon.Download />
                    <span>JSON 저장</span>
                  </button>
                  <button
                    type="button"
                    className="tb-btn"
                    onClick={() => {
                      setShowMobileMenu(false);
                      importInputRef.current?.click();
                    }}
                  >
                    <span>JSON 불러오기</span>
                  </button>
                  {isSupabaseConfigured && adminSession && (
                    <>
                      <button
                        type="button"
                        className="tb-btn"
                        onClick={() => {
                          setShowMobileMenu(false);
                          void reloadFromCloud();
                        }}
                      >
                        <span>클라우드 새로고침</span>
                      </button>
                      <button
                        type="button"
                        className="tb-btn"
                        onClick={() => {
                          setShowMobileMenu(false);
                          void signOutAdmin().then(() => navigate({ page: 'login' }));
                        }}
                      >
                        <span>로그아웃</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              <button type="button" className="mm-close-btn" onClick={() => setShowMobileMenu(false)}>
                닫기
              </button>
            </div>
          </div>
        )}

        {/* Multi-Device Cloud Write Conflict Resolution Dialog */}
        {cloudConflict && (
          <div className="modal-backdrop center">
            <div className="confirm-modal" onPointerDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
              <h3>다른 기기에서 더 최신 주보가 저장되었습니다</h3>
              <p>
                서버에 더 최근에 저장된 내용(
                <strong>
                  {new Date(cloudConflict.serverUpdatedAt).toLocaleTimeString('ko-KR', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </strong>
                )이 감지되어 자동 동기화를 잠시 중단했습니다.
                <br />
                어떻게 처리할지 선택해 주세요.
              </p>
              <div className="confirm-actions">
                <button
                  type="button"
                  className="btn-sm"
                  onClick={() => {
                    setCloudConflict(null);
                    runCloudSyncNow(docRef.current, true);
                    notify('현재 화면의 내용으로 서버를 덮어썼습니다.');
                  }}
                >
                  내 화면으로 덮어쓰기
                </button>
                <button
                  type="button"
                  className="btn-sm primary-sm"
                  onClick={() => {
                    void reloadFromCloud();
                  }}
                >
                  서버 최신 불러오기 (권장)
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Save New / Save-As Design Dialog */}
        {saveDesignModal && (
          <div className="modal-backdrop center" onPointerDown={() => setSaveDesignModal(null)}>
            <div className="confirm-modal" onPointerDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
              <h3>{saveDesignModal.mode === 'save-as' ? '다른 이름으로 저장' : '새 디자인으로 저장'}</h3>
              <p>
                {saveDesignModal.mode === 'save-as'
                  ? '기존 디자인 원본은 그대로 두고, 내 디자인 목록에 새 항목으로 저장합니다.'
                  : '내 디자인 목록에 새 항목으로 저장합니다. 기본 제공 템플릿 원본은 변경되지 않습니다.'}
              </p>
              <div className="cd-form" style={{ marginTop: 10 }}>
                <label className="cd-field">
                  <span>디자인 이름</span>
                  <input
                    type="text"
                    value={saveDesignModal.name}
                    placeholder="예: 2027 기본 주보 디자인"
                    autoFocus
                    onChange={(e) => setSaveDesignModal((cur) => (cur ? { ...cur, name: e.target.value } : null))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') confirmSaveNewDesign();
                    }}
                  />
                </label>
                <div className="cd-field">
                  <span>시즌 태그</span>
                  <div className="season-pills">
                    {DESIGN_SEASONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={saveDesignModal.season === s ? 'active' : ''}
                        onClick={() => setSaveDesignModal((cur) => (cur ? { ...cur, season: s } : null))}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="check-row" style={{ marginTop: 4 }}>
                  <input
                    type="checkbox"
                    checked={saveDesignModal.applyToActive}
                    onChange={(e) =>
                      setSaveDesignModal((cur) => (cur ? { ...cur, applyToActive: e.target.checked } : null))
                    }
                  />
                  <span>저장과 동시에 현재 주보 디자인으로 바로 적용 (발행된 지난 주보는 기존 스냅샷 유지)</span>
                </label>
              </div>
              <div className="confirm-actions">
                <button type="button" className="btn-sm" onClick={() => setSaveDesignModal(null)}>
                  취소
                </button>
                <button type="button" className="btn-sm primary-sm" onClick={confirmSaveNewDesign}>
                  저장
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Unsaved Design Changes Leave Guard Dialog */}
        {pendingLeaveAction && designDraft && (
          <div className="modal-backdrop center" onPointerDown={() => setPendingLeaveAction(null)}>
            <div className="confirm-modal" onPointerDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
              <h3>저장하지 않은 디자인 변경사항이 있습니다</h3>
              <p>
                <strong>&ldquo;{designDraft.name}&rdquo;</strong> 편집 내용을 저장하지 않고 이동하면 수정한 배치가
                사라집니다.
              </p>
              <div className="confirm-actions">
                <button type="button" className="btn-sm" onClick={() => setPendingLeaveAction(null)}>
                  계속 편집
                </button>
                <button
                  type="button"
                  className="btn-sm"
                  onClick={() => {
                    const next = pendingLeaveAction;
                    setPendingLeaveAction(null);
                    if (designDraftRef.current) {
                      designDraftRef.current = { ...designDraftRef.current, dirty: false };
                    }
                    next();
                  }}
                >
                  저장 안 하고 나가기
                </button>
                {designDraft.sourceKind === 'existing' ? (
                  <button
                    type="button"
                    className="btn-sm primary-sm"
                    onClick={() => {
                      const next = pendingLeaveAction;
                      setPendingLeaveAction(null);
                      handleOverwriteDesign(false);
                      next();
                    }}
                  >
                    덮어쓰기 저장 후 이동
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-sm primary-sm"
                    onClick={() => {
                      const next = pendingLeaveAction;
                      setPendingLeaveAction(null);
                      openSaveDesignModal('save-new', next);
                    }}
                  >
                    새 디자인으로 저장
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Template Overwrite Confirmation Dialog */}
        {pendingTemplate && (
          <div className="modal-backdrop center" onPointerDown={() => setPendingTemplate(null)}>
            <div className="confirm-modal" onPointerDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
              <h3>현재 디자인이 바뀝니다</h3>
              <p>
                <strong>&ldquo;{pendingTemplate.name}&rdquo;</strong> 템플릿을 적용하면 바깥면·안쪽면의 현재 도형과 배치가 새 디자인으로 교체됩니다.
                입력하신 교회 정보와 주보 글자 내용은 그대로 유지됩니다.
              </p>
              <div className="confirm-actions">
                <button type="button" className="btn-sm" onClick={() => setPendingTemplate(null)}>
                  취소
                </button>
                {pendingTemplate.kind === 'builtin' && (
                  <button
                    type="button"
                    className="btn-sm"
                    onClick={() => {
                      handleSwapPalette(pendingTemplate.id);
                      setPendingTemplate(null);
                    }}
                  >
                    배치 유지 · 색감만 바꾸기
                  </button>
                )}
                <button type="button" className="btn-sm primary-sm" onClick={confirmApplyTemplate}>
                  디자인 교체 적용
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Next Week Creation Confirmation Dialog */}
        {pendingNextWeek && (
          <div className="modal-backdrop center" onPointerDown={() => setPendingNextWeek(null)}>
            <div className="confirm-modal" onPointerDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
              <h3>다음 주 주보를 만들까요?</h3>
              <p>
                <strong>
                  {pendingNextWeek.date} ({pendingNextWeek.issue})
                </strong>{' '}
                새 주보를 생성합니다. 지난 주보는 그대로 보관됩니다.
              </p>
              {pendingNextWeek.changes.length > 0 && (
                <ul className="confirm-preview-list" aria-label="자동 순환 로테이션 미리보기">
                  {pendingNextWeek.changes.map((c) => (
                    <li key={c.title}>
                      <span className="cp-label">{c.title}</span>
                      <span className="cp-change">
                        {c.from} → <b>{c.to}</b>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="confirm-subnote">잘못 만들어도 바로 &lsquo;되돌리기&rsquo;로 원복할 수 있습니다.</p>
              <div className="confirm-actions">
                <button type="button" className="btn-sm" onClick={() => setPendingNextWeek(null)}>
                  취소
                </button>
                <button type="button" className="btn-sm primary-sm" onClick={confirmCreateNextWeek}>
                  다음 주 만들기
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Bulletin Delete Confirmation Dialog (with optional rotation rollback for latest week) */}
        {pendingDeleteBulletin && (
          <div className="modal-backdrop center" onPointerDown={() => setPendingDeleteBulletin(null)}>
            <div className="confirm-modal" onPointerDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
              <h3>주보를 삭제할까요?</h3>
              <p>
                <strong>
                  {pendingDeleteBulletin.date} ({pendingDeleteBulletin.issue})
                </strong>{' '}
                주보를 삭제합니다.
                {pendingDeleteBulletin.isLatest && pendingDeleteBulletin.prevDate && (
                  <>
                    <br />
                    가장 최근 주보이므로 Auto 로테이션 순번도 이전 주보(
                    <strong>{pendingDeleteBulletin.prevDate}</strong>) 기준으로 함께 되돌릴 수 있습니다.
                  </>
                )}
              </p>
              <div className="confirm-actions">
                <button type="button" className="btn-sm" onClick={() => setPendingDeleteBulletin(null)}>
                  취소
                </button>
                {pendingDeleteBulletin.isLatest ? (
                  <>
                    <button type="button" className="btn-sm" onClick={() => confirmDeleteBulletin(false)}>
                      주보만 삭제
                    </button>
                    <button
                      type="button"
                      className="btn-sm primary-sm"
                      onClick={() => confirmDeleteBulletin(true)}
                    >
                      주보 삭제 · 로테이션도 되돌리기
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn-sm primary-sm"
                    onClick={() => confirmDeleteBulletin(false)}
                  >
                    삭제
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {toast && (
          <div className="studio-toast" role="status" aria-live="polite">
            <span>{toast.message}</span>
            {toast.actionLabel && toast.onAction && (
              <button type="button" className="studio-toast-action" onClick={toast.onAction}>
                {toast.actionLabel}
              </button>
            )}
          </div>
        )}
      </div>

      {isPrinting && (
        <div className="print-only-sheets">
          {(printOverride?.pages ?? doc.pages).map((p, idx) => {
            const offX = printOverride?.offset ? printOverride.offset.x : doc.backOffsetX;
            const offY = printOverride?.offset ? printOverride.offset.y : doc.backOffsetY;
            return (
              <div key={p.id} className="print-sheet" style={{ background: p.bg }}>
                {isRenderableImage(p.bgImage) && (
                  <div
                    className="sheet-bg-img"
                    style={{ backgroundImage: `url(${p.bgImage})`, opacity: p.bgImageOpacity ?? 0.25 }}
                  />
                )}
                <div
                  className="print-sheet-inner"
                  style={idx === 1 && (offX || offY) ? { transform: `translate(${offX}mm, ${offY}mm)` } : undefined}
                >
                  {p.elements.map((el) => (
                    <ElementNode key={el.id} el={el} data={doc.data} interactive={false} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
