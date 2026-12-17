import * as Crypto from 'expo-crypto';
import type { ImportedExercise, ImportedStrength } from '../../../core/importedStrength';
import { newKey } from '../domain/stats';
import type { WorkoutExercise } from '../domain/types';
import type { StudentRef } from '../../../core/coach';
import { fetchStrengthWorkouts, saveStrengthWorkout, saveStudentSession, scheduleStrengthWorkout } from './workouts';

// Rascunho importado (core/importedStrength) <-> exercícios do módulo de força.

export function toWorkoutExercises(list: ImportedExercise[]): WorkoutExercise[] {
  return list.map((e) => ({
    key: e.key || newKey(),
    exerciseId: e.exerciseId ?? '',
    sets: e.sets.map((s) => ({ kg: s.kg, reps: s.reps })),
    restS: e.restS ?? 90,
    ...(e.exerciseId ? {} : { label: e.name }),
  }));
}

export function toImportedExercises(list: WorkoutExercise[]): ImportedExercise[] {
  return list.map((e) => ({
    key: e.key,
    exerciseId: e.exerciseId || null,
    name: e.label ?? '',
    sets: e.sets.map((s) => ({ kg: s.kg, reps: s.reps })),
    restS: e.restS,
  }));
}

/** Só os exercícios do catálogo vão para o banco (o que ficou sem escolher sai). */
export const savable = (list: WorkoutExercise[]) => list.filter((e) => e.exerciseId).map(({ label: _, ...e }) => e);

export async function saveImported(item: ImportedStrength, day: string | null, student?: StudentRef): Promise<void> {
  const exercises = savable(toWorkoutExercises(item.exercises));
  if (!exercises.length) return;
  if (student) {
    if (!day) throw new Error('Sem dia');
    // Também fica na biblioteca do treinador (como ao montar à mão), uma vez só se já existe igual.
    const sig = (name: string, ex: unknown) =>
      `${name.trim().toLowerCase()}|${JSON.stringify(ex, (k, v) => (k === 'key' ? undefined : v))}`;
    const mine = sig(item.name, exercises);
    if (!(await fetchStrengthWorkouts()).some((w) => sig(w.name, w.exercises) === mine))
      await saveStrengthWorkout({ name: item.name, exercises, forStudents: true });
    await saveStudentSession(student.id, { id: Crypto.randomUUID(), day, name: item.name, exercises });
    return;
  }
  if (day) await scheduleStrengthWorkout({ id: null, name: item.name, exercises }, day, Crypto.randomUUID());
  else await saveStrengthWorkout({ name: item.name, exercises });
}
