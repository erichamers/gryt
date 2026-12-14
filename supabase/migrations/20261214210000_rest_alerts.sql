-- Fim do descanso da musculação no iPhone: o app agenda aqui; um cron de 1 s chama a função rest-alert,
-- que manda um push à Live Activity (banner muda para "DESCANSO ACABOU" com um toque).
create table if not exists public.rest_alerts (
  token text primary key,             -- push token da Live Activity (hex)
  user_id uuid not null references auth.users on delete cascade,
  fire_at timestamptz not null,
  state jsonb not null,               -- content-state do banner no fim do descanso
  sandbox boolean not null default false,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists rest_alerts_due on public.rest_alerts (fire_at) where sent_at is null;
alter table public.rest_alerts enable row level security;

create or replace function public.schedule_rest_alert(p_token text, p_fire_at timestamptz, p_state jsonb, p_sandbox boolean)
returns void language sql security definer set search_path = public as $$
  insert into rest_alerts (token, user_id, fire_at, state, sandbox, sent_at)
  values (p_token, auth.uid(), p_fire_at, p_state, p_sandbox, null)
  on conflict (token) do update
    set fire_at = excluded.fire_at, state = excluded.state, sandbox = excluded.sandbox, sent_at = null
    where rest_alerts.user_id = auth.uid();
$$;

create or replace function public.cancel_rest_alert(p_token text)
returns void language sql security definer set search_path = public as $$
  delete from rest_alerts where token = p_token and user_id = auth.uid();
$$;

revoke all on function public.schedule_rest_alert(text, timestamptz, jsonb, boolean) from public, anon;
revoke all on function public.cancel_rest_alert(text) from public, anon;
grant execute on function public.schedule_rest_alert(text, timestamptz, jsonb, boolean) to authenticated;
grant execute on function public.cancel_rest_alert(text) to authenticated;

create extension if not exists pg_cron;

-- O segredo REST_ALERT_SECRET fica no Vault (nome 'rest_alert_secret') e nos secrets da função.
select cron.schedule('rest-alerts', '1 seconds', $$
  select net.http_post(
    url := 'https://vueoehpextmueaxzeznh.supabase.co/functions/v1/rest-alert',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-rest-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'rest_alert_secret')
    ),
    body := '{}'::jsonb
  )
  where exists (select 1 from public.rest_alerts where sent_at is null and fire_at <= now() + interval '500 milliseconds');
  delete from public.rest_alerts where created_at < now() - interval '1 day';
$$);
