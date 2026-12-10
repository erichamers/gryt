-- Apple Watch / app Saúde: o próprio app grava as corridas lidas do HealthKit (source 'healthkit').
-- Pode ser rodado mais de uma vez sem erro (também serve colado direto no SQL Editor).

-- O dono pode inserir só corridas do Saúde (Garmin continua só pelo webhook, com service role).
drop policy if exists "activities: dono insere do saude" on public.activities;
create policy "activities: dono insere do saude" on public.activities
  for insert with check (auth.uid() = user_id and source = 'healthkit');

-- Mesma corrida por duas fontes (ex.: Garmin Connect copia para o Saúde): fica a da Garmin, que tem o .FIT.
-- Quando chega uma atividade de outra fonte, apaga a cópia do Saúde que começou até 3 minutos antes ou depois.
create or replace function public.drop_healthkit_duplicates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.source <> 'healthkit' then
    delete from public.activities
    where user_id = new.user_id
      and source = 'healthkit'
      and start_time between new.start_time - interval '3 minutes' and new.start_time + interval '3 minutes';
  end if;
  return new;
end;
$$;

drop trigger if exists activities_drop_healthkit_duplicates on public.activities;
create trigger activities_drop_healthkit_duplicates
  after insert on public.activities
  for each row execute function public.drop_healthkit_duplicates();
