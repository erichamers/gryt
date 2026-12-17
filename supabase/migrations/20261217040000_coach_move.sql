-- Treinador muda o dia de um treino agendado do aluno (reagendar), sem mexer no que foi prescrito.

create or replace function public.coach_move_planned(p_student uuid, p_id uuid, p_day date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.planned_workouts;
begin
  perform public._require_student(p_student);
  update public.planned_workouts set day = p_day, updated_at = now()
    where id = p_id and user_id = p_student
  returning * into r;
  if r.id is null then raise exception 'not found' using errcode = 'P0002'; end if;
  return to_jsonb(r) - 'user_id';
end $$;

create or replace function public.coach_move_strength(p_student uuid, p_id uuid, p_day date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
begin
  perform public._require_student(p_student);
  update public.strength_sessions set day = p_day, updated_at = now()
    where id = p_id and user_id = p_student and status = 'planned';
  get diagnostics n = row_count;
  if n = 0 then raise exception 'not found' using errcode = 'P0002'; end if;
end $$;

revoke all on function public.coach_move_planned(uuid, uuid, date) from public, anon;
revoke all on function public.coach_move_strength(uuid, uuid, date) from public, anon;
grant execute on function public.coach_move_planned(uuid, uuid, date) to authenticated;
grant execute on function public.coach_move_strength(uuid, uuid, date) to authenticated;
