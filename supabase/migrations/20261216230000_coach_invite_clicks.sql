-- Convite aberto no navegador sem o app (gryt.com.br/c/?CODIGO): guarda o código com o IP de quem abriu.
-- Depois de instalar e entrar, o app pede à função coach-invite o convite aberto do mesmo IP nas últimas 2 horas.
-- Só a função (service role) lê e grava.
create table if not exists public.coach_invite_clicks (
  id bigint generated always as identity primary key,
  ip text not null,
  code text not null,
  created_at timestamptz not null default now()
);
create index if not exists coach_invite_clicks_ip on public.coach_invite_clicks (ip, created_at desc);
alter table public.coach_invite_clicks enable row level security;
