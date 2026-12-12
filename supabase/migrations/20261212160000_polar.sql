-- Polar (AccessLink v3): conexão, tokens e atividades com source 'polar'.
-- Pode ser rodado mais de uma vez sem erro.
-- Tabelas com tokens, estado de OAuth e configuração não têm policies: só o service role (Edge Functions) acessa.

alter table public.activities drop constraint if exists activities_source_check;
alter table public.activities add constraint activities_source_check
  check (source in ('garmin', 'polar', 'healthkit', 'health_connect', 'manual'));

-- Estado temporário do OAuth (state -> usuário)
create table if not exists public.polar_oauth_states (
  state text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.polar_oauth_states enable row level security;

-- Token da Polar (não tem refresh; vale cerca de 1 ano). Nunca exposto ao app.
create table if not exists public.polar_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  access_token text not null,
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.polar_tokens enable row level security;

-- Conexão visível para o app
create table if not exists public.polar_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  polar_user_id text not null unique,
  expires_at timestamptz,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.polar_connections enable row level security;
drop policy if exists "polar_connections: dono lê" on public.polar_connections;
create policy "polar_connections: dono lê" on public.polar_connections for select using (auth.uid() = user_id);

-- Configuração do cliente AccessLink (ex.: chave de assinatura do webhook, que a Polar mostra uma vez só)
create table if not exists public.polar_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
alter table public.polar_settings enable row level security;
