-- StudyBuddy core schema. Apply in Supabase SQL Editor.
-- User-owned tables use RLS; auth.users remains the source of identity.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  college text not null default '',
  branch text not null default '',
  semester smallint not null default 1 check (semester between 1 and 8),
  streak_days integer not null default 0 check (streak_days >= 0),
  peak_window text not null default 'afternoon' check (peak_window in ('morning','afternoon','night')),
  daily_capacity_hrs numeric(3,1) not null default 4.5 check (daily_capacity_hrs between 2 and 8),
  pomodoro_enabled boolean not null default true,
  protect_saturday boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null,
  name text not null,
  credits smallint not null default 0 check (credits >= 0),
  load_label text not null default '',
  color_hex text not null default '#673AB7',
  created_at timestamptz not null default now(),
  unique (user_id, code)
);

create table if not exists public.schedule_blocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  time_range text not null,
  title text not null,
  course_name text not null default '',
  block_type text not null default 'study',
  location text not null default '',
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  course_name text not null default '',
  category text not null default 'Academic',
  urgency text not null default 'normal',
  due_at timestamptz,
  est_hours numeric(4,1) not null default 1 check (est_hours >= 0),
  completed boolean not null default false,
  subtasks jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.saved_opportunities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  opportunity_id text not null,
  created_at timestamptz not null default now(),
  unique (user_id, opportunity_id)
);

-- Metadata for private course materials stored in the private `course-files` bucket.
create table if not exists public.course_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_code text not null,
  file_name text not null,
  mime_type text not null,
  file_size bigint not null check (file_size > 0 and file_size <= 4194304),
  storage_path text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists course_files_owner_course_idx on public.course_files (user_id, course_code, created_at desc);
create unique index if not exists course_files_unique_owner_course_name_idx on public.course_files (user_id, course_code, lower(file_name));

-- Create a profile for every newly verified account.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.schedule_blocks enable row level security;
alter table public.tasks enable row level security;
alter table public.saved_opportunities enable row level security;
alter table public.course_files enable row level security;

drop policy if exists "profiles own row" on public.profiles;
create policy "profiles own row" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "courses own rows" on public.courses;
create policy "courses own rows" on public.courses for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "schedule blocks own rows" on public.schedule_blocks;
create policy "schedule blocks own rows" on public.schedule_blocks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "tasks own rows" on public.tasks;
create policy "tasks own rows" on public.tasks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "saved opportunities own rows" on public.saved_opportunities;
create policy "saved opportunities own rows" on public.saved_opportunities for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "course files select own" on public.course_files;
create policy "course files select own" on public.course_files for select using (auth.uid() = user_id);
drop policy if exists "course files insert own" on public.course_files;
create policy "course files insert own" on public.course_files for insert with check (auth.uid() = user_id);
drop policy if exists "course files delete own" on public.course_files;
create policy "course files delete own" on public.course_files for delete using (auth.uid() = user_id);

-- Private bucket. Object paths must begin with the authenticated user's UUID.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('course-files', 'course-files', false, 4194304,
  array['application/pdf','image/png','image/jpeg','image/webp','text/plain','text/markdown','text/csv','application/json','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "course storage select own" on storage.objects;
create policy "course storage select own" on storage.objects for select to authenticated
using (bucket_id = 'course-files' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "course storage insert own" on storage.objects;
create policy "course storage insert own" on storage.objects for insert to authenticated
with check (bucket_id = 'course-files' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "course storage update own" on storage.objects;
create policy "course storage update own" on storage.objects for update to authenticated
using (bucket_id = 'course-files' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'course-files' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "course storage delete own" on storage.objects;
create policy "course storage delete own" on storage.objects for delete to authenticated
using (bucket_id = 'course-files' and (storage.foldername(name))[1] = auth.uid()::text);
