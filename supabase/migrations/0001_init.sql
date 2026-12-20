-- LovePDFReader: initial schema (BRD v1.0, section 14.1)
-- Run once in Supabase Dashboard -> SQL Editor.

-- =========================================================
-- PROFILES & ROLES  (BRD 2: Users and roles)
-- =========================================================
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  role text not null default 'reader' check (role in ('admin', 'reader')),
  status text not null default 'active' check (status in ('active', 'disabled')),
  storage_limit_bytes bigint not null default 209715200, -- 200 MB (BR-3.5)
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Users see their own profile; admin sees all. No client-side updates (admin edits go through RPC / Edge Function).
create policy "profiles: read own or admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());

-- Auto-create a profile whenever an auth user is created.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =========================================================
-- DOCUMENTS  (BRD 4: Library)
-- =========================================================
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null,
  storage_path text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 52428800), -- 50 MB (BR-3.6)
  page_count int,
  fingerprint text,
  created_at timestamptz not null default now(),
  last_opened_at timestamptz
);
create index on public.documents (user_id);

alter table public.documents enable row level security;
create policy "documents: own rows" on public.documents
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Enforce per-user storage limit (BR-3.5)
create or replace function public.check_storage_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  used bigint;
  lim bigint;
begin
  select coalesce(sum(size_bytes), 0) into used from public.documents where user_id = new.user_id;
  select storage_limit_bytes into lim from public.profiles where id = new.user_id;
  if used + new.size_bytes > lim then
    raise exception 'Storage limit reached (% MB). Ask the admin for more space.', lim / 1048576;
  end if;
  return new;
end;
$$;

create trigger documents_storage_limit
  before insert on public.documents
  for each row execute function public.check_storage_limit();

-- =========================================================
-- READING PROGRESS & SESSIONS  (BRD 5.2)
-- =========================================================
create table public.reading_progress (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  page int not null default 1,
  position real not null default 0, -- scroll offset within the page, 0..1
  updated_at timestamptz not null default now(),
  primary key (user_id, document_id)
);

create table public.reading_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  duration_seconds int,
  start_page int,
  end_page int
);

-- =========================================================
-- HIGHLIGHTS  (BRD 6)
-- red=Critical, yellow=Do Not Forget, green=Something New, blue=Remember This
-- =========================================================
create table public.highlights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  color text not null check (color in ('red', 'yellow', 'green', 'blue')),
  text text not null,
  page int not null,
  rects jsonb not null, -- [{x,y,w,h}] normalized 0..1 in PDF page space
  chapter text,
  comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.highlights (document_id, page);

-- =========================================================
-- STICKY NOTES  (BRD 7)
-- orange=Critical, green=New & Important, yellow=Do Not Forget
-- =========================================================
create table public.sticky_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  color text not null check (color in ('orange', 'green', 'yellow')),
  header text not null default '',
  body text not null default '',
  page int not null,
  anchor jsonb not null,   -- {x,y} pin point, normalized 0..1
  note_pos jsonb not null, -- {x,y} note box position, normalized 0..1
  folded boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.sticky_notes (document_id, page);

-- =========================================================
-- CHAPTER SUMMARIES  (BRD 9)
-- =========================================================
create table public.chapter_summaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  kind text not null default 'chapter' check (kind in ('chapter', 'concept')),
  title text not null,
  start_page int,
  end_page int,
  content text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.chapter_summaries (document_id);

-- =========================================================
-- USER PREFERENCES  (themes, page mode, sounds)
-- =========================================================
create table public.user_preferences (
  user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  theme text not null default 'paper',
  custom_theme jsonb,
  page_mode text not null default 'single' check (page_mode in ('single', 'double')),
  sounds jsonb,
  updated_at timestamptz not null default now()
);

-- RLS: own rows only; document-linked rows must point to the user's own document (BR-1.2)
do $$
declare t text;
begin
  foreach t in array array['reading_progress','reading_sessions','highlights','sticky_notes','chapter_summaries'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format($p$
      create policy "%1$s: own rows" on public.%1$I
        for all using (user_id = auth.uid())
        with check (
          user_id = auth.uid()
          and exists (select 1 from public.documents d where d.id = document_id and d.user_id = auth.uid())
        )$p$, t);
  end loop;
end $$;

alter table public.user_preferences enable row level security;
create policy "user_preferences: own row" on public.user_preferences
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- =========================================================
-- ADMIN RPCs  (BRD 11)  -- admin sees account info + usage, never content (BR-1.3)
-- =========================================================
create or replace function public.admin_list_users()
returns table (
  id uuid, email text, full_name text, role text, status text,
  storage_limit_bytes bigint, storage_used_bytes bigint,
  created_at timestamptz, last_sign_in_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only';
  end if;
  return query
    select p.id, p.email, p.full_name, p.role, p.status, p.storage_limit_bytes,
           coalesce((select sum(d.size_bytes) from public.documents d where d.user_id = p.id), 0)::bigint,
           p.created_at, u.last_sign_in_at
    from public.profiles p
    join auth.users u on u.id = p.id
    order by p.created_at;
end;
$$;

create or replace function public.admin_set_storage_limit(target uuid, limit_mb int)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only';
  end if;
  update public.profiles set storage_limit_bytes = limit_mb::bigint * 1048576 where id = target;
end;
$$;

-- =========================================================
-- STORAGE: private "pdfs" bucket, files at pdfs/<user_id>/<file>
-- =========================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pdfs', 'pdfs', false, 52428800, array['application/pdf']);

create policy "pdfs: read own" on storage.objects
  for select using (bucket_id = 'pdfs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "pdfs: upload own" on storage.objects
  for insert with check (bucket_id = 'pdfs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "pdfs: update own" on storage.objects
  for update using (bucket_id = 'pdfs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "pdfs: delete own" on storage.objects
  for delete using (bucket_id = 'pdfs' and (storage.foldername(name))[1] = auth.uid()::text);
