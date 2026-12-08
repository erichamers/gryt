-- Lista de espera: guarda se a pessoa usa iPhone ou Android.
-- Cole no Supabase: SQL Editor > New query > Run. Rode ANTES de publicar o site.

alter table public.waitlist
  add column if not exists phone text check (phone is null or phone in ('iphone','android'));

grant insert (phone) on public.waitlist to anon;
