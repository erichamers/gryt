import * as Crypto from 'expo-crypto';
import { supabase } from '../../../core/supabase';
import type { StudentRef } from '../../../core/coach';
import { todayKey, type DayKey } from '../domain/calendar';
import { MissingProfileError, toExport } from '../domain/garminExport';
import type { Context, Workout } from '../domain/workout';
import { toDetail, toSummary, type ActivityDetail, type ActivitySummary } from './activities';
import { profileFromRow } from './athleteProfile';
import { removeWorkoutFromGarmin, sendWorkoutToGarmin } from './garmin';
import { toPlanned, type PlannedWorkout } from './workouts';

// Corrida de um aluno, vista e agendada pelo treinador (funções coach_* no banco conferem o vínculo).

export type StudentEndurance = {
  ctx: Context;
  connectedAt: string | null;
  activities: ActivitySummary[];
  planned: PlannedWorkout[];
};

export async function fetchStudentEndurance(studentId: string, from: DayKey, to: DayKey): Promise<StudentEndurance> {
  const { data, error } = await supabase.rpc('coach_student_endurance', { p_student: studentId, p_from: from, p_to: to });
  if (error) throw error;
  return {
    ctx: profileFromRow(data?.profile ?? null),
    connectedAt: data?.connected_at ?? null,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    activities: ((data?.activities ?? []) as any[]).map(toSummary),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    planned: ((data?.planned ?? []) as any[]).map(toPlanned),
  };
}

export async function fetchStudentActivity(studentId: string, id: string): Promise<ActivityDetail> {
  const { data, error } = await supabase.rpc('coach_student_activity', { p_student: studentId, p_id: id });
  if (error) throw error;
  if (!data) throw new Error('Corrida não encontrada');
  return toDetail(data);
}

/** Agenda (sem id) ou edita o treino no dia do aluno e manda para o relógio dele. */
export async function saveStudentPlanned(
  student: StudentRef,
  w: { id?: string; day: DayKey; name: string; steps: Workout['steps'] },
  ctx: Context,
): Promise<PlannedWorkout> {
  const { data, error } = await supabase.rpc('coach_save_planned', {
    p_student: student.id,
    p_id: w.id ?? Crypto.randomUUID(),
    p_day: w.day,
    p_name: w.name,
    p_steps: w.steps,
  });
  if (error) throw error;
  const planned = toPlanned(data);
  void pushToStudentWatch(student.id, planned, ctx);
  return planned;
}

/** Muda o dia do treino do aluno (reagendar) e manda de novo ao relógio dele. */
export async function moveStudentPlanned(student: StudentRef, id: string, day: DayKey, ctx: Context): Promise<void> {
  const { data, error } = await supabase.rpc('coach_move_planned', { p_student: student.id, p_id: id, p_day: day });
  if (error) throw error;
  void pushToStudentWatch(student.id, toPlanned(data), ctx);
}

export async function deleteStudentPlanned(student: StudentRef, id: string): Promise<void> {
  const { error } = await supabase.rpc('coach_delete_planned', { p_student: student.id, p_id: id });
  if (error) throw error;
  removeWorkoutFromGarmin(id, student.id).catch((e) => console.warn('remover do relógio do aluno falhou', e));
}

// Garmin do aluno, pelo servidor. Sem Garmin conectada ou sem limiar para um alvo em %, não vai (sem aviso:
// quem resolve é o aluno). No Apple Watch, o app do aluno agenda sozinho ao abrir.
async function pushToStudentWatch(studentId: string, p: PlannedWorkout, ctx: Context) {
  if (p.day < todayKey()) return;
  try {
    await sendWorkoutToGarmin(toExport({ ...p.workout, id: p.id }, ctx), p.day, studentId);
  } catch (e) {
    if (!(e instanceof MissingProfileError) && !String(e).includes('Conecte a Garmin')) console.warn('enviar ao relógio do aluno falhou', e);
  }
}
