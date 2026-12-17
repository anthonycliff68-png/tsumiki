-- Frost: goals and projects, and the schedule details the Frost editors save.
--
-- Additive only. Every new column is nullable or has a default, so 1.2.4 on a
-- second device keeps working and simply ignores them. Nothing is renamed or
-- dropped, and the streak job reads none of it.

-- A goal or a project (a project is a goal of kind 'finish').
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  kind text not null check (kind in ('finish', 'number', 'keep_up')),
  -- Index into the Frost palette (0-7).
  color integer not null default 0 check (color between 0 and 7),
  by_date date,
  until_date date,
  often integer check (often is null or often between 1 and 7),
  start_num numeric,
  target_num numeric,
  unit text check (unit is null or char_length(unit) <= 16),
  plan_next boolean not null default true,
  position integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists goals_user on public.goals (user_id);

alter table public.goals enable row level security;
drop policy if exists goals_own on public.goals;
create policy goals_own on public.goals
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Amounts logged on a number goal (weigh-ins, deposits).
create table if not exists public.goal_logs (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  local_date date not null,
  amount numeric not null,
  created_at timestamptz not null default now()
);

create index if not exists goal_logs_user_date on public.goal_logs (user_id, local_date);
create index if not exists goal_logs_goal on public.goal_logs (goal_id);

alter table public.goal_logs enable row level security;
drop policy if exists goal_logs_own on public.goal_logs;
create policy goal_logs_own on public.goal_logs
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Per person, on the schedule row (a crew shares one habits row, but each
-- member's schedule is their own).
alter table public.habit_schedules
  add column if not exists goal_id uuid references public.goals(id) on delete set null;
alter table public.habit_schedules
  add column if not exists starts_on date;
alter table public.habit_schedules
  add column if not exists ends_on date;
-- "x times a week", null = on the set days.
alter table public.habit_schedules
  add column if not exists per_week integer check (per_week is null or per_week between 1 and 7);
-- Monthly on a day of the month: -1 = the last day, 0 = any day that month; null = weekly.
alter table public.habit_schedules
  add column if not exists day_of_month integer check (day_of_month is null or day_of_month between -1 and 31);

-- One-off skips ("not this day").
create table if not exists public.habit_skips (
  habit_schedule_id uuid not null references public.habit_schedules(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  local_date date not null,
  created_at timestamptz not null default now(),
  primary key (habit_schedule_id, local_date)
);

create index if not exists habit_skips_user_date on public.habit_skips (user_id, local_date);

alter table public.habit_skips enable row level security;
drop policy if exists habit_skips_own on public.habit_skips;
create policy habit_skips_own on public.habit_skips
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- "Just this day" moves: on local_date the habit shows at at_time instead.
create table if not exists public.habit_moves (
  habit_schedule_id uuid not null references public.habit_schedules(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  local_date date not null,
  at_time time,
  created_at timestamptz not null default now(),
  primary key (habit_schedule_id, local_date)
);

create index if not exists habit_moves_user_date on public.habit_moves (user_id, local_date);

alter table public.habit_moves enable row level security;
drop policy if exists habit_moves_own on public.habit_moves;
create policy habit_moves_own on public.habit_moves
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- To-dos can belong to a goal, and can have no set day. day stays required
-- (the day it was made) so older versions still read the row.
alter table public.todos
  add column if not exists goal_id uuid references public.goals(id) on delete set null;
alter table public.todos
  add column if not exists unscheduled boolean not null default false;

create index if not exists todos_goal on public.todos (goal_id) where goal_id is not null;
