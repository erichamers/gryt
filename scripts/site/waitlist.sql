-- Lista de espera do beta (site gryt.com.br)
-- Cole no Supabase: SQL Editor > New query > Run.

create table if not exists public.waitlist (
  id bigint generated always as identity primary key,
  email text not null unique check (char_length(email) between 5 and 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  watch text check (watch is null or watch in ('garmin','apple','coros','polar','samsung','outro','nenhum')),
  source text check (source is null or char_length(source) <= 80),
  created_at timestamptz not null default now()
);

alter table public.waitlist enable row level security;

-- O site (chave anon) só pode INSERIR. Ninguém de fora consegue ler a lista.
drop policy if exists "waitlist_insert_anon" on public.waitlist;
create policy "waitlist_insert_anon" on public.waitlist
  for insert to anon
  with check (true);

revoke all on public.waitlist from anon, authenticated;
grant insert (email, watch, source) on public.waitlist to anon;
