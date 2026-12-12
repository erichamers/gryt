-- Corrida importada por print (Strava ou outro app): o próprio app grava, com source 'manual'.
-- Mesmo esquema do Apple Saúde e do Health Connect. Pode ser rodado mais de uma vez sem erro.

drop policy if exists "activities: dono insere do saude" on public.activities;
create policy "activities: dono insere do saude" on public.activities
  for insert with check (auth.uid() = user_id and source in ('healthkit', 'health_connect', 'manual'));
