-- ============================================================
-- Antigravity 교회 주보 스튜디오 — Supabase 초기 스키마 & RLS 정책
-- Supabase Dashboard > SQL Editor 에 그대로 붙여넣어 1회 실행하세요.
-- ============================================================

-- 1) 교회 고정 정보 (단일 행: id = 'default')
create table if not exists public.church_settings (
  id text primary key default 'default',
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 2) 동적 로테이션 기준표 ({{타이틀}} 변수 소스)
create table if not exists public.rotation_groups (
  id text primary key,
  title text not null unique,
  members jsonb not null default '[]'::jsonb,
  active_index integer not null default 0,
  auto boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

-- 3) 시즌 디자인 & 저장된 템플릿 (데이터와 독립 — 좌표·도형·스타일 1건 보관)
create table if not exists public.designs (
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
create table if not exists public.bulletins (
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

create index if not exists idx_bulletins_date_desc on public.bulletins (service_date desc);
create index if not exists idx_bulletins_status_slug on public.bulletins (status, slug);

-- ============================================================
-- Row Level Security (RLS)
-- - 교인 뷰어(anon): 공개된 주보(published), 교회 고정정보, 활성 디자인만 SELECT 가능
-- - 관리자(authenticated): 모든 테이블 SELECT / INSERT / UPDATE / DELETE 가능
-- ============================================================
alter table public.church_settings enable row level security;
alter table public.rotation_groups enable row level security;
alter table public.designs enable row level security;
alter table public.bulletins enable row level security;

-- church_settings
drop policy if exists "public_read_church" on public.church_settings;
create policy "public_read_church" on public.church_settings
  for select using (true);

drop policy if exists "admin_write_church" on public.church_settings;
create policy "admin_write_church" on public.church_settings
  for all to authenticated using (true) with check (true);

-- rotation_groups (관리자 전용; 교인은 bulletin.vars 스냅샷만 열람)
drop policy if exists "admin_all_rotations" on public.rotation_groups;
create policy "admin_all_rotations" on public.rotation_groups
  for all to authenticated using (true) with check (true);

-- designs
drop policy if exists "public_read_designs" on public.designs;
create policy "public_read_designs" on public.designs
  for select using (true);

drop policy if exists "admin_write_designs" on public.designs;
create policy "admin_write_designs" on public.designs
  for all to authenticated using (true) with check (true);

-- bulletins
drop policy if exists "public_read_published_bulletins" on public.bulletins;
create policy "public_read_published_bulletins" on public.bulletins
  for select to anon using (status = 'published');

drop policy if exists "admin_all_bulletins" on public.bulletins;
create policy "admin_all_bulletins" on public.bulletins
  for all to authenticated using (true) with check (true);

-- ============================================================
-- Storage 버킷 (배경 이미지 · 업로드 사진)
-- ============================================================
insert into storage.buckets (id, name, public)
values ('bulletin-assets', 'bulletin-assets', true)
on conflict (id) do nothing;

drop policy if exists "public_read_assets" on storage.objects;
create policy "public_read_assets" on storage.objects
  for select using (bucket_id = 'bulletin-assets');

drop policy if exists "admin_write_assets" on storage.objects;
create policy "admin_write_assets" on storage.objects
  for insert to authenticated with check (bucket_id = 'bulletin-assets');

drop policy if exists "admin_update_assets" on storage.objects;
create policy "admin_update_assets" on storage.objects
  for update to authenticated using (bucket_id = 'bulletin-assets');

drop policy if exists "admin_delete_assets" on storage.objects;
create policy "admin_delete_assets" on storage.objects
  for delete to authenticated using (bucket_id = 'bulletin-assets');
