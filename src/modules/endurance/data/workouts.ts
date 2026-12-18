import { supabase } from '../../../core/supabase';
import type { DayKey } from '../domain/calendar';
import { parseBlocks, type Workout } from '../domain/workout';
import * as Crypto from 'expo-crypto';
import { removePlannedFromAppleWatch, syncPlannedToAppleWatch } from './appleWatchWorkouts';
import { removePlannedFromGarmin, syncPlannedToGarmin } from './garminSync';

// Biblioteca de treinos (tabela workouts) e treinos agendados no calendário (tabela planned_workouts).

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toWorkout(r: any): Workout {
  return { id: r.id, name: r.name, steps: parseBlocks(r.steps), updatedAt: r.updated_at, forStudents: !!r.for_students };
}

export async function fetchWorkouts(): Promise<Workout[]> {
  const { data, error } = await supabase
    .from('workouts')
    .select('id, name, steps, updated_at, for_students')
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map(toWorkout);
}

export async function fetchWorkout(id: string): Promise<Workout | null> {
  const { data, error } = await supabase
    .from('workouts')
    .select('id, name, steps, updated_at, for_students')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data ? toWorkout(data) : null;
}

/** Cria (sem id) ou atualiza o treino. Retorna o id. */
/** forStudents: só ao criar, marca o treino do grupo "Alunos" da biblioteca do treinador. */
export async function saveWorkout(w: {
  id?: string;
  name: string;
  steps: Workout['steps'];
  forStudents?: boolean;
}): Promise<string> {
  const row = { name: w.name, steps: w.steps, updated_at: new Date().toISOString() };
  if (w.id) {
    const { error } = await supabase.from('workouts').update(row).eq('id', w.id);
    if (error) throw error;
    return w.id;
  }
  const { data, error } = await supabase
    .from('workouts')
    .insert({ ...row, for_students: !!w.forStudents })
    .select('id')
    .single();
  if (error) throw error;
  return data.id;
}

/** Move o treino entre "Meus" e "Alunos" (biblioteca do treinador). */
export async function setWorkoutForStudents(id: string, forStudents: boolean): Promise<void> {
  const { error } = await supabase.from('workouts').update({ for_students: forStudents }).eq('id', id);
  if (error) throw error;
}

export async function deleteWorkout(id: string): Promise<void> {
  const { error } = await supabase.from('workouts').delete().eq('id', id);
  if (error) throw error;
}

/** Treino agendado: cópia independente (nome e etapas próprios) do treino da biblioteca de onde veio. */
/** doneAt: marcado como feito à mão (quando o relógio não registrou a corrida). */
/** coachId: agendado pelo treinador; prescribed: etapas como o treinador mandou (o aluno pode mudar). */
export type PlannedWorkout = {
  id: string;
  day: DayKey;
  workout: Workout;
  doneAt: string | null;
  coachId: string | null;
  prescribed: Workout['steps'] | null;
};

const PLANNED_COLUMNS = 'id, day, name, steps, workout_id, updated_at, done_at, coach_id, prescribed';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toPlanned(r: any): PlannedWorkout {
  return {
    id: r.id,
    day: r.day,
    doneAt: r.done_at ?? null,
    coachId: r.coach_id ?? null,
    prescribed: r.prescribed ? parseBlocks(r.prescribed) : null,
    workout: {
      id: r.id,
      templateId: r.workout_id ?? null,
      name: r.name,
      steps: parseBlocks(r.steps),
      updatedAt: r.updated_at,
    },
  };
}

/** Treinos agendados entre dois dias (inclusive). */
export async function fetchPlannedBetween(from: DayKey, to: DayKey): Promise<PlannedWorkout[]> {
  const { data, error } = await supabase
    .from('planned_workouts')
    .select(PLANNED_COLUMNS)
    .gte('day', from)
    .lte('day', to)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(toPlanned);
}

export async function fetchPlanned(id: string): Promise<PlannedWorkout | null> {
  const { data, error } = await supabase.from('planned_workouts').select(PLANNED_COLUMNS).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? toPlanned(data) : null;
}

/** Edita só a cópia agendada; a biblioteca não muda. */
export async function updatePlanned(id: string, w: { name: string; steps: Workout['steps'] }): Promise<void> {
  const { data, error } = await supabase
    .from('planned_workouts')
    .update({ name: w.name, steps: w.steps, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select(PLANNED_COLUMNS)
    .single();
  if (error) throw error;
  void syncPlannedToGarmin([toPlanned(data)]);
  void syncPlannedToAppleWatch([toPlanned(data)]);
}

/** Muda o dia da cópia agendada (reagendar) e manda de novo ao relógio, que troca a anterior pelo mesmo id. */
export async function movePlanned(id: string, day: DayKey): Promise<void> {
  const { data, error } = await supabase
    .from('planned_workouts')
    .update({ day, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select(PLANNED_COLUMNS)
    .single();
  if (error) throw error;
  void syncPlannedToGarmin([toPlanned(data)]);
  void syncPlannedToAppleWatch([toPlanned(data)]);
}

/** Marca (ou desmarca) o treino agendado como feito, sem corrida do relógio. */
export async function setPlannedDone(id: string, done: boolean): Promise<void> {
  const { error } = await supabase
    .from('planned_workouts')
    .update({ done_at: done ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) throw error;
}

/**
 * Agenda uma cópia do treino em cada dia. templateId = treino da biblioteca de origem (null se não houver).
 * ids: id de cada agendamento, gerado no app e reaproveitado ao tentar de novo. Se a resposta de uma
 * tentativa se perder depois de gravar, a nova tentativa grava por cima em vez de duplicar.
 */
export async function scheduleWorkoutOnDays(
  w: { templateId: string | null; name: string; steps: Workout['steps'] },
  days: DayKey[],
  ids: Record<DayKey, string> = {},
): Promise<void> {
  if (!days.length) return;
  const rows = days.map((day) => ({
    id: (ids[day] ??= Crypto.randomUUID()),
    workout_id: w.templateId,
    day,
    name: w.name,
    steps: w.steps,
  }));
  const { data, error } = await supabase
    .from('planned_workouts')
    .upsert(rows, { onConflict: 'id' })
    .select(PLANNED_COLUMNS);
  if (error) throw error;
  void syncPlannedToGarmin((data ?? []).map(toPlanned));
  void syncPlannedToAppleWatch((data ?? []).map(toPlanned));
}

/**
 * Agenda vários treinos diferentes de uma vez (plano pronto): cada item vira uma cópia independente
 * no seu dia, sem treino da biblioteca de origem. ids como em scheduleWorkoutOnDays (tentar de novo não duplica).
 */
export async function scheduleMany(
  items: { day: DayKey; name: string; steps: Workout['steps'] }[],
  ids: string[] = [],
  planId: string | null = null,
): Promise<void> {
  if (!items.length) return;
  const rows = items.map((it, i) => ({
    id: (ids[i] ??= Crypto.randomUUID()),
    workout_id: null,
    plan_id: planId,
    day: it.day,
    name: it.name,
    steps: it.steps,
  }));
  const { data, error } = await supabase
    .from('planned_workouts')
    .upsert(rows, { onConflict: 'id' })
    .select(PLANNED_COLUMNS);
  if (error) throw error;
  void syncPlannedToGarmin((data ?? []).map(toPlanned));
  void syncPlannedToAppleWatch((data ?? []).map(toPlanned));
}

/** Próximo treino ainda por fazer de um plano pronto já começado (de hoje em diante), ou null. */
export async function nextPlanDay(planId: string, today: DayKey): Promise<DayKey | null> {
  const { data, error } = await supabase
    .from('planned_workouts')
    .select('day')
    .eq('plan_id', planId)
    .gte('day', today)
    .is('done_at', null)
    .order('day')
    .limit(1);
  if (error) throw error;
  return (data?.[0]?.day as DayKey | undefined) ?? null;
}

export async function unscheduleWorkout(id: string): Promise<void> {
  const { error } = await supabase.from('planned_workouts').delete().eq('id', id);
  if (error) throw error;
  void removePlannedFromGarmin(id);
  void removePlannedFromAppleWatch(id);
}
