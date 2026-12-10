-- Android / Health Connect: o próprio app grava as corridas lidas do Health Connect (source 'health_connect').
-- Mesmo esquema do Apple Saúde (source 'healthkit'). Pode ser rodado mais de uma vez sem erro.

drop policy if exists "activities: dono insere do saude" on public.activities;
create policy "activities: dono insere do saude" on public.activities
  for insert with check (auth.uid() = user_id and source in ('healthkit', 'health_connect'));

-- Mesma corrida por duas fontes: fica a da Garmin (tem o .FIT). Quando chega uma atividade de outra fonte,
-- apaga a cópia do Saúde / Health Connect que começou até 3 minutos antes ou depois.
create or replace function public.drop_healthkit_duplicates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.source not in ('healthkit', 'health_connect') then
    delete from public.activities
    where user_id = new.user_id
      and source in ('healthkit', 'health_connect')
      and start_time between new.start_time - interval '3 minutes' and new.start_time + interval '3 minutes';
  end if;
  return new;
end;
$$;
