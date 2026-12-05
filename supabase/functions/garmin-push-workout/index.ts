// Envia um treino do Gryt para o Garmin Connect (Training API V2) e, se vier uma data, agenda no calendário.
// Corpo: { workout: GrytWorkout, date?: 'YYYY-MM-DD' }
// Se o mesmo treino já foi enviado antes, a versão antiga é apagada na Garmin e substituída.
import { admin, handler, HttpError, json, requireUser } from '../_shared/supabase.ts';
import { accessTokenFor, garminFetch, garminJson } from '../_shared/garmin.ts';
import { type AthleteProfile, type GrytWorkout, toGarminWorkout, WorkoutError } from '../_shared/workout.ts';

const WORKOUT_URL = '/workoutportal/workout/v2';
const SCHEDULE_URL = '/training-api/schedule';

Deno.serve(handler(async (req) => {
  const user = await requireUser(req);
  const { workout, date } = (await req.json().catch(() => ({}))) as { workout?: GrytWorkout; date?: string };
  if (!workout?.id || !workout.name || !Array.isArray(workout.steps)) throw new HttpError(400, 'Treino inválido');
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, 'Data inválida');

  const { data: conn } = await admin
    .from('garmin_connections')
    .select('permissions')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!conn) throw new HttpError(409, 'Conecte a Garmin primeiro');
  if (!conn.permissions.includes('WORKOUT_IMPORT')) {
    throw new HttpError(403, 'Você não autorizou o envio de treinos na Garmin. Reconecte e marque essa permissão.');
  }

  const { data: profile } = await admin
    .from('athlete_profiles')
    .select('max_hr, threshold_hr, threshold_pace_s_per_km')
    .eq('user_id', user.id)
    .maybeSingle();

  let payload;
  try {
    payload = toGarminWorkout(workout, (profile ?? { max_hr: null, threshold_hr: null, threshold_pace_s_per_km: null }) as AthleteProfile);
  } catch (e) {
    if (e instanceof WorkoutError) throw new HttpError(422, e.message);
    throw e;
  }

  const token = await accessTokenFor(user.id);

  // Remove versões anteriores deste treino na Garmin (o agendamento cai junto com o treino).
  const { data: previous } = await admin
    .from('garmin_workout_exports')
    .select('id, garmin_workout_id')
    .eq('user_id', user.id)
    .eq('gryt_workout_id', workout.id);
  for (const p of previous ?? []) {
    const res = await garminFetch(token, `${WORKOUT_URL}/${p.garmin_workout_id}`, { method: 'DELETE' });
    if (res.ok || res.status === 404) await admin.from('garmin_workout_exports').delete().eq('id', p.id);
  }

  const created = await garminJson<{ workoutId: number }>(token, WORKOUT_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  let scheduleId: number | null = null;
  if (date) {
    const s = await garminJson<number | { scheduleId?: number }>(token, SCHEDULE_URL, {
      method: 'POST',
      body: JSON.stringify({ workoutId: created.workoutId, date }),
    });
    scheduleId = typeof s === 'number' ? s : s?.scheduleId ?? null;
  }

  await admin.from('garmin_workout_exports').insert({
    user_id: user.id,
    gryt_workout_id: workout.id,
    garmin_workout_id: created.workoutId,
    garmin_schedule_id: scheduleId,
    scheduled_date: date ?? null,
  });

  return json({ ok: true, garmin_workout_id: created.workoutId, garmin_schedule_id: scheduleId });
}));
