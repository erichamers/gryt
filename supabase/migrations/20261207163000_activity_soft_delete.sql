-- Excluir corrida = marcar deleted_at. A corrida e o .FIT continuam guardados para poder restaurar.
-- O webhook não mexe em deleted_at, então uma corrida excluída continua excluída se a Garmin reenviar dados dela.
-- Excluir a conta continua apagando tudo (on delete cascade de auth.users).
alter table public.activities add column if not exists deleted_at timestamptz;

-- Desfaz a primeira versão (exclusão definitiva com "túmulo"), se ela chegou a ser aplicada.
drop trigger if exists activities_tombstone on public.activities;
drop function if exists public.activities_tombstone();
drop table if exists public.activity_tombstones;
drop policy if exists "activity-files: dono apaga" on storage.objects;

-- Marcar/desmarcar só a própria corrida, sem abrir update geral na tabela.
create or replace function public.set_activity_deleted(activity_id uuid, deleted boolean)
returns void language sql security definer set search_path = public as $$
  update public.activities
  set deleted_at = case when deleted then now() else null end
  where id = activity_id and user_id = auth.uid();
$$;
revoke all on function public.set_activity_deleted(uuid, boolean) from public, anon;
grant execute on function public.set_activity_deleted(uuid, boolean) to authenticated;
