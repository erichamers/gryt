-- De onde veio cada conta. A página gryt.com.br/app?o=<canal> manda o canal para a função coach-invite,
-- que guarda canal + IP por até 2 horas (link_origin_clicks). Na primeira vez que o app entra depois de instalar,
-- ele já chama coach-invite {claim:true}; a função liga a conta ao último clique do mesmo IP (user_origins)
-- e apaga os cliques desse IP. Só a função (service role) lê e grava.
create table if not exists public.link_origin_clicks (
  id bigint generated always as identity primary key,
  ip text not null,
  origin text not null check (char_length(origin) between 1 and 40),
  os text,
  created_at timestamptz not null default now()
);
create index if not exists link_origin_clicks_ip on public.link_origin_clicks (ip, created_at desc);
alter table public.link_origin_clicks enable row level security;

create table if not exists public.user_origins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  origin text not null,
  clicked_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.user_origins enable row level security;
