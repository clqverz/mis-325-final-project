-- PassPlan schema. Run this once in the Supabase SQL Editor, then run seed.sql.
-- Every user table has row-level security so people only see their own records.

-- Reference tables: readable by signed-in users, changed only from the Supabase dashboard.
create table public.blueprint_areas (
  id text primary key,
  section text not null check (section in ('AUD','FAR','REG','BAR','ISC','TCP')),
  sort int not null,
  name text not null,
  weight_min numeric not null,
  weight_max numeric not null check (weight_max >= weight_min)
);
create table public.state_rules (
  id text primary key,
  window_months int not null check (window_months between 1 and 120),
  source_url text not null
);
create table public.exam_windows (
  id text primary key,
  exam_group text not null check (exam_group in ('core','discipline')),
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on),
  target_release date
);
create table public.score_releases (
  id text primary key,
  received_by date not null,
  target_release date not null
);

-- User tables
create table public.profiles (
  id uuid primary key default auth.uid() references auth.users on delete cascade,
  state text not null,
  discipline text not null check (discipline in ('BAR','ISC','TCP')),
  review_course text not null default '',
  window_months int not null check (window_months between 1 and 120),
  hours jsonb not null check (jsonb_typeof(hours) = 'array' and jsonb_array_length(hours) = 7),
  created_at timestamptz not null default now()
);
create table public.section_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  section text not null check (section in ('AUD','FAR','REG','BAR','ISC','TCP')),
  exam_date date not null,
  total_hours numeric not null check (total_hours > 0 and total_hours <= 1000),
  start_date date not null,
  baseline_date date not null,
  is_retake boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, section),
  unique (id, user_id)
);
create table public.plan_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  plan_id uuid not null,
  area_id text not null references public.blueprint_areas,
  kind text not null check (kind in ('study','review')),
  task_date date not null,
  planned_minutes int not null check (planned_minutes > 0),
  done boolean not null default false,
  -- The pair guarantees a task can only belong to its owner's plan.
  foreign key (plan_id, user_id) references public.section_plans (id, user_id) on delete cascade
);
create index on public.plan_tasks (user_id, task_date);
create index on public.plan_tasks (plan_id, user_id);

create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  section text not null check (section in ('AUD','FAR','REG','BAR','ISC','TCP')),
  area_id text not null references public.blueprint_areas,
  session_date date not null,
  minutes int not null check (minutes between 1 and 1440),
  score numeric check (score between 0 and 100),
  task_id uuid references public.plan_tasks on delete set null,
  created_at timestamptz not null default now()
);
create index on public.study_sessions (user_id, session_date);
create index on public.study_sessions (task_id);

create table public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  section text not null check (section in ('AUD','FAR','REG','BAR','ISC','TCP')),
  exam_date date not null,
  score int check (score between 0 and 99),
  release_date date check (release_date >= exam_date),
  created_at timestamptz not null default now(),
  check (score is null or release_date is not null)
);
create index on public.exam_attempts (user_id);

create table public.weekly_tips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  week_start date not null,
  tip text not null,
  created_at timestamptz not null default now(),
  unique (user_id, week_start)
);

alter table public.blueprint_areas enable row level security;
alter table public.state_rules enable row level security;
alter table public.exam_windows enable row level security;
alter table public.score_releases enable row level security;
alter table public.profiles enable row level security;
alter table public.section_plans enable row level security;
alter table public.plan_tasks enable row level security;
alter table public.study_sessions enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.weekly_tips enable row level security;

create policy "read reference" on public.blueprint_areas for select to authenticated using (true);
create policy "read reference" on public.state_rules for select to authenticated using (true);
create policy "read reference" on public.exam_windows for select to authenticated using (true);
create policy "read reference" on public.score_releases for select to authenticated using (true);

create policy "own rows" on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "own rows" on public.section_plans for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.plan_tasks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.study_sessions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.exam_attempts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- Tips can be added but not changed or deleted, which keeps the AI to one tip a week.
create policy "read own tips" on public.weekly_tips for select to authenticated
  using (user_id = (select auth.uid()));
create policy "add own tips" on public.weekly_tips for insert to authenticated
  with check (user_id = (select auth.uid()));
-- Public exam dates, read once a day by /api/keep-alive so the free project isn't paused.
create policy "public exam dates" on public.exam_windows for select to anon using (true);

-- Explicit grants, so this works whatever the project's default privileges are.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.exam_windows to anon;
grant select on public.blueprint_areas, public.state_rules, public.exam_windows, public.score_releases, public.weekly_tips to authenticated;
grant select, insert, update, delete on public.profiles, public.section_plans, public.plan_tasks, public.study_sessions, public.exam_attempts to authenticated;
grant insert on public.weekly_tips to authenticated;
grant all on all tables in schema public to service_role;
