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
  // Plano já terminado antes: os treinos antigos deixam de contar no progresso do novo começo.
  if (planId && !ids.length) await supabase.from('planned_workouts').update({ plan_id: null }).eq('plan_id', planId);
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

export type PlanRow = { id: string; day: DayKey; name: string; done: boolean };

/** Treinos agendados de um plano pronto (plan_id), em ordem de dia. */
export async function fetchPlanRows(planId: string): Promise<PlanRow[]> {
  const { data, error } = await supabase
    .from('planned_workouts')
    .select('id, day, name, done_at')
    .eq('plan_id', planId)
    .order('day');
  if (error) throw error;
  return (data ?? []).map((r) => ({ id: r.id, day: r.day, name: r.name, done: !!r.done_at }));
}

/** Próximo treino por fazer de um plano começado (de hoje em diante), ou null se o plano não está em andamento. */
export const nextPlanRow = (rows: PlanRow[], today: DayKey) => rows.find((r) => !r.done && r.day >= today) ?? null;

export async function nextPlanDay(planId: string, today: DayKey): Promise<DayKey | null> {
  return nextPlanRow(await fetchPlanRows(planId), today)?.day ?? null;
}

/**
 * Cancela um plano pronto: apaga os treinos de hoje em diante ainda não feitos (aqui, na Garmin e no
 * Apple Watch) e desliga do plano os que ficam, para um novo começo não misturar o progresso.
 */
export async function cancelPlan(planId: string, today: DayKey): Promise<void> {
  const { data, error } = await supabase
    .from('planned_workouts')
    .delete()
    .eq('plan_id', planId)
    .gte('day', today)
    .is('done_at', null)
    .select('id');
  if (error) throw error;
  const { error: e2 } = await supabase.from('planned_workouts').update({ plan_id: null }).eq('plan_id', planId);
  if (e2) throw e2;
  // Um por vez: a Garmin recusa muitas exclusões seguidas.
  void (async () => {
    for (const r of data ?? []) {
      await removePlannedFromGarmin(r.id);
      await removePlannedFromAppleWatch(r.id);
    }
  })();
}

export async function unscheduleWorkout(id: string): Promise<void> {
  const { error } = await supabase.from('planned_workouts').delete().eq('id', id);
  if (error) throw error;
  void removePlannedFromGarmin(id);
  void removePlannedFromAppleWatch(id);
}
