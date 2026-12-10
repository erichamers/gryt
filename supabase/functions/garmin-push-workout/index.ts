// Envia um treino do Gryt para o Garmin Connect (Training API V2) e, se vier uma data, agenda no calendário
// da Garmin nesse dia (o relógio baixa na próxima sincronização).
// Corpo: { workout: ExportWorkout, date?: 'YYYY-MM-DD' }. Alvos já vêm resolvidos pelo app (bpm e s/km).
// Se o mesmo treino (mesmo id do Gryt) já foi enviado, a versão antiga é apagada na Garmin e substituída.
// Corpo { remove: '<id do Gryt>' }: apaga da Garmin o que foi enviado com esse id (treino excluído no Gryt).
// Com student (id do aluno): o treinador envia ou apaga no relógio do aluno (confere o vínculo em coach_links).
import { admin, handler, HttpError, json, requireUser } from '../_shared/supabase.ts';
import { accessTokenFor, garminFetch } from '../_shared/garmin.ts';
import { type ExportWorkout, toGarminWorkout, WorkoutError } from '../_shared/workout.ts';

const CREATE_URL = '/workoutportal/workout/v2';
// Caminhos de exclusão conhecidos (V2 e o legado); tenta em ordem.
const DELETE_URLS = ['/training-api/workout/v2/', '/workoutportal/workout/v2/', '/training-api/workout/'];
const SCHEDULE_URL = '/training-api/schedule/';

/** Chamada à Garmin que, se falhar, registra o corpo do erro no log e devolve uma mensagem para o app. */
async function call<T>(token: string, path: string, init: RequestInit): Promise<T> {
  const res = await garminFetch(token, path, init);
  const text = await res.text();
  if (!res.ok) {
    console.error(`Garmin ${init.method} ${path} ${res.status}: ${text}`);
    if (res.status === 401 || res.status === 403 || res.status === 412)
      throw new HttpError(403, 'A Garmin não autorizou o envio de treinos. Reconecte a Garmin no Perfil.');
    if (res.status === 429) throw new HttpError(429, 'Muitos envios seguidos. Tente de novo em um minuto.');
    throw new HttpError(502, 'A Garmin recusou o treino.');
  }
  return (text ? JSON.parse(text) : null) as T;
}

async function deleteGarminWorkout(token: string, workoutId: number): Promise<boolean> {
  for (const base of DELETE_URLS) {
    const res = await garminFetch(token, `${base}${workoutId}`, { method: 'DELETE' });
    if (res.ok) return true;
    console.warn(`Garmin DELETE ${base}${workoutId} ${res.status}: ${await res.text()}`);
  }
  return false;
}

/** Apaga na Garmin (agendamento e treino) tudo o que foi enviado com este id do Gryt. */
async function removeExports(token: string, userId: string, grytId: string) {
  const { data: previous } = await admin
    .from('garmin_workout_exports')
    .select('id, garmin_workout_id, garmin_schedule_id')
    .eq('user_id', userId)
    .eq('gryt_workout_id', grytId);
  for (const p of previous ?? []) {
    if (p.garmin_schedule_id) {
      await garminFetch(token, `${SCHEDULE_URL}${p.garmin_schedule_id}`, { method: 'DELETE' }).catch(() => null);
    }
    await deleteGarminWorkout(token, p.garmin_workout_id);
    // Mesmo se a exclusão falhar (treino já apagado no Garmin Connect), esquecemos o registro.
    await admin.from('garmin_workout_exports').delete().eq('id', p.id);
  }
}

Deno.serve(handler(async (req) => {
  const caller = await requireUser(req);
  const { workout, date, remove, student } = (await req.json().catch(() => ({}))) as {
    workout?: ExportWorkout;
    date?: string;
    remove?: string;
    student?: string;
  };
  let user = caller;
  if (student) {
    const { data: link } = await admin
      .from('coach_links')
      .select('student_id')
      .eq('student_id', student)
      .eq('coach_id', caller.id)
      .maybeSingle();
    if (!link) throw new HttpError(403, 'Aluno não encontrado');
    user = { id: student } as typeof caller;
  }

  if (remove) {
    const { count } = await admin
      .from('garmin_workout_exports')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('gryt_workout_id', remove);
    if (count) await removeExports(await accessTokenFor(user.id), user.id, remove);
    return json({ ok: true, removed: count ?? 0 });
  }

  if (!workout?.id || !Array.isArray(workout.steps)) throw new HttpError(400, 'Treino inválido');
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, 'Data inválida');

  const { data: conn } = await admin
    .from('garmin_connections')
    .select('permissions')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!conn) throw new HttpError(409, 'Conecte a Garmin no Perfil.');
  if (!conn.permissions?.includes('WORKOUT_IMPORT')) {
    throw new HttpError(403, 'A Garmin não autorizou o envio de treinos. Reconecte a Garmin no Perfil.');
  }

  let payload;
  try {
    payload = toGarminWorkout(workout);
  } catch (e) {
    if (e instanceof WorkoutError) throw new HttpError(422, e.message);
    throw e;
  }

  const token = await accessTokenFor(user.id);

  await removeExports(token, user.id, workout.id);

  const created = await call<{ workoutId: number }>(token, CREATE_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!created?.workoutId) throw new HttpError(502, 'A Garmin não devolveu o treino criado.');

  let scheduleId: number | null = null;
  if (date) {
    try {
      const s = await call<number | { scheduleId?: number }>(token, SCHEDULE_URL, {
        method: 'POST',
        body: JSON.stringify({ workoutId: created.workoutId, date }),
      });
      scheduleId = typeof s === 'number' ? s : s?.scheduleId ?? null;
    } catch (e) {
      // Sem agendamento o treino ficaria solto na biblioteca da Garmin: desfaz.
      await deleteGarminWorkout(token, created.workoutId);
      throw e;
    }
  }

  const sentAt = new Date().toISOString();
  await admin.from('garmin_workout_exports').insert({
    user_id: user.id,
    gryt_workout_id: workout.id,
    garmin_workout_id: created.workoutId,
    garmin_schedule_id: scheduleId,
    scheduled_date: date ?? null,
    created_at: sentAt,
  });

  return json({ ok: true, sent_at: sentAt, garmin_workout_id: created.workoutId, garmin_schedule_id: scheduleId });
}));
