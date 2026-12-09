-- Problemas reportados pelo app (Perfil > Reportar problema), via função report-bug.
-- Os prints não ficam guardados aqui: vão só anexados no e-mail para contato@gryt.com.br.
-- Idempotente: pode ser colado no SQL Editor.
create table if not exists public.bug_reports (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  message text not null,
  images int not null default 0,
  app_version text,
  update_id text,
  platform text,
  os_version text,
  model text
);

create index if not exists bug_reports_user_created on public.bug_reports (user_id, created_at desc);

-- Sem policy: só a função (service role) lê e grava.
alter table public.bug_reports enable row level security;
