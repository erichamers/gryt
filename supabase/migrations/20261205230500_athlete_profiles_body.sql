-- Perfil do atleta: dados físicos opcionais (nascimento, sexo, peso, altura).
-- Pode ser rodado mais de uma vez sem erro (também serve colado direto no SQL Editor).

alter table public.athlete_profiles add column if not exists birth_date date;
alter table public.athlete_profiles add column if not exists sex text;
alter table public.athlete_profiles add column if not exists weight_kg numeric(4,1);
alter table public.athlete_profiles add column if not exists height_cm smallint;

alter table public.athlete_profiles drop constraint if exists athlete_profiles_birth_date_check;
alter table public.athlete_profiles add constraint athlete_profiles_birth_date_check
  check (birth_date between date '1900-01-01' and current_date);

alter table public.athlete_profiles drop constraint if exists athlete_profiles_sex_check;
alter table public.athlete_profiles add constraint athlete_profiles_sex_check
  check (sex in ('male', 'female'));

alter table public.athlete_profiles drop constraint if exists athlete_profiles_weight_kg_check;
alter table public.athlete_profiles add constraint athlete_profiles_weight_kg_check
  check (weight_kg between 25 and 250);

alter table public.athlete_profiles drop constraint if exists athlete_profiles_height_cm_check;
alter table public.athlete_profiles add constraint athlete_profiles_height_cm_check
  check (height_cm between 100 and 230);
