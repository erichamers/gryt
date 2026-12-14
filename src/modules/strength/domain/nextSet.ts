import { exerciseById } from './catalog';
import type { SetEntry, WorkoutExercise } from './types';

export type NextSet = { exercise: string; index: number; total: number; reps: number | null; kg: number | null };

/** Próxima série a fazer: no exercício aberto, senão no primeiro com série pendente. Peso/reps do plano quando vazios. */
export function nextSet(
  exercises: WorkoutExercise[],
  plan: { key: string; sets: SetEntry[] }[],
  currentKey: string | null,
): NextSet | null {
  const pending = (e: WorkoutExercise) => e.sets.some((x) => !x.done);
  const ex = exercises.find((e) => e.key === currentKey && pending(e)) ?? exercises.find(pending);
  if (!ex) return null;
  const i = ex.sets.findIndex((x) => !x.done);
  const planned = plan.find((p) => p.key === ex.key)?.sets[i];
  return {
    exercise: ex.label && !ex.exerciseId ? ex.label : exerciseById(ex.exerciseId).name,
    index: i,
    total: ex.sets.length,
    reps: ex.sets[i].reps ?? planned?.reps ?? null,
    kg: ex.sets[i].kg ?? planned?.kg ?? null,
  };
}
