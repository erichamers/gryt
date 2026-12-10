-- Módulo de treinador: treinador liberado à mão (beta_features 'coach'), convite por link,
-- vínculo treinador–aluno e funções para o treinador ler e agendar no calendário do aluno.
-- O treinador nunca lê as tabelas do aluno direto (as consultas do app não filtram por user_id e
-- misturariam dados): tudo passa por funções security definer que conferem o vínculo.
-- Pode ser rodado mais de uma vez sem erro.

-- Liberar alguém como treinador:
--   insert into public.beta_features (user_id, feature)
--   select id, 'coach' from auth.users where email = '...' on conflict do nothing;

create table if not exists public.coach_invites (
  coach_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);
alter table public.coach_invites enable row level security;

-- Um treinador por aluno.
create table if not exists public.coach_links (
  student_id uuid primary key references auth.users(id) on delete cascade,
  coach_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists coach_links_coach_idx on public.coach_links (coach_id);
alter table public.coach_links enable row level security;
drop policy if exists "coach_links: participantes leem" on public.coach_links;
create policy "coach_links: participantes leem" on public.coach_links
  for select using (auth.uid() = student_id or auth.uid() = coach_id);

-- Quem agendou (treinador) e o que foi prescrito (para mostrar "alterado pelo aluno" e o prescrito × feito).
alter table public.planned_workouts add column if not exists coach_id uuid references auth.users(id) on delete set null;
alter table public.planned_workouts add column if not exists prescribed jsonb;
alter table public.strength_sessions add column if not exists coach_id uuid references auth.users(id) on delete set null;
alter table public.strength_sessions add column if not exists prescribed jsonb;

-- Nome e foto da conta (login Google/Apple).
create or replace function public._account_name(u uuid) returns text
language sql stable security definer set search_path = public, auth as $$
  select coalesce(nullif(raw_user_meta_data->>'full_name', ''), nullif(raw_user_meta_data->>'name', ''), split_part(email, '@', 1))
  from auth.users where id = u
$$;
create or replace function public._account_avatar(u uuid) returns text
language sql stable security definer set search_path = public, auth as $$
  select coalesce(raw_user_meta_data->>'avatar_url', raw_user_meta_data->>'picture') from auth.users where id = u
$$;
revoke all on function public._account_name(uuid) from public, anon, authenticated;
revoke all on function public._account_avatar(uuid) from public, anon, authenticated;

create or replace function public._require_student(p_student uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.coach_links where student_id = p_student and coach_id = auth.uid()
  ) then
    raise exception 'not your student' using errcode = '42501';
  end if;
end $$;
revoke all on function public._require_student(uuid) from public, anon, authenticated;

-- Link de convite do treinador (cria na primeira vez).
create or replace function public.coach_invite_code() returns text
language plpgsql security definer set search_path = public as $$
declare
  c text;
begin
  if not exists (select 1 from public.beta_features where user_id = auth.uid() and feature = 'coach') then
    raise exception 'not a coach' using errcode = '42501';
  end if;
  select code into c from public.coach_invites where coach_id = auth.uid();
  if c is null then
    loop
      c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
      exit when length(c) = 6 and not exists (select 1 from public.coach_invites where code = c);
    end loop;
    insert into public.coach_invites (coach_id, code) values (auth.uid(), c);
  end if;
  return c;
end $$;

-- Quem convidou (tela de aceitar).
create or replace function public.coach_invite_info(p_code text)
returns table (coach_id uuid, name text, avatar_url text)
language sql stable security definer set search_path = public as $$
  select i.coach_id, public._account_name(i.coach_id), public._account_avatar(i.coach_id)
  from public.coach_invites i where i.code = upper(p_code)
$$;

create or replace function public.coach_accept(p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare
  c uuid;
begin
  select coach_id into c from public.coach_invites where code = upper(p_code);
  if c is null then raise exception 'invalid code' using errcode = 'P0002'; end if;
  if c = auth.uid() then raise exception 'own invite' using errcode = '22023'; end if;
  insert into public.coach_links (student_id, coach_id) values (auth.uid(), c)
  on conflict (student_id) do update set coach_id = excluded.coach_id, created_at = now();
end $$;

-- Aluno: treinador atual.
create or replace function public.my_coach()
returns table (coach_id uuid, name text, avatar_url text, since timestamptz)
language sql stable security definer set search_path = public as $$
  select l.coach_id, public._account_name(l.coach_id), public._account_avatar(l.coach_id), l.created_at
  from public.coach_links l where l.student_id = auth.uid()
$$;

create or replace function public.coach_leave() returns void
language sql security definer set search_path = public as $$
  delete from public.coach_links where student_id = auth.uid()
$$;

-- Treinador: alunos.
create or replace function public.coach_students()
returns table (student_id uuid, name text, avatar_url text, since timestamptz)
language sql stable security definer set search_path = public as $$
  select l.student_id, public._account_name(l.student_id), public._account_avatar(l.student_id), l.created_at
  from public.coach_links l where l.coach_id = auth.uid()
  order by 2
$$;

-- Treinador: corrida do aluno (perfil, conexão Garmin, atividades e agendados no período).
create or replace function public.coach_student_endurance(p_student uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_student(p_student);
  return jsonb_build_object(
    'profile', (select to_jsonb(p) from public.athlete_profiles p where p.user_id = p_student),
    'connected_at', (select connected_at from public.garmin_connections where user_id = p_student),
    'activities', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'sport', a.sport, 'name', a.name, 'start_time', a.start_time, 'utc_offset_s', a.utc_offset_s,
        'duration_s', a.duration_s, 'distance_m', a.distance_m, 'avg_speed_mps', a.avg_speed_mps, 'avg_hr', a.avg_hr
      ) order by a.start_time)
      from public.activities a
      where a.user_id = p_student and a.deleted_at is null
        and a.start_time >= p_from - interval '1 day' and a.start_time < p_to + interval '2 days'
    ), '[]'::jsonb),
    'planned', coalesce((
      select jsonb_agg(to_jsonb(w) - 'user_id' order by w.created_at)
      from public.planned_workouts w
      where w.user_id = p_student and w.day between p_from and p_to
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.coach_student_activity(p_student uuid, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_student(p_student);
  return (select to_jsonb(a) - 'raw_summary' from public.activities a where a.id = p_id and a.user_id = p_student);
end $$;

-- Treinador: força do aluno no período.
create or replace function public.coach_student_strength(p_student uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_student(p_student);
  return coalesce((
    select jsonb_agg(to_jsonb(s) - 'user_id' order by s.day, s.created_at)
    from public.strength_sessions s
    where s.user_id = p_student and s.day between p_from and p_to
  ), '[]'::jsonb);
end $$;

-- Treinador: agenda ou edita um treino de corrida no dia do aluno.
create or replace function public.coach_save_planned(p_student uuid, p_id uuid, p_day date, p_name text, p_steps jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r public.planned_workouts;
begin
  perform public._require_student(p_student);
  insert into public.planned_workouts (id, user_id, day, name, steps, coach_id, prescribed, updated_at)
  values (p_id, p_student, p_day, p_name, p_steps, auth.uid(), p_steps, now())
  on conflict (id) do update
    set name = excluded.name, steps = excluded.steps, prescribed = excluded.prescribed,
        coach_id = excluded.coach_id, updated_at = now()
    where public.planned_workouts.user_id = p_student
  returning * into r;
  if r.id is null then raise exception 'not found' using errcode = 'P0002'; end if;
  return to_jsonb(r) - 'user_id';
end $$;

create or replace function public.coach_delete_planned(p_student uuid, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._require_student(p_student);
  delete from public.planned_workouts where id = p_id and user_id = p_student;
end $$;

-- Treinador: agenda ou edita um treino de força (só enquanto não foi feito).
create or replace function public.coach_save_strength(p_student uuid, p_id uuid, p_day date, p_name text, p_exercises jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  perform public._require_student(p_student);
  insert into public.strength_sessions (id, user_id, status, day, name, exercises, coach_id, prescribed, updated_at)
  values (p_id, p_student, 'planned', p_day, p_name, p_exercises, auth.uid(), p_exercises, now())
  on conflict (id) do update
    set name = excluded.name, exercises = excluded.exercises, prescribed = excluded.prescribed,
        coach_id = excluded.coach_id, updated_at = now()
    where public.strength_sessions.user_id = p_student and public.strength_sessions.status = 'planned';
  get diagnostics n = row_count;
  if n = 0 then raise exception 'not found' using errcode = 'P0002'; end if;
end $$;

create or replace function public.coach_delete_strength(p_student uuid, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._require_student(p_student);
  delete from public.strength_sessions where id = p_id and user_id = p_student;
end $$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'coach_invite_code()', 'coach_invite_info(text)', 'coach_accept(text)', 'my_coach()', 'coach_leave()',
    'coach_students()', 'coach_student_endurance(uuid, date, date)', 'coach_student_activity(uuid, uuid)',
    'coach_student_strength(uuid, date, date)', 'coach_save_planned(uuid, uuid, date, text, jsonb)',
    'coach_delete_planned(uuid, uuid)', 'coach_save_strength(uuid, uuid, date, text, jsonb)',
    'coach_delete_strength(uuid, uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Libera o Eric como treinador.
insert into public.beta_features (user_id, feature)
select id, 'coach' from auth.users where email = 'erichamers@gmail.com'
on conflict do nothing;
