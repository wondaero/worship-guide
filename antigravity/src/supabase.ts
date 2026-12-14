import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import type { ChurchInfoData, RotationGroup, StudioDoc, WeeklyBulletin } from './types';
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

/* ---------- Auth Helpers ---------- */

export async function getAdminSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session ?? null;
}

export async function signInAdmin(email: string, password: string): Promise<{ error: string }> {
  if (!supabase) return { error: 'Supabase 환경변수가 설정되지 않았습니다.' };
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  return { error: error ? error.message : '' };
}

export async function signOutAdmin(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export function subscribeAuth(cb: (session: Session | null) => void): () => void {
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange((_event, session) => cb(session));
  return () => data.subscription.unsubscribe();
}

/* ---------- Cloud Sync Helpers (Admin & Public Viewer) ---------- */

export interface PublicBulletinPayload {
  church: ChurchInfoData;
  bulletin: WeeklyBulletin;
  history: Array<{ id: string; slug: string; date: string; issue: string; title: string }>;
  palette: string[];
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
): Promise<PublicBulletinPayload | null> {
  if (!supabase) return null;
  try {
    const [churchRes, designRes, listRes] = await Promise.all([
      supabase.from('church_settings').select('data').eq('id', 'default').maybeSingle(),
      supabase.from('designs').select('palette').eq('id', 'active').maybeSingle(),
      supabase
        .from('bulletins')
        .select('id, slug, service_date, issue_no, status, content, vars, published_at, updated_at')
        .eq('status', 'published')
        .order('service_date', { ascending: false })
        .limit(60),
    ]);
    if (listRes.error || !listRes.data || listRes.data.length === 0) return null;

    const all = listRes.data.map((r) => rowToBulletin(r as Record<string, unknown>));
    const target = slug ? all.find((b) => b.slug === slug) ?? all[0] : all[0];
    const church = (churchRes.data?.data ?? {}) as ChurchInfoData;
    const palette = Array.isArray(designRes.data?.palette) ? (designRes.data.palette as string[]) : ['#6E7F5E', '#A85C3A', '#FBFAF6', '#2D2A26'];

    return {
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
    };
  } catch {
    return null;
  }
}

/** 관리자 전체 문서 불러오기 (로그인 세션 필요) */
export async function fetchAdminDocFromCloud(fallbackDoc: StudioDoc): Promise<StudioDoc | null> {
  if (!supabase) return null;
  try {
    const [churchRes, rotRes, designRes, bulRes] = await Promise.all([
      supabase.from('church_settings').select('data, updated_at').eq('id', 'default').maybeSingle(),
      supabase.from('rotation_groups').select('*').order('sort_order', { ascending: true }),
      supabase.from('designs').select('*').eq('id', 'active').maybeSingle(),
      supabase.from('bulletins').select('*').order('service_date', { ascending: false }).limit(120),
    ]);

    if (!churchRes.data && !designRes.data && (!bulRes.data || bulRes.data.length === 0)) {
      return null;
    }

    const church: ChurchInfoData = churchRes.data?.data
      ? { ...fallbackDoc.church, ...(churchRes.data.data as Partial<ChurchInfoData>) }
      : fallbackDoc.church;

    const rotations: RotationGroup[] =
      rotRes.data && rotRes.data.length > 0
        ? rotRes.data.map((r) => ({
            id: String(r.id),
            title: String(r.title),
            members: Array.isArray(r.members) ? (r.members as string[]) : [],
            activeIndex: typeof r.active_index === 'number' ? r.active_index : 0,
            auto: Boolean(r.auto),
          }))
        : fallbackDoc.rotations;

    const bulletins: WeeklyBulletin[] =
      bulRes.data && bulRes.data.length > 0
        ? bulRes.data.map((r) => rowToBulletin(r as Record<string, unknown>))
        : fallbackDoc.bulletins;

    const active = bulletins[0];
    const d = designRes.data as Record<string, unknown> | null;

    return {
      ...fallbackDoc,
      templateId: d?.template_id ? String(d.template_id) : fallbackDoc.templateId,
      format: d?.layout_type === 'bifold-a4' ? 'bifold-a4' : fallbackDoc.format,
      foldWidths: Array.isArray(d?.fold_widths) ? (d.fold_widths as [number, number, number]) : fallbackDoc.foldWidths,
      safeMargin: typeof d?.safe_margin_mm === 'number' ? d.safe_margin_mm : fallbackDoc.safeMargin,
      backOffsetX: typeof d?.back_offset_x === 'number' ? d.back_offset_x : fallbackDoc.backOffsetX,
      backOffsetY: typeof d?.back_offset_y === 'number' ? d.back_offset_y : fallbackDoc.backOffsetY,
      palette: Array.isArray(d?.palette) ? (d.palette as string[]) : fallbackDoc.palette,
      pages: Array.isArray(d?.pages) && d.pages.length > 0 ? (d.pages as StudioDoc['pages']) : fallbackDoc.pages,
      customTemplates: Array.isArray(d?.custom_templates)
        ? (d.custom_templates as StudioDoc['customTemplates'])
        : fallbackDoc.customTemplates,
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
    };
  } catch {
    return null;
  }
}

/** 관리자 문서를 Supabase 4개 테이블에 동기화 저장 */
export async function syncAdminDocToCloud(doc: StudioDoc): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false };
  const session = await getAdminSession();
  if (!session) return { ok: false, error: '관리자 로그인이 필요합니다.' };

  try {
    const nowIso = new Date().toISOString();

    const churchUpsert = supabase.from('church_settings').upsert({
      id: 'default',
      data: doc.church,
      updated_at: nowIso,
    });

    const designUpsert = supabase.from('designs').upsert({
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
    });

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
      ? supabase.from('rotation_groups').upsert(rotRows, { onConflict: 'id' })
      : Promise.resolve({ error: null });

    const bulletinRows = doc.bulletins.map((b) => ({
      slug: b.slug,
      service_date: b.date || new Date().toISOString().slice(0, 10),
      issue_no: b.issue,
      status: b.status,
      design_id: 'active',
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
      updated_at: new Date(b.updatedAt || Date.now()).toISOString(),
    }));

    const bulUpsert = bulletinRows.length
      ? supabase.from('bulletins').upsert(bulletinRows, { onConflict: 'slug' })
      : Promise.resolve({ error: null });

    const [r1, r2, r3, r4] = await Promise.all([churchUpsert, designUpsert, rotUpsert, bulUpsert]);
    const err = r1.error || r2.error || r3.error || r4.error;
    if (err) return { ok: false, error: err.message };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : '클라우드 저장 오류' };
  }
}

/** 배경/업로드 이미지를 Supabase Storage 버킷에 업로드하고 공개 URL 반환 (미연결 시 null) */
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
