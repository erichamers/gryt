-- Cliques no link gryt.com.br/app (de onde vem cada visita).
-- O link leva ?o=<canal> (bio, story, reel, dm, email...). Sem ?o, grava o site de origem (referrer).
-- Sem IP, sem e-mail: só canal, sistema, origem e hora.
create table if not exists public.link_clicks (
  id bigint generated always as identity primary key,
  origin text not null check (char_length(origin) between 1 and 40),
  os text check (os in ('ios','android','desk')),
  referrer text check (referrer is null or char_length(referrer) <= 80),
  created_at timestamptz not null default now()
);
alter table public.link_clicks enable row level security;
drop policy if exists "link_clicks_insert_anon" on public.link_clicks;
create policy "link_clicks_insert_anon" on public.link_clicks for insert to anon with check (true);
revoke all on public.link_clicks from anon, authenticated;
grant insert (origin, os, referrer) on public.link_clicks to anon;
