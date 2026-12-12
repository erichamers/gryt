-- Treinador altera limiares e metodologia de zonas do aluno (mesmos campos do Perfil do atleta).
-- Só as chaves presentes em p_patch mudam: max_hr, threshold_hr, threshold_pace_s_per_km, hr_zone_method, pace_zone_method.
create or replace function public.coach_save_student_profile(p_student uuid, p_patch jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r public.athlete_profiles;
begin
  perform public._require_student(p_student);
  insert into public.athlete_profiles as p
    (user_id, max_hr, threshold_hr, threshold_pace_s_per_km, hr_zone_method, pace_zone_method, updated_at)
  values (
    p_student,
    (p_patch->>'max_hr')::smallint,
    (p_patch->>'threshold_hr')::smallint,
    (p_patch->>'threshold_pace_s_per_km')::numeric,
    coalesce(p_patch->>'hr_zone_method', 'friel_run'),
    coalesce(p_patch->>'pace_zone_method', 'friel_run'),
    now()
  )
  on conflict (user_id) do update set
    max_hr = case when p_patch ? 'max_hr' then excluded.max_hr else p.max_hr end,
    threshold_hr = case when p_patch ? 'threshold_hr' then excluded.threshold_hr else p.threshold_hr end,
    threshold_pace_s_per_km = case when p_patch ? 'threshold_pace_s_per_km' then excluded.threshold_pace_s_per_km else p.threshold_pace_s_per_km end,
    hr_zone_method = case when p_patch ? 'hr_zone_method' then excluded.hr_zone_method else p.hr_zone_method end,
    pace_zone_method = case when p_patch ? 'pace_zone_method' then excluded.pace_zone_method else p.pace_zone_method end,
    updated_at = now()
  returning * into r;
  return to_jsonb(r);
end $$;

revoke all on function public.coach_save_student_profile(uuid, jsonb) from public, anon;
grant execute on function public.coach_save_student_profile(uuid, jsonb) to authenticated;
