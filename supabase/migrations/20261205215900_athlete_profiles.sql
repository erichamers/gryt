-- Perfil do atleta (FC máxima, FC de limiar, pace de limiar).
-- Os limiares convertem os alvos em % dos treinos para valores absolutos antes de enviar ao relógio.
-- Pode ser rodado mais de uma vez sem erro (também serve colado direto no SQL Editor).

create table if not exists public.athlete_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  max_hr smallint check (max_hr between 100 and 250),
  threshold_hr smallint check (threshold_hr between 80 and 240),
  threshold_pace_s_per_km numeric(6,2) check (threshold_pace_s_per_km between 120 and 1200),
  updated_at timestamptz not null default now()
);

alter table public.athlete_profiles enable row level security;

drop policy if exists "athlete_profiles: dono lê" on public.athlete_profiles;
create policy "athlete_profiles: dono lê" on public.athlete_profiles
  for select using (auth.uid() = user_id);

drop policy if exists "athlete_profiles: dono cria" on public.athlete_profiles;
create policy "athlete_profiles: dono cria" on public.athlete_profiles
  for insert with check (auth.uid() = user_id);

drop policy if exists "athlete_profiles: dono altera" on public.athlete_profiles;
create policy "athlete_profiles: dono altera" on public.athlete_profiles
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
