-- Treino executado pelo celular (GPS do aparelho): o próprio app grava a corrida com source 'phone'.
-- Pode ser rodado mais de uma vez sem erro.

alter table public.activities drop constraint if exists activities_source_check;
alter table public.activities add constraint activities_source_check
  check (source in ('garmin', 'polar', 'healthkit', 'health_connect', 'manual', 'phone'));

drop policy if exists "activities: dono insere do saude" on public.activities;
create policy "activities: dono insere do saude" on public.activities
  for insert with check (auth.uid() = user_id and source in ('healthkit', 'health_connect', 'manual', 'phone'));
