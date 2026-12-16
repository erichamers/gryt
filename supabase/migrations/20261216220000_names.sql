-- Nome editado pelo usuário e apelido do aluno dado pelo treinador.
-- O login com Google regrava full_name/name a cada entrada, então o nome editado fica em display_name
-- (user_metadata, gravado pelo app com auth.updateUser). O apelido só o treinador vê.
-- Pode ser rodado mais de uma vez sem erro.

create or replace function public._account_name(u uuid) returns text
language sql stable security definer set search_path = public, auth as $$
  select coalesce(
    nullif(trim(raw_user_meta_data->>'display_name'), ''),
    nullif(raw_user_meta_data->>'full_name', ''),
    nullif(raw_user_meta_data->>'name', ''),
    split_part(email, '@', 1))
  from auth.users where id = u
$$;
revoke all on function public._account_name(uuid) from public, anon, authenticated;

alter table public.coach_links add column if not exists nickname text;

-- Treinador: alunos. name = apelido ou nome da conta; account_name = nome da conta (busca e campo do apelido).
drop function if exists public.coach_students();
create function public.coach_students()
returns table (student_id uuid, name text, avatar_url text, since timestamptz, account_name text, nickname text)
language sql stable security definer set search_path = public as $$
  select l.student_id, coalesce(nullif(trim(l.nickname), ''), public._account_name(l.student_id)),
    public._account_avatar(l.student_id), l.created_at, public._account_name(l.student_id), nullif(trim(l.nickname), '')
  from public.coach_links l where l.coach_id = auth.uid()
  order by 2
$$;
revoke all on function public.coach_students() from public, anon;
grant execute on function public.coach_students() to authenticated;

-- Treinador: apelido do aluno (vazio volta ao nome da conta).
create or replace function public.coach_set_nickname(p_student uuid, p_nickname text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._require_student(p_student);
  update public.coach_links set nickname = nullif(trim(p_nickname), '')
  where student_id = p_student and coach_id = auth.uid();
end $$;
revoke all on function public.coach_set_nickname(uuid, text) from public, anon;
grant execute on function public.coach_set_nickname(uuid, text) to authenticated;
