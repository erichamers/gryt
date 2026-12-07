import { supabase } from '../../../core/supabase';
import type { DayKey } from '../domain/calendar';
import { parseBlocks, type Workout } from '../domain/workout';

// Biblioteca de treinos (tabela workouts) e treinos agendados no calendário (tabela planned_workouts).

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toWorkout(r: any): Workout {
  return { id: r.id, name: r.name, steps: parseBlocks(r.steps), updatedAt: r.updated_at };
}

export async function fetchWorkouts(): Promise<Workout[]> {
  const { data, error } = await supabase
    .from('workouts')
    .select('id, name, steps, updated_at')
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map(toWorkout);
}

export async function fetchWorkout(id: string): Promise<Workout | null> {
  const { data, error } = await supabase.from('workouts').select('id, name, steps, updated_at').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? toWorkout(data) : null;
}

/** Cria (sem id) ou atualiza o treino. Retorna o id. */
export async function saveWorkout(w: { id?: string; name: string; steps: Workout['steps'] }): Promise<string> {
  const row = { name: w.name, steps: w.steps, updated_at: new Date().toISOString() };
  if (w.id) {
    const { error } = await supabase.from('workouts').update(row).eq('id', w.id);
    if (error) throw error;
    return w.id;
  }
  const { data, error } = await supabase.from('workouts').insert(row).select('id').single();
  if (error) throw error;
  return data.id;
}

export async function deleteWorkout(id: string): Promise<void> {
  const { error } = await supabase.from('workouts').delete().eq('id', id);
  if (error) throw error;
}

export type PlannedWorkout = { id: string; day: DayKey; workout: Workout };

/** Treinos agendados entre dois dias (inclusive). */
export async function fetchPlannedBetween(from: DayKey, to: DayKey): Promise<PlannedWorkout[]> {
  const { data, error } = await supabase
    .from('planned_workouts')
    .select('id, day, workouts(id, name, steps, updated_at)')
    .gte('day', from)
    .lte('day', to)
    .order('created_at', { ascending: true });
  if (error) throw error;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).filter((r: any) => r.workouts).map((r: any) => ({ id: r.id, day: r.day, workout: toWorkout(r.workouts) }));
}

export async function scheduleWorkout(workoutId: string, day: DayKey): Promise<void> {
  await scheduleWorkoutOnDays(workoutId, [day]);
}

/** Agenda o mesmo treino em vários dias de uma vez. */
export async function scheduleWorkoutOnDays(workoutId: string, days: DayKey[]): Promise<void> {
  if (!days.length) return;
  const { error } = await supabase.from('planned_workouts').insert(days.map((day) => ({ workout_id: workoutId, day })));
  if (error) throw error;
}

export async function unscheduleWorkout(id: string): Promise<void> {
  const { error } = await supabase.from('planned_workouts').delete().eq('id', id);
  if (error) throw error;
}
