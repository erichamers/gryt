-- Mesma corrida gravada por dois apps no Apple Saúde / Health Connect (ex.: Zepp e Strava): fica uma só.
-- Duas corridas da mesma pessoa que passam pelo menos metade do tempo (da mais curta) juntas são a mesma corrida.
-- Fica a mais completa: FC (8) > mapa (4) > laps (2) > elevação (1). Empate: a do app do relógio, não a de
-- agregador (Strava, Runna etc.). Empate de novo: a que já estava.
-- A outra fica escondida (deleted_at + duplicate_of), não apagada: o app lembra dela e não importa de novo,
-- e ela não aparece em "Corridas excluídas". Pode ser rodado mais de uma vez sem erro.
-- Cuidado: nunca juntar linhas inteiras de activities (route e laps são grandes); usar só colunas pequenas.

alter table public.activities add column if not exists duplicate_of uuid;

-- Chave de preferência (maior = fica): completude * 2 + 1 se não for agregador. Só colunas pequenas.
create or replace function public.health_run_rank(avg_hr smallint, has_route boolean, has_laps boolean,
                                                   elevation_gain_m numeric, device text)
returns int language sql immutable as $$
  select ((case when avg_hr is not null then 8 else 0 end)
        + (case when has_route then 4 else 0 end)
        + (case when has_laps then 2 else 0 end)
        + (case when coalesce(elevation_gain_m, 0) > 0 then 1 else 0 end)) * 2
       + (case when coalesce(device, '') in ('Strava', 'Runna', 'Runkeeper', 'Comece a correr', 'Nike Run Club',
                 'Fitbeing', 'Livity', 'Running', 'Fitness', 'iPhone', 'Adidas Running', 'TrainingPeaks')
               then 0 else 1 end);
$$;

create or replace function public.health_run_end(start_time timestamptz, duration_s int, moving_duration_s int)
returns timestamptz language sql immutable as $$
  select start_time + make_interval(secs => greatest(coalesce(duration_s, 0), coalesce(moving_duration_s, 0), 1));
$$;

-- Passam pelo menos metade do tempo (da mais curta) juntas?
create or replace function public.health_runs_overlap(s1 timestamptz, e1 timestamptz, s2 timestamptz, e2 timestamptz)
returns boolean language sql immutable as $$
  select s1 < e2 and s2 < e1
     and extract(epoch from least(e1, e2) - greatest(s1, s2)) >= 0.5 * extract(epoch from least(e1 - s1, e2 - s2));
$$;

create or replace function public.hide_health_duplicates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_end timestamptz;
  new_rank int;
  best_id uuid;
  best_rank int;
  same_ids uuid[];
begin
  if new.source not in ('healthkit', 'health_connect') or new.deleted_at is not null then
    return new;
  end if;
  -- Mesma corrida já gravada (reenvio): o insert vai ser ignorado pelo conflito, não mexe em nada.
  if exists (select 1 from public.activities a where a.source = new.source and a.source_id = new.source_id) then
    return new;
  end if;

  new_end := health_run_end(new.start_time, new.duration_s, new.moving_duration_s);
  new_rank := health_run_rank(new.avg_hr, jsonb_array_length(coalesce(new.route, '[]'::jsonb)) > 0,
                              jsonb_array_length(coalesce(new.laps, '[]'::jsonb)) > 0,
                              new.elevation_gain_m, new.device_name);

  with same as (
    select a.id, health_run_rank(a.avg_hr, jsonb_array_length(coalesce(a.route, '[]'::jsonb)) > 0,
                                 jsonb_array_length(coalesce(a.laps, '[]'::jsonb)) > 0,
                                 a.elevation_gain_m, a.device_name) as rank
    from public.activities a
    where a.user_id = new.user_id
      and a.source in ('healthkit', 'health_connect')
      and a.deleted_at is null
      and a.start_time > new.start_time - interval '1 day'
      and a.start_time < new_end
      and health_runs_overlap(a.start_time, health_run_end(a.start_time, a.duration_s, a.moving_duration_s),
                              new.start_time, new_end)
  )
  select (array_agg(id order by rank desc))[1], max(rank), array_agg(id)
  into best_id, best_rank, same_ids
  from same;

  if best_id is null then
    return new;
  end if;
  if best_rank >= new_rank then
    -- Fica a que já estava; a nova entra escondida, para não ser importada de novo.
    new.deleted_at := now();
    new.duplicate_of := best_id;
    new.notified_at := coalesce(new.notified_at, now());
  else
    -- A nova é melhor que todas as que coincidem: esconde as antigas na mesma operação.
    update public.activities set deleted_at = now(), duplicate_of = new.id where id = any (same_ids);
  end if;
  return new;
end;
$$;

drop trigger if exists activities_hide_health_duplicates on public.activities;
create trigger activities_hide_health_duplicates
  before insert on public.activities
  for each row execute function public.hide_health_duplicates();

-- Limpeza das que já entraram: esconde cada corrida que coincide com outra que fica na frente
-- (rank maior; empate: a que entrou antes).
with a as materialized (
  select id, user_id, created_at, start_time,
         public.health_run_end(start_time, duration_s, moving_duration_s) as end_time,
         public.health_run_rank(avg_hr, jsonb_array_length(coalesce(route, '[]'::jsonb)) > 0,
                                jsonb_array_length(coalesce(laps, '[]'::jsonb)) > 0, elevation_gain_m, device_name) as rank
  from public.activities
  where deleted_at is null and source in ('healthkit', 'health_connect')
), loser as (
  select distinct on (x.id) x.id, y.id as winner
  from a x join a y
    on x.user_id = y.user_id and x.id <> y.id
   and public.health_runs_overlap(x.start_time, x.end_time, y.start_time, y.end_time)
  where (y.rank, x.created_at, x.id) > (x.rank, y.created_at, y.id)
  order by x.id, y.rank desc, y.created_at
)
update public.activities t
set deleted_at = now(), duplicate_of = loser.winner
from loser
where t.id = loser.id;

-- As escondidas por serem repetidas somem para o app (nem em "Corridas excluídas"), sem precisar de versão nova.
-- O app as lê de novo do Saúde nos últimos dias, mas o insert bate no (source, source_id) e é ignorado.
drop policy if exists "activities: sem repetidas" on public.activities;
create policy "activities: sem repetidas" on public.activities
  as restrictive for select using (duplicate_of is null);

-- Quando a corrida que ficou é apagada de vez (desconectar o Saúde apagando dados, cópia da Garmin chegando),
-- as repetidas dela vão junto.
create or replace function public.delete_health_duplicates_of()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.activities where duplicate_of = old.id;
  return old;
end;
$$;

drop trigger if exists activities_delete_health_duplicates_of on public.activities;
create trigger activities_delete_health_duplicates_of
  after delete on public.activities
  for each row execute function public.delete_health_duplicates_of();
