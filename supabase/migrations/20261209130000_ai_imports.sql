-- Registro de cada importação de treino feita com IA (função import-workouts).
-- Serve para o limite diário por usuário e para medir o custo real. NÃO guarda o texto importado.
-- Idempotente: pode ser colado no SQL Editor.
create table if not exists public.ai_imports (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  source text not null default 'text',
  model text not null,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  workouts int not null default 0,
  ok boolean not null default true
);

create index if not exists ai_imports_user_created on public.ai_imports (user_id, created_at desc);

-- Sem policy: só a função (service role) lê e grava.
alter table public.ai_imports enable row level security;
