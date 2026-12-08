-- Exclusão de conta pelo próprio usuário (exigência da Apple e da Play).
-- O app chama antes a função garmin-disconnect (delete_data) para revogar a Garmin e apagar os .FIT do storage.
-- Apagar o auth.users leva junto, por cascade, perfil, atividades, treinos e conexões Garmin.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  -- Tabelas antigas da musculação (sem FK com cascade).
  if to_regclass('public.routines') is not null then
    execute 'delete from public.routines where user_id = $1' using uid;
  end if;
  if to_regclass('public.sessions') is not null then
    execute 'delete from public.sessions where user_id = $1' using uid;
  end if;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
