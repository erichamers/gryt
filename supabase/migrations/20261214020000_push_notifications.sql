-- Notificação no celular quando uma corrida chega pelo servidor (Garmin, Polar).
-- Pode ser rodado mais de uma vez sem erro.

create table if not exists public.push_tokens (
  token text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);

create index if not exists push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;

-- O mesmo aparelho pode trocar de conta: o token passa para quem logou por último.
-- Por isso o app grava pela função abaixo, e não direto na tabela.
drop policy if exists "push_tokens: dono" on public.push_tokens;
create policy "push_tokens: dono" on public.push_tokens
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.save_push_token(p_token text, p_platform text)
returns void language sql security definer set search_path = public as $$
  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (p_token, auth.uid(), p_platform, now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
$$;
revoke all on function public.save_push_token(text, text) from public, anon;
grant execute on function public.save_push_token(text, text) to authenticated;

-- Marca a corrida já avisada (Garmin manda resumo, detalhes e arquivo em pushes separados).
alter table public.activities add column if not exists notified_at timestamptz;
update public.activities set notified_at = coalesce(created_at, now()) where notified_at is null;
