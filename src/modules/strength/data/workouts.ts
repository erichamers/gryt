import { estimatedSeconds } from '../domain/stats';
import { supabase } from '../../../core/supabase';
import type { StrengthSession, StrengthWorkout, WorkoutExercise } from '../domain/types';
import { isHeavyLegs } from '../domain/legs';

// Biblioteca de treinos de força (strength_workouts) e sessões (strength_sessions).

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const parseExercises = (v: any): WorkoutExercise[] => (Array.isArray(v) ? v : []);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toWorkout(r: any): StrengthWorkout {
  return { id: r.id, name: r.name, exercises: parseExercises(r.exercises), updatedAt: r.updated_at, forStudents: !!r.for_students };
}

export async function fetchStrengthWorkouts(): Promise<StrengthWorkout[]> {
  const { data, error } = await supabase
    .from('strength_workouts')
    .select('id, name, exercises, updated_at, for_students')
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map(toWorkout);
}

export async function fetchStrengthWorkout(id: string): Promise<StrengthWorkout | null> {
  const { data, error } = await supabase
    .from('strength_workouts')
    .select('id, name, exercises, updated_at, for_students')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data ? toWorkout(data) : null;
}

/** Cria (sem id) ou atualiza. Retorna o id. */
export async function saveStrengthWorkout(w: {
  id?: string;
  name: string;
  exercises: WorkoutExercise[];
  /** Só ao criar: grupo "Alunos" da biblioteca do treinador. */
  forStudents?: boolean;
}): Promise<string> {
  const row = { name: w.name, exercises: w.exercises, updated_at: new Date().toISOString() };
  if (w.id) {
    const { error } = await supabase.from('strength_workouts').update(row).eq('id', w.id);
    if (error) throw error;
    return w.id;
  }
  const { data, error } = await supabase
    .from('strength_workouts')
    .insert({ ...row, for_students: !!w.forStudents })
    .select('id')
    .single();
  if (error) throw error;
  return data.id;
}

/** Move o treino entre "Meus" e "Alunos" (biblioteca do treinador). */
export async function setStrengthWorkoutForStudents(id: string, forStudents: boolean): Promise<void> {
  const { error } = await supabase.from('strength_workouts').update({ for_students: forStudents }).eq('id', id);
  if (error) throw error;
}

export async function deleteStrengthWorkout(id: string): Promise<void> {
  const { error } = await supabase.from('strength_workouts').delete().eq('id', id);
  if (error) throw error;
}

const SESSION_COLUMNS = 'id, workout_id, status, day, name, exercises, started_at, ended_at, load, rpe, coach_id, prescribed';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toSession(r: any): StrengthSession {
  return {
    id: r.id,
    workoutId: r.workout_id ?? null,
    status: r.status,
    day: r.day,
    name: r.name,
    exercises: parseExercises(r.exercises),
    startedAt: r.started_at ?? null,
    endedAt: r.ended_at ?? null,
    load: r.load ?? null,
    rpe: r.rpe ?? null,
    coachId: r.coach_id ?? null,
    prescribed: r.prescribed ? parseExercises(r.prescribed) : null,
  };
}

/** Sessões feitas, da mais recente para a mais antiga. */
export async function fetchDoneSessions(): Promise<StrengthSession[]> {
  const { data, error } = await supabase
    .from('strength_sessions')
    .select(SESSION_COLUMNS)
    .eq('status', 'done')
    .order('ended_at', { ascending: false })
    .limit(500);
  if (error) throw error;
  return (data ?? []).map(toSession);
}

/** Sessões (agendadas e feitas) entre dois dias, inclusive. */
export async function fetchSessionsBetween(from: string, to: string): Promise<StrengthSession[]> {
  const { data, error } = await supabase
    .from('strength_sessions')
    .select(SESSION_COLUMNS)
    .gte('day', from)
    .lte('day', to)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(toSession);
}

export async function fetchSession(id: string): Promise<StrengthSession | null> {
  const { data, error } = await supabase.from('strength_sessions').select(SESSION_COLUMNS).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? toSession(data) : null;
}

/** Grava a sessão (id gerado no app: reenviar não duplica). */
export async function upsertSession(s: StrengthSession): Promise<void> {
  const { error } = await supabase.from('strength_sessions').upsert({
    id: s.id,
    workout_id: s.workoutId,
    status: s.status,
    day: s.day,
    name: s.name,
    exercises: s.exercises,
    started_at: s.startedAt,
    ended_at: s.endedAt,
    load: s.load,
    rpe: s.rpe,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function updateSessionEffort(id: string, rpe: number, load: number): Promise<void> {
  const { error } = await supabase
    .from('strength_sessions')
    .update({ rpe, load, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

export async function updateSessionExercises(id: string, exercises: WorkoutExercise[]): Promise<void> {
  const { error } = await supabase
    .from('strength_sessions')
    .update({ exercises, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

export async function deleteSession(id: string): Promise<void> {
  const { error } = await supabase.from('strength_sessions').delete().eq('id', id);
  if (error) throw error;
}

/** Sessões (feitas e agendadas) entre dois dias, só dia e carga (calendário e fitness/fadiga). */
export async function fetchDays(
  from: string,
  to: string,
  studentId?: string,
): Promise<
  { id: string; day: string; load: number | null; done: boolean; heavyLegs: boolean; endedAt: string | null; durationS: number | null; plannedS: number }[]
> {
  let list: StrengthSession[];
  if (studentId) list = await fetchStudentSessions(studentId, from, to);
  else {
    const { data, error } = await supabase.from('strength_sessions').select(SESSION_COLUMNS).gte('day', from).lte('day', to);
    if (error) throw error;
    list = (data ?? []).map(toSession);
  }
  return list.map((s) => {
    const done = s.status === 'done';
    const durationS = done && s.startedAt && s.endedAt ? Math.max(0, (Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 1000) : null;
    return { id: s.id, day: s.day, load: done ? s.load : null, done, heavyLegs: done && isHeavyLegs(s), endedAt: s.endedAt, durationS, plannedS: estimatedSeconds(s.exercises) };
  });
}

/** Agenda no dia uma cópia independente do treino (editar a cópia não muda a biblioteca). */
export async function scheduleStrengthWorkout(
  w: { id: string | null; name: string; exercises: WorkoutExercise[] },
  day: string,
  id: string,
) {
  await upsertSession({
    id,
    workoutId: w.id,
    status: 'planned',
    day,
    name: w.name,
    exercises: w.exercises,
    startedAt: null,
    endedAt: null,
    load: null,
    rpe: null,
  });
}

/** Edita a cópia agendada (nome e exercícios). */
export async function updatePlannedSession(id: string, name: string, exercises: WorkoutExercise[]): Promise<void> {
  const { error } = await supabase
    .from('strength_sessions')
    .update({ name, exercises, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

/** Muda o dia da sessão agendada (reagendar). */
export async function movePlannedSession(id: string, day: string): Promise<void> {
  const { error } = await supabase
    .from('strength_sessions')
    .update({ day, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'planned');
  if (error) throw error;
}

// ---------- Treinador: força de um aluno (funções coach_* no banco conferem o vínculo) ----------

export async function fetchStudentSessions(studentId: string, from: string, to: string): Promise<StrengthSession[]> {
  const { data, error } = await supabase.rpc('coach_student_strength', { p_student: studentId, p_from: from, p_to: to });
  if (error) throw error;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((data ?? []) as any[]).map(toSession);
}

/** Agenda ou edita (só enquanto não foi feita) a sessão no dia do aluno. */
export async function saveStudentSession(
  studentId: string,
  s: { id: string; day: string; name: string; exercises: WorkoutExercise[] },
): Promise<void> {
  const { error } = await supabase.rpc('coach_save_strength', {
    p_student: studentId,
    p_id: s.id,
    p_day: s.day,
    p_name: s.name,
    p_exercises: s.exercises,
  });
  if (error) throw error;
}

export async function moveStudentSession(studentId: string, id: string, day: string): Promise<void> {
  const { error } = await supabase.rpc('coach_move_strength', { p_student: studentId, p_id: id, p_day: day });
  if (error) throw error;
}

export async function deleteStudentSession(studentId: string, id: string): Promise<void> {
  const { error } = await supabase.rpc('coach_delete_strength', { p_student: studentId, p_id: id });
  if (error) throw error;
}
