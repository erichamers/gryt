-- Endurance: perfil do atleta, integração Garmin e atividades.
-- Tabelas com tokens e estado de OAuth não têm policies: só o service role (Edge Functions) acessa.

-- Perfil do atleta (limiares usados para converter alvos em % antes de enviar à Garmin)
create table if not exists public.athlete_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  max_hr smallint check (max_hr between 100 and 250),
  threshold_hr smallint check (threshold_hr between 80 and 240),
  threshold_pace_s_per_km numeric(6,2) check (threshold_pace_s_per_km between 120 and 1200),
  updated_at timestamptz not null default now()
);
alter table public.athlete_profiles enable row level security;
create policy "athlete_profiles: dono lê" on public.athlete_profiles for select using (auth.uid() = user_id);
create policy "athlete_profiles: dono cria" on public.athlete_profiles for insert with check (auth.uid() = user_id);
create policy "athlete_profiles: dono altera" on public.athlete_profiles for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Estado temporário do OAuth2 PKCE (state -> usuário + code_verifier)
create table if not exists public.garmin_oauth_states (
  state text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  code_verifier text not null,
  created_at timestamptz not null default now()
);
alter table public.garmin_oauth_states enable row level security;

-- Tokens da Garmin (nunca expostos ao app)
create table if not exists public.garmin_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  access_token text not null,
  refresh_token text not null,
  access_expires_at timestamptz not null,
  refresh_expires_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.garmin_tokens enable row level security;

-- Conexão visível para o app (status, permissões)
create table if not exists public.garmin_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  garmin_user_id text not null unique,
  permissions text[] not null default '{}',
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.garmin_connections enable row level security;
create policy "garmin_connections: dono lê" on public.garmin_connections for select using (auth.uid() = user_id);

-- Atividades executadas (Garmin agora; HealthKit e Health Connect depois)
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null check (source in ('garmin', 'healthkit', 'health_connect', 'manual')),
  source_id text not null,
  sport text not null,
  name text,
  start_time timestamptz not null,
  utc_offset_s integer,
  duration_s integer,
  moving_duration_s integer,
  distance_m numeric(10,1),
  avg_speed_mps numeric(6,3),
  max_speed_mps numeric(6,3),
  avg_hr smallint,
  max_hr smallint,
  elevation_gain_m numeric(7,1),
  elevation_loss_m numeric(7,1),
  calories integer,
  avg_cadence_spm numeric(5,1),
  device_name text,
  laps jsonb,
  fit_path text,
  raw_summary jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, source_id)
);
create index if not exists activities_user_start_idx on public.activities (user_id, start_time desc);
alter table public.activities enable row level security;
create policy "activities: dono lê" on public.activities for select using (auth.uid() = user_id);
create policy "activities: dono apaga" on public.activities for delete using (auth.uid() = user_id);

-- Treinos do Gryt enviados à Garmin (para atualizar ou apagar depois)
create table if not exists public.garmin_workout_exports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  gryt_workout_id text not null,
  garmin_workout_id bigint not null,
  garmin_schedule_id bigint,
  scheduled_date date,
  created_at timestamptz not null default now()
);
create index if not exists garmin_workout_exports_user_idx on public.garmin_workout_exports (user_id, gryt_workout_id);
alter table public.garmin_workout_exports enable row level security;
create policy "garmin_workout_exports: dono lê" on public.garmin_workout_exports for select using (auth.uid() = user_id);

-- Arquivos .FIT originais, privados, em <user_id>/<activity_id>.fit
insert into storage.buckets (id, name, public)
values ('activity-files', 'activity-files', false)
on conflict (id) do nothing;
create policy "activity-files: dono lê" on storage.objects for select
  using (bucket_id = 'activity-files' and (storage.foldername(name))[1] = auth.uid()::text);
