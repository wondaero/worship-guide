-- ============================================================
-- Antigravity 교회 주보 스튜디오 — Supabase 초기 스키마 & RLS 정책
-- wondaero/biew 와 같은 Supabase 프로젝트 공용 가능하도록
-- 모든 테이블·인덱스·정책·Storage 버킷을 `bulletin_*` 접두사로 완전 분리합니다.
-- Supabase Dashboard > SQL Editor 에 그대로 붙여넣어 1회 실행하세요.
-- ============================================================

-- 1) 교회 고정 정보 (단일 행: id = 'default')
create table if not exists public.bulletin_church (
  id text primary key default 'default',
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 2) 동적 로테이션 기준표 ({{타이틀}} 변수 소스)
create table if not exists public.bulletin_rotations (
  id text primary key,
  title text not null unique,
  members jsonb not null default '[]'::jsonb,
  active_index integer not null default 0,
  auto boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

-- 3) 시즌 디자인 & 저장된 템플릿 (데이터와 독립 — 좌표·도형·스타일 1건 보관)
create table if not exists public.bulletin_designs (
  id text primary key default 'active',
  name text not null default '현재 주보 디자인',
  template_id text not null default 'olive-classic',
  is_active boolean not null default true,
  layout_type text not null default 'trifold-a4',
  fold_widths jsonb not null default '[97, 100, 100]'::jsonb,
  safe_margin_mm real not null default 5,
  back_offset_x real not null default 0,
  back_offset_y real not null default 0,
  palette jsonb not null default '[]'::jsonb,
  pages jsonb not null default '[]'::jsonb,
  custom_templates jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- 4) 매주 주보 히스토리 (/view/:slug = YYYYMMDD, 예: /view/20250701)
-- id(text PK)로 행을 고정해 임시저장 날짜/slug 변경 시에도 중복 행이 생기지 않습니다.
create table if not exists public.bulletin_issues (
  id text primary key,
  slug text not null unique,
  service_date date not null,
  issue_no text not null default '',
  status text not null default 'draft' check (status in ('draft', 'published')),
  design_id text not null default 'active',
  content jsonb not null default '{}'::jsonb,
  vars jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists idx_bulletin_issues_date_desc on public.bulletin_issues (service_date desc);
create index if not exists idx_bulletin_issues_status_slug on public.bulletin_issues (status, slug);

-- ============================================================
-- 명시적 테이블 권한 (Supabase 최신 기본값 auto_expose 비활성 대비)
-- ============================================================
revoke all on public.bulletin_church from public, anon, authenticated;
revoke all on public.bulletin_rotations from public, anon, authenticated;
revoke all on public.bulletin_designs from public, anon, authenticated;
revoke all on public.bulletin_issues from public, anon, authenticated;

-- anon(교인 뷰어): 공개 읽기 대상 3개 테이블만 SELECT 허용 (rotations 제외)
grant select on public.bulletin_church to anon;
grant select on public.bulletin_designs to anon;
grant select on public.bulletin_issues to anon;

-- authenticated(관리자): 4개 테이블 전체 CRUD 허용 (실제 접근은 아래 RLS 정책으로 제어)
grant select, insert, update, delete on public.bulletin_church to authenticated;
grant select, insert, update, delete on public.bulletin_rotations to authenticated;
grant select, insert, update, delete on public.bulletin_designs to authenticated;
grant select, insert, update, delete on public.bulletin_issues to authenticated;

-- ============================================================
-- 주보 관리자 권한 판별 함수 (RBAC)
-- - app_metadata.role = 'admin' (최고 관리자: biew + 주보 모두 허용)
-- - app_metadata.role = 'bulletin' (주보 전용 담당자)
-- - 또는 app_metadata.apps 배열에 'bulletin' 포함 시 허용
-- - biew 전용 스태프('staff') 등 그 외 계정은 자동 차단
-- ============================================================
create or replace function public.is_bulletin_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') in ('admin', 'bulletin')
      or (
        jsonb_typeof(auth.jwt() -> 'app_metadata' -> 'apps') = 'array'
        and (auth.jwt() -> 'app_metadata' -> 'apps') ? 'bulletin'
      );
$$;

revoke all on function public.is_bulletin_admin() from public, anon;
grant execute on function public.is_bulletin_admin() to authenticated;

-- ============================================================
-- Row Level Security (RLS)
-- - 교인 뷰어(anon): 공개된 주보(published), 교회 고정정보, 활성 디자인만 SELECT 가능
-- - 주보 관리자(is_bulletin_admin()): 모든 bulletin_* 테이블 CRUD 가능
-- - 기타 인증 계정(biew 스태프 등): 쓰기·로테이션·임시저장 열람 차단
-- ============================================================
alter table public.bulletin_church enable row level security;
alter table public.bulletin_rotations enable row level security;
alter table public.bulletin_designs enable row level security;
alter table public.bulletin_issues enable row level security;

-- bulletin_church
drop policy if exists "bulletin_public_read_church" on public.bulletin_church;
create policy "bulletin_public_read_church" on public.bulletin_church
  for select using (true);

drop policy if exists "bulletin_admin_write_church" on public.bulletin_church;
create policy "bulletin_admin_write_church" on public.bulletin_church
  for all to authenticated
  using (public.is_bulletin_admin())
  with check (public.is_bulletin_admin());

-- bulletin_rotations (주보 관리자 전용; 교인은 bulletin_issues.vars 스냅샷만 열람)
drop policy if exists "bulletin_admin_all_rotations" on public.bulletin_rotations;
create policy "bulletin_admin_all_rotations" on public.bulletin_rotations
  for all to authenticated
  using (public.is_bulletin_admin())
  with check (public.is_bulletin_admin());

-- bulletin_designs
drop policy if exists "bulletin_public_read_designs" on public.bulletin_designs;
create policy "bulletin_public_read_designs" on public.bulletin_designs
  for select using (true);

drop policy if exists "bulletin_admin_write_designs" on public.bulletin_designs;
create policy "bulletin_admin_write_designs" on public.bulletin_designs
  for all to authenticated
  using (public.is_bulletin_admin())
  with check (public.is_bulletin_admin());

-- bulletin_issues
drop policy if exists "bulletin_public_read_published_issues" on public.bulletin_issues;
create policy "bulletin_public_read_published_issues" on public.bulletin_issues
  for select to anon using (status = 'published');

drop policy if exists "bulletin_admin_all_issues" on public.bulletin_issues;
create policy "bulletin_admin_all_issues" on public.bulletin_issues
  for all to authenticated
  using (public.is_bulletin_admin())
  with check (public.is_bulletin_admin());

-- ============================================================
-- Storage 버킷 (배경 이미지 · 업로드 사진 — biew와 완전 분리)
-- ============================================================
insert into storage.buckets (id, name, public)
values ('bulletin-assets', 'bulletin-assets', true)
on conflict (id) do nothing;

drop policy if exists "bulletin_assets_public_read" on storage.objects;
create policy "bulletin_assets_public_read" on storage.objects
  for select using (bucket_id = 'bulletin-assets');

drop policy if exists "bulletin_assets_admin_insert" on storage.objects;
create policy "bulletin_assets_admin_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'bulletin-assets' and public.is_bulletin_admin());

drop policy if exists "bulletin_assets_admin_update" on storage.objects;
create policy "bulletin_assets_admin_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'bulletin-assets' and public.is_bulletin_admin());

drop policy if exists "bulletin_assets_admin_delete" on storage.objects;
create policy "bulletin_assets_admin_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'bulletin-assets' and public.is_bulletin_admin());
