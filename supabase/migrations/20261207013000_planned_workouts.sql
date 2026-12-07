-- Planner de treinos: biblioteca de treinos estruturados (workouts) e agenda no calendário (planned_workouts).
-- As etapas ficam em JSON (coluna steps) e espelham o formato da Training API da Garmin:
-- etapa = tipo (warmup/active/recovery/rest/cooldown) + duração (tempo/distância/lap) + alvo;
-- repetição = N vezes uma lista de etapas.
-- Pode ser rodado mais de uma vez sem erro (também serve colado direto no SQL Editor).

create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  sport text not null default 'running' check (sport in ('running')),
  name text not null check (char_length(name) between 1 and 80),
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workouts_user_idx on public.workouts (user_id, updated_at desc);

create table if not exists public.planned_workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workout_id uuid not null references public.workouts(id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now()
);

create index if not exists planned_workouts_user_day_idx on public.planned_workouts (user_id, day);

alter table public.workouts enable row level security;
alter table public.planned_workouts enable row level security;

drop policy if exists "workouts: dono" on public.workouts;
create policy "workouts: dono" on public.workouts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "planned_workouts: dono" on public.planned_workouts;
create policy "planned_workouts: dono" on public.planned_workouts
  for all using (auth.uid() = user_id) with check (
    auth.uid() = user_id
    and exists (select 1 from public.workouts w where w.id = workout_id and w.user_id = auth.uid())
  );
