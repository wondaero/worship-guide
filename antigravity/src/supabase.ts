import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import type { ChurchInfoData, RotationGroup, StudioDoc, StudioEl, StudioPage, WeeklyBulletin } from './types';
import { formatSlugFromDate, snapshotRotationVars } from './vars';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

/** Cache mapping uploaded data URLs to their public Supabase Storage URL to avoid duplicate uploads */
const uploadedDataUrlCache = new Map<string, string>();

/** Shared Supabase DB table names — prefixed with `bulletin_` to avoid colliding with `biew` tables */
const TABLES = {
  church: 'bulletin_church',
  rotations: 'bulletin_rotations',
  designs: 'bulletin_designs',
  issues: 'bulletin_issues',
} as const;

/* ---------- Auth Helpers ---------- */

const LOGIN_DOMAIN = 'jv.jv';

/** 아이디만 입력하면 @jv.jv 도메인을 자동 부착하고, '@'가 있으면 전체 이메일 그대로 사용 */
export function toLoginEmail(idOrEmail: string): string {
  const v = idOrEmail.trim().toLowerCase();
  if (!v) return '';
  return v.includes('@') ? v : `${v}@${LOGIN_DOMAIN}`;
}

/** DB RLS(public.is_bulletin_admin)와 동일한 역할 체크 — biew 전용 스태프('staff') 로그인 차단 */
export function isBulletinAdminSession(session: Session | null): boolean {
  if (!session?.user) return false;
  const meta = (session.user.app_metadata ?? {}) as Record<string, unknown>;
  const role = typeof meta.role === 'string' ? meta.role : '';
  if (role === 'admin' || role === 'bulletin') return true;
  if (Array.isArray(meta.apps) && meta.apps.includes('bulletin')) return true;
  return false;
}

export async function getAdminSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const sess = data.session ?? null;
  return isBulletinAdminSession(sess) ? sess : null;
}

export async function signInAdmin(idOrEmail: string, password: string): Promise<{ error: string }> {
  if (!supabase) return { error: 'Supabase 환경변수가 설정되지 않았습니다.' };
  const email = toLoginEmail(idOrEmail);
  if (!email) return { error: '아이디 또는 이메일을 입력해 주세요.' };
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return {
      error: /invalid login credentials/i.test(error.message)
        ? '아이디 또는 비밀번호가 맞지 않습니다.'
        : error.message,
    };
  }
  if (!isBulletinAdminSession(data.session ?? null)) {
    await supabase.auth.signOut();
    return { error: '주보 관리자 권한이 없는 계정입니다.' };
  }
  return { error: '' };
}

export async function signOutAdmin(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export function subscribeAuth(cb: (session: Session | null) => void): () => void {
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    cb(isBulletinAdminSession(session) ? session : null);
  });
  return () => data.subscription.unsubscribe();
}

/* ---------- Storage Image Upload Helpers ---------- */

function isHeavyRasterDataUrl(val: string | undefined): val is string {
  return !!val && val.startsWith('data:image/') && val.length > 2048;
}

function dataUrlToBlob(dataUrl: string): { blob: Blob; ext: string } {
  const [header, b64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:(image\/[a-zA-Z0-9.+-]+);base64/);
  const mime = mimeMatch?.[1] || 'image/jpeg';
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : mime === 'image/svg+xml' ? 'svg' : 'jpg';
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return { blob: new Blob([bytes], { type: mime }), ext };
}

/**
 * Uploads a resized data URL to Supabase Storage (`bulletin-assets`) and returns its public URL.
 * Returns the original `dataUrl` unchanged if Supabase is unconfigured, unauthenticated, or upload fails.
 */
export async function uploadDataUrlToCloudStorage(dataUrl: string, prefix = 'img'): Promise<string> {
  if (!supabase || !isHeavyRasterDataUrl(dataUrl)) return dataUrl;
  const cached = uploadedDataUrlCache.get(dataUrl);
  if (cached) return cached;

  const session = await getAdminSession();
  if (!session) return dataUrl;

  try {
    const { blob, ext } = dataUrlToBlob(dataUrl);
    const path = `uploads/${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const { error } = await supabase.storage.from('bulletin-assets').upload(path, blob, {
      cacheControl: '31536000',
      contentType: blob.type,
      upsert: false,
    });
    if (error) return dataUrl;
    const { data } = supabase.storage.from('bulletin-assets').getPublicUrl(path);
    const url = data.publicUrl || dataUrl;
    if (url !== dataUrl) uploadedDataUrlCache.set(dataUrl, url);
    return url;
  } catch {
    return dataUrl;
  }
}

async function offloadElsImages(els: StudioEl[]): Promise<StudioEl[]> {
  return Promise.all(
    els.map(async (el) => {
      let next = el;
      if (isHeavyRasterDataUrl(el.src)) {
        const url = await uploadDataUrlToCloudStorage(el.src, 'el');
        if (url !== el.src) next = { ...next, src: url };
      }
      if (el.children) {
        const kids = await offloadElsImages(el.children);
        if (kids !== el.children) next = { ...next, children: kids };
      }
      return next;
    }),
  );
}

async function offloadPagesImages(pages: StudioPage[]): Promise<StudioPage[]> {
  return Promise.all(
    pages.map(async (p) => {
      const nextBg = isHeavyRasterDataUrl(p.bgImage)
        ? await uploadDataUrlToCloudStorage(p.bgImage, 'bg')
        : p.bgImage;
      const nextEls = await offloadElsImages(p.elements);
      if (nextBg === p.bgImage && nextEls === p.elements) return p;
      return { ...p, bgImage: nextBg, elements: nextEls };
    }),
  );
}

/** Replaces any remaining heavy base64 images in doc with Supabase Storage public URLs before DB upsert */
async function offloadDocImagesToStorage(doc: StudioDoc): Promise<{ doc: StudioDoc; changed: boolean }> {
  const nextPages = await offloadPagesImages(doc.pages);
  const nextUploads = await Promise.all(
    doc.uploads.map(async (u) => {
      if (!isHeavyRasterDataUrl(u.src)) return u;
      const url = await uploadDataUrlToCloudStorage(u.src, 'up');
      return url === u.src ? u : { ...u, src: url };
    }),
  );
  const nextCustomTemplates = doc.customTemplates
    ? await Promise.all(
        doc.customTemplates.map(async (ct) => ({
          ...ct,
          pages: await offloadPagesImages(ct.pages),
        })),
      )
    : doc.customTemplates;
  let nextDesignSnapshots = doc.designSnapshots;
  let snapChanged = false;
  if (doc.designSnapshots) {
    const entries = await Promise.all(
      Object.entries(doc.designSnapshots).map(async ([k, snap]) => {
        const offPages = await offloadPagesImages(snap.pages);
        if (offPages.some((p, i) => p !== snap.pages[i])) snapChanged = true;
        return [k, { ...snap, pages: offPages }] as const;
      }),
    );
    nextDesignSnapshots = Object.fromEntries(entries);
  }

  const changed =
    nextPages.some((p, i) => p !== doc.pages[i]) ||
    nextUploads.some((u, i) => u !== doc.uploads[i]) ||
    Boolean(nextCustomTemplates?.some((ct, i) => ct.pages !== doc.customTemplates?.[i]?.pages)) ||
    snapChanged;

  if (!changed) return { doc, changed: false };
  return {
    doc: {
      ...doc,
      pages: nextPages,
      uploads: nextUploads,
      customTemplates: nextCustomTemplates,
      designSnapshots: nextDesignSnapshots,
    },
    changed: true,
  };
}

/* ---------- Cloud Sync Helpers (Admin & Public Viewer) ---------- */

export interface PublicBulletinPayload {
  church: ChurchInfoData;
  bulletin: WeeklyBulletin;
  history: Array<{ id: string; slug: string; date: string; issue: string; title: string }>;
  palette: string[];
}

export type PublicBulletinFetchResult =
  | { status: 'ok'; payload: PublicBulletinPayload }
  | { status: 'empty' }
  | { status: 'error'; error: string };

export type AdminCloudFetchResult =
  | { status: 'ok'; doc: StudioDoc; serverUpdatedAt: number }
  | { status: 'empty'; serverUpdatedAt: number }
  | { status: 'error'; error: string };

export interface CloudSyncResult {
  ok: boolean;
  conflict?: boolean;
  serverUpdatedAt?: number;
  error?: string;
  offloadedDoc?: StudioDoc;
}

function parseIsoMs(val: unknown): number {
  if (!val) return 0;
  const ms = Date.parse(String(val));
  return Number.isFinite(ms) ? ms : 0;
}

function maxServerMs(rows: Array<{ updated_at?: unknown } | null | undefined>): number {
  let max = 0;
  for (const r of rows) {
    const ms = parseIsoMs(r?.updated_at);
    if (ms > max) max = ms;
  }
  return max;
}

/** 서버 4개 테이블의 최신 updated_at만 초경량 조회 (다기기 덮어쓰기 충돌 감지용) */
async function fetchCloudLatestTimestampMs(): Promise<number | null> {
  if (!supabase) return null;
  try {
    const [c, r, d, b] = await Promise.all([
      supabase.from(TABLES.church).select('updated_at').order('updated_at', { ascending: false }).limit(1),
      supabase.from(TABLES.rotations).select('updated_at').order('updated_at', { ascending: false }).limit(1),
      supabase.from(TABLES.designs).select('updated_at').order('updated_at', { ascending: false }).limit(1),
      supabase.from(TABLES.issues).select('updated_at').order('updated_at', { ascending: false }).limit(1),
    ]);
    if (c.error || r.error || d.error || b.error) return null;
    return maxServerMs([c.data?.[0], r.data?.[0], d.data?.[0], b.data?.[0]]);
  } catch {
    return null;
  }
}

function rowToBulletin(row: Record<string, unknown>): WeeklyBulletin {
  const content = (row.content || {}) as Partial<WeeklyBulletin>;
  const date = String(row.service_date || content.date || '');
  return {
    id: String(row.id || ''),
    slug: String(row.slug || formatSlugFromDate(date)),
    date,
    issue: String(row.issue_no ?? content.issue ?? ''),
    status: row.status === 'published' ? 'published' : 'draft',
    designId: row.design_id ? String(row.design_id) : 'active',
    vars: (row.vars && typeof row.vars === 'object' ? row.vars : {}) as Record<string, string>,
    sermon: content.sermon ?? { series: '', title: '', scripture: '', preacher: '' },
    services: Array.isArray(content.services) ? content.services : [],
    news: Array.isArray(content.news) ? content.news : [],
    serveNext: Array.isArray(content.serveNext) ? content.serveNext : [],
    cleaning: Array.isArray(content.cleaning) ? content.cleaning : [],
    message: content.message ?? { title: '', body: '' },
    publishedAt: row.published_at ? Date.parse(String(row.published_at)) : undefined,
    updatedAt: row.updated_at ? Date.parse(String(row.updated_at)) : Date.now(),
  };
}

/** 교인용 공개 뷰어 (/view/:slug) — 로그인 없이 published 주보만 조회 */
export async function fetchPublicBulletinFromCloud(
  slug?: string,
): Promise<PublicBulletinFetchResult> {
  if (!supabase) return { status: 'empty' };
  try {
    const [churchRes, designRes, listRes] = await Promise.all([
      supabase.from(TABLES.church).select('data').eq('id', 'default').maybeSingle(),
      supabase.from(TABLES.designs).select('id, palette'),
      supabase
        .from(TABLES.issues)
        .select('id, slug, service_date, issue_no, status, design_id, content, vars, published_at, updated_at')
        .eq('status', 'published')
        .order('service_date', { ascending: false })
        .limit(60),
    ]);
    const err = listRes.error || churchRes.error || designRes.error;
    if (err) return { status: 'error', error: err.message };
    if (!listRes.data || listRes.data.length === 0) return { status: 'empty' };

    const all = listRes.data.map((r) => rowToBulletin(r as Record<string, unknown>));
    const target = slug ? all.find((b) => b.slug === slug) ?? all[0] : all[0];
    const church = (churchRes.data?.data ?? {}) as ChurchInfoData;
    const designRows = (designRes.data ?? []) as Array<{ id: string; palette?: unknown }>;
    const matchedDesign =
      designRows.find((d) => d.id === target.designId) ??
      designRows.find((d) => d.id === 'active') ??
      designRows[0];
    const palette = Array.isArray(matchedDesign?.palette)
      ? (matchedDesign.palette as string[])
      : ['#6E7F5E', '#A85C3A', '#FBFAF6', '#2D2A26'];

    return {
      status: 'ok',
      payload: {
        church,
        bulletin: target,
        history: all.map((b) => ({
          id: b.id,
          slug: b.slug,
          date: b.date,
          issue: b.issue,
          title: b.sermon.title || '주일예배 주보',
        })),
        palette,
      },
    };
  } catch (e) {
    return { status: 'error', error: e instanceof Error ? e.message : '네트워크 오류' };
  }
}

/** 관리자 전체 문서 불러오기 (로그인 세션 필요) — 에러 없는 빈 DB일 때만 empty 반환 */
export async function fetchAdminDocFromCloud(fallbackDoc: StudioDoc): Promise<AdminCloudFetchResult> {
  if (!supabase) return { status: 'error', error: 'Supabase 미설정' };
  try {
    const [churchRes, rotRes, designRes, bulRes] = await Promise.all([
      supabase.from(TABLES.church).select('data, updated_at').eq('id', 'default').maybeSingle(),
      supabase.from(TABLES.rotations).select('*').order('sort_order', { ascending: true }),
      supabase.from(TABLES.designs).select('*').limit(50),
      supabase.from(TABLES.issues).select('*').order('service_date', { ascending: false }).limit(200),
    ]);

    const err = churchRes.error || rotRes.error || designRes.error || bulRes.error;
    if (err) {
      return { status: 'error', error: err.message };
    }

    const designRows = (designRes.data ?? []) as Array<Record<string, unknown>>;
    const hasRots = Boolean(rotRes.data && rotRes.data.length > 0);
    const hasBuls = Boolean(bulRes.data && bulRes.data.length > 0);
    if (!churchRes.data && designRows.length === 0 && !hasRots && !hasBuls) {
      return { status: 'empty', serverUpdatedAt: 0 };
    }

    const serverUpdatedAt = maxServerMs([
      churchRes.data as { updated_at?: unknown } | null,
      ...(rotRes.data ?? []),
      ...designRows,
      ...(bulRes.data ?? []),
    ]);

    const church: ChurchInfoData = churchRes.data?.data
      ? { ...fallbackDoc.church, ...(churchRes.data.data as Partial<ChurchInfoData>) }
      : fallbackDoc.church;

    const rotations: RotationGroup[] = hasRots
      ? rotRes.data!.map((r) => ({
          id: String(r.id),
          title: String(r.title),
          members: Array.isArray(r.members) ? (r.members as string[]) : [],
          activeIndex: typeof r.active_index === 'number' ? r.active_index : 0,
          auto: Boolean(r.auto),
        }))
      : fallbackDoc.rotations;

    const bulletins: WeeklyBulletin[] = hasBuls
      ? bulRes.data!.map((r) => rowToBulletin(r as Record<string, unknown>))
      : fallbackDoc.bulletins;

    const active = bulletins[0];
    const d = designRows.find((row) => row.id === 'active') ?? designRows[0] ?? null;

    const designSnapshots: NonNullable<StudioDoc['designSnapshots']> = {};
    for (const row of designRows) {
      const id = String(row.id || '');
      if (!id || id === 'active') continue;
      if (!Array.isArray(row.pages) || row.pages.length === 0) continue;
      designSnapshots[id] = {
        id,
        name: String(row.name || '시즌 디자인'),
        templateId: String(row.template_id || fallbackDoc.templateId),
        format: row.layout_type === 'bifold-a4' ? 'bifold-a4' : 'trifold-a4',
        foldWidths: Array.isArray(row.fold_widths)
          ? (row.fold_widths as [number, number, number])
          : fallbackDoc.foldWidths,
        safeMargin: typeof row.safe_margin_mm === 'number' ? row.safe_margin_mm : fallbackDoc.safeMargin,
        backOffsetX: typeof row.back_offset_x === 'number' ? row.back_offset_x : 0,
        backOffsetY: typeof row.back_offset_y === 'number' ? row.back_offset_y : 0,
        palette: Array.isArray(row.palette) ? (row.palette as string[]) : fallbackDoc.palette,
        pages: row.pages as StudioDoc['pages'],
        savedAt: parseIsoMs(row.updated_at) || Date.now(),
      };
    }

    const resolvedPages =
      Array.isArray(d?.pages) && d.pages.length > 0 ? (d.pages as StudioDoc['pages']) : fallbackDoc.pages;
    const resolvedPalette = Array.isArray(d?.palette) ? (d.palette as string[]) : fallbackDoc.palette;
    const loadedCustomTemplates = Array.isArray(d?.custom_templates)
      ? ([...(d.custom_templates as NonNullable<StudioDoc['customTemplates']>)].map((ct) => ({
          ...ct,
          updatedAt: ct.updatedAt ?? ct.createdAt,
        })))
      : [...(fallbackDoc.customTemplates ?? [])];
    let resolvedTemplateId = d?.template_id ? String(d.template_id) : fallbackDoc.templateId;
    if (!loadedCustomTemplates.some((ct) => ct.id === resolvedTemplateId)) {
      const yearPrefix = active.date?.slice(0, 4) || String(new Date().getFullYear());
      const migratedId = 'custom-active-migrated';
      const ts = serverUpdatedAt || Date.now();
      loadedCustomTemplates.unshift({
        id: migratedId,
        name: `${yearPrefix} 사용 중인 주보 디자인`,
        season: '일반주일',
        palette: [...resolvedPalette],
        pages: structuredClone(resolvedPages),
        baseTemplateId: resolvedTemplateId,
        createdAt: ts,
        updatedAt: ts,
      });
      resolvedTemplateId = migratedId;
    }

    return {
      status: 'ok',
      serverUpdatedAt,
      doc: {
        ...fallbackDoc,
        templateId: resolvedTemplateId,
        format: d?.layout_type === 'bifold-a4' ? 'bifold-a4' : fallbackDoc.format,
        foldWidths: Array.isArray(d?.fold_widths) ? (d.fold_widths as [number, number, number]) : fallbackDoc.foldWidths,
        safeMargin: typeof d?.safe_margin_mm === 'number' ? d.safe_margin_mm : fallbackDoc.safeMargin,
        backOffsetX: typeof d?.back_offset_x === 'number' ? d.back_offset_x : fallbackDoc.backOffsetX,
        backOffsetY: typeof d?.back_offset_y === 'number' ? d.back_offset_y : fallbackDoc.backOffsetY,
        palette: resolvedPalette,
        pages: resolvedPages,
        designSnapshots,
        customTemplates: loadedCustomTemplates,
        church,
        rotations,
        bulletins,
        activeBulletinId: active.id,
        data: {
          ...church,
          date: active.date,
          issue: active.issue,
          sermon: active.sermon,
          services: active.services,
          news: active.news,
          serveNext: active.serveNext,
          cleaning: active.cleaning,
          message: active.message,
          vars: Object.keys(active.vars || {}).length ? active.vars : snapshotRotationVars(rotations),
        },
        updatedAt: Date.now(),
      },
    };
  } catch (e) {
    return { status: 'error', error: e instanceof Error ? e.message : '클라우드 불러오기 오류' };
  }
}

/**
 * 관리자 문서를 Supabase 4개 테이블에 완전 동기화:
 * 1) 다기기 충돌 감지: 서버의 최신 updated_at이 내 기준 시각보다 최신이면 덮어쓰기 중단 (force=true 시 강제 저장)
 * 2) 무거운 base64 이미지는 Storage 버킷(`bulletin-assets`)으로 자동 업로드해 URL만 저장
 * 3) 로컬에서 삭제된 bulletin_rotations / bulletin_issues 행을 DB에서도 DELETE 처리
 * 4) bulletin_designs에 현재 활성 디자인('active') + 발행 주보가 참조하는 시즌 스냅샷 함께 보관
 */
export async function syncAdminDocToCloud(
  rawDoc: StudioDoc,
  opts?: { expectedServerMs?: number; force?: boolean },
): Promise<CloudSyncResult> {
  if (!supabase) return { ok: false };
  const session = await getAdminSession();
  if (!session) return { ok: false, error: '관리자 로그인이 필요합니다.' };

  try {
    // 0) Optimistic concurrency check against concurrent edits from another device
    if (!opts?.force && opts?.expectedServerMs && opts.expectedServerMs > 0) {
      const remoteLatest = await fetchCloudLatestTimestampMs();
      if (remoteLatest !== null && remoteLatest > opts.expectedServerMs + 1500) {
        return { ok: false, conflict: true, serverUpdatedAt: remoteLatest };
      }
    }

    // 1) Offload any heavy base64 images to Supabase Storage first
    const { doc, changed: imagesOffloaded } = await offloadDocImagesToStorage(rawDoc);
    const nowIso = new Date().toISOString();

    // 2) Delete orphaned bulletin_rotations & bulletin_issues BEFORE upserting
    const [existingRotsRes, existingBulsRes] = await Promise.all([
      supabase.from(TABLES.rotations).select('id'),
      supabase.from(TABLES.issues).select('id'),
    ]);

    const keepRotIds = new Set(doc.rotations.map((r) => r.id));
    const removedRotIds = (existingRotsRes.data ?? [])
      .map((r) => String(r.id))
      .filter((id) => !keepRotIds.has(id));

    const keepBulIds = new Set(doc.bulletins.map((b) => b.id));
    const removedBulIds = (existingBulsRes.data ?? [])
      .map((b) => String(b.id))
      .filter((id) => !keepBulIds.has(id));

    if (removedRotIds.length > 0) {
      const delRot = await supabase.from(TABLES.rotations).delete().in('id', removedRotIds);
      if (delRot.error) return { ok: false, error: delRot.error.message };
    }
    if (removedBulIds.length > 0) {
      const delBul = await supabase.from(TABLES.issues).delete().in('id', removedBulIds);
      if (delBul.error) return { ok: false, error: delBul.error.message };
    }

    // 3) Upsert all 4 tables (including seasonal design snapshots referenced by published bulletins)
    const churchUpsert = supabase.from(TABLES.church).upsert({
      id: 'default',
      data: doc.church,
      updated_at: nowIso,
    });

    const referencedDesignIds = new Set(
      doc.bulletins.map((b) => b.designId).filter((id): id is string => Boolean(id && id !== 'active')),
    );
    const designRows: Array<Record<string, unknown>> = [
      {
        id: 'active',
        name: doc.title || '현재 주보 디자인',
        template_id: doc.templateId,
        is_active: true,
        layout_type: doc.format,
        fold_widths: doc.foldWidths,
        safe_margin_mm: doc.safeMargin,
        back_offset_x: doc.backOffsetX,
        back_offset_y: doc.backOffsetY,
        palette: doc.palette,
        pages: doc.pages,
        custom_templates: doc.customTemplates ?? [],
        updated_at: nowIso,
      },
    ];
    for (const snapId of referencedDesignIds) {
      const snap = doc.designSnapshots?.[snapId];
      if (!snap) continue;
      designRows.push({
        id: snap.id,
        name: snap.name,
        template_id: snap.templateId,
        is_active: false,
        layout_type: snap.format,
        fold_widths: snap.foldWidths,
        safe_margin_mm: snap.safeMargin,
        back_offset_x: snap.backOffsetX,
        back_offset_y: snap.backOffsetY,
        palette: snap.palette,
        pages: snap.pages,
        custom_templates: [],
        updated_at: new Date(snap.savedAt || Date.now()).toISOString(),
      });
    }

    const designUpsert = supabase.from(TABLES.designs).upsert(designRows, { onConflict: 'id' });

    const rotRows = doc.rotations.map((r, idx) => ({
      id: r.id,
      title: r.title,
      members: r.members,
      active_index: r.activeIndex,
      auto: r.auto,
      sort_order: idx,
      updated_at: nowIso,
    }));

    const rotUpsert = rotRows.length
      ? supabase.from(TABLES.rotations).upsert(rotRows, { onConflict: 'id' })
      : Promise.resolve({ error: null });

    const bulletinRows = doc.bulletins.map((b) => ({
      id: b.id,
      slug: b.slug,
      service_date: b.date || new Date().toISOString().slice(0, 10),
      issue_no: b.issue,
      status: b.status,
      design_id: b.designId || 'active',
      content: {
        sermon: b.sermon,
        services: b.services,
        news: b.news,
        serveNext: b.serveNext,
        cleaning: b.cleaning,
        message: b.message,
      },
      vars: b.vars || {},
      published_at: b.status === 'published' ? new Date(b.publishedAt || Date.now()).toISOString() : null,
      updated_at: nowIso,
    }));

    const bulUpsert = bulletinRows.length
      ? supabase.from(TABLES.issues).upsert(bulletinRows, { onConflict: 'id' })
      : Promise.resolve({ error: null });

    const [r1, r2, r3, r4] = await Promise.all([churchUpsert, designUpsert, rotUpsert, bulUpsert]);
    const err = r1.error || r2.error || r3.error || r4.error;
    if (err) return { ok: false, error: err.message };
    return {
      ok: true,
      serverUpdatedAt: Date.parse(nowIso),
      offloadedDoc: imagesOffloaded ? doc : undefined,
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : '클라우드 저장 오류' };
  }
}

/** Upload raw File directly to Supabase Storage (used by upload inputs when logged in) */
export async function uploadAssetToCloudStorage(file: File): Promise<string | null> {
  if (!supabase) return null;
  const session = await getAdminSession();
  if (!session) return null;
  try {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
    const path = `uploads/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const { error } = await supabase.storage.from('bulletin-assets').upload(path, file, {
      cacheControl: '31536000',
      upsert: false,
    });
    if (error) return null;
    const { data } = supabase.storage.from('bulletin-assets').getPublicUrl(path);
    return data.publicUrl || null;
  } catch {
    return null;
  }
}
