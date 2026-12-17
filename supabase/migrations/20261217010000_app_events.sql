-- Registro de eventos do app (telas abertas e passos dos fluxos) para medir onde as pessoas param.
-- Só nome do evento, tela e poucos campos técnicos; nunca conteúdo de treino ou de corrida.
-- O app só grava; leitura apenas pelo service role (relatório). Apaga junto com a conta.
create table if not exists public.app_events (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) <= 60),
  screen text check (char_length(screen) <= 60),
  props jsonb check (props is null or pg_column_size(props) <= 1000),
  app_version text,
  platform text,
  session_id text,
  created_at timestamptz not null default now(),
  received_at timestamptz not null default now()
);

create index if not exists app_events_user_created on public.app_events (user_id, created_at desc);
create index if not exists app_events_name_created on public.app_events (name, created_at desc);

alter table public.app_events enable row level security;

drop policy if exists "app_events insert own" on public.app_events;
create policy "app_events insert own" on public.app_events
  for insert to authenticated with check (user_id = auth.uid());
