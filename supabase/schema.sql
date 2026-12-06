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

alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.schedule_blocks enable row level security;
alter table public.tasks enable row level security;
alter table public.saved_opportunities enable row level security;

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
