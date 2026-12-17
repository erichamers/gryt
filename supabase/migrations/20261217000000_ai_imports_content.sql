-- Guarda o que foi enviado à importação por IA e o que a IA respondeu, para investigar
-- importações que falham ou não acham treino. Só a função (service role) lê e grava (sem policy).
-- Apagar a conta leva junto, por cascade de auth.users. Idempotente.
alter table public.ai_imports add column if not exists input_text text;
alter table public.ai_imports add column if not exists input_file_b64 text;
alter table public.ai_imports add column if not exists input_media_type text;
alter table public.ai_imports add column if not exists output text;

comment on table public.ai_imports is
  'Cada importação com IA: limite diário, custo e, desde 17/12/2026, o conteúdo enviado e a resposta da IA (para investigar falhas).';
