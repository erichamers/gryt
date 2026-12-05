-- Metodologia escolhida para calcular as zonas de treino (FC e pace) no perfil do atleta.
-- Pode ser rodado mais de uma vez sem erro (também serve colado direto no SQL Editor).

alter table public.athlete_profiles add column if not exists hr_zone_method text not null default 'friel_run';
alter table public.athlete_profiles add column if not exists pace_zone_method text not null default 'friel_run';

alter table public.athlete_profiles drop constraint if exists athlete_profiles_hr_zone_method_check;
alter table public.athlete_profiles add constraint athlete_profiles_hr_zone_method_check
  check (hr_zone_method in ('friel_run', 'pct_threshold_hr', 'pct_max_hr', 'daniels_hr'));

alter table public.athlete_profiles drop constraint if exists athlete_profiles_pace_zone_method_check;
alter table public.athlete_profiles add constraint athlete_profiles_pace_zone_method_check
  check (pace_zone_method in ('friel_run', 'pct_threshold_pace', 'daniels_vdot'));
