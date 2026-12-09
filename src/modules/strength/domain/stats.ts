import { exerciseById } from './catalog';
import type { Muscle, SetEntry, StrengthSession, WorkoutExercise } from './types';

/** Valor efetivo da série: o digitado ou, sem ele, o planejado (placeholder). */
export const effective = (s: SetEntry, planned?: SetEntry) => ({
  kg: s.kg ?? planned?.kg ?? null,
  reps: s.reps ?? planned?.reps ?? null,
});

export const doneSets = (exs: WorkoutExercise[]) => exs.flatMap((e) => e.sets.filter((s) => s.done));

export function totalSets(exs: WorkoutExercise[]): number {
  return exs.reduce((n, e) => n + e.sets.length, 0);
}

/** Volume (kg × reps) das séries feitas. */
export function volumeKg(exs: WorkoutExercise[]): number {
  return doneSets(exs).reduce((v, s) => v + (s.kg ?? 0) * (s.reps ?? 0), 0);
}

/** Tempo estimado do treino: ~45 s por série + descanso entre séries. */
export function estimatedSeconds(exs: WorkoutExercise[]): number {
  return exs.reduce((t, e) => t + e.sets.length * 45 + Math.max(0, e.sets.length - 1) * e.restS, 0);
}

/**
 * Carga da sessão, na mesma escala da carga da corrida (TSS: 100 = 1 h no limiar).
 * Com RPE: minutos × RPE ÷ 6 (1 h em RPE 6 ≈ 60, como 1 h moderada; 1 h em RPE 10 ≈ 100).
 * Sem RPE: ~3,5 pontos por série feita (17 séries ≈ 60).
 */
export function sessionLoad(exs: WorkoutExercise[], rpe?: number | null, seconds?: number | null): number {
  if (rpe && seconds && seconds > 0) return Math.round(((seconds / 60) * rpe) / 6);
  return Math.round(doneSets(exs).length * 3.5);
}

/** Séries feitas por músculo: principal conta 1, secundário 0,5. */
export function muscleWork(exs: WorkoutExercise[]): Map<Muscle, number> {
  const m = new Map<Muscle, number>();
  for (const e of exs) {
    const n = e.sets.filter((s) => s.done).length;
    if (!n) continue;
    const ex = exerciseById(e.exerciseId);
    m.set(ex.target, (m.get(ex.target) ?? 0) + n);
    for (const s of ex.secondary) m.set(s, (m.get(s) ?? 0) + n * 0.5);
  }
  return m;
}

const maxKg = (sets: SetEntry[]) => sets.reduce((m, s) => (s.done && s.kg && s.reps ? Math.max(m, s.kg) : m), 0);

/** Exercícios (exerciseId) desta sessão com peso acima do maior já feito antes. */
export function records(session: StrengthSession, history: StrengthSession[]): Set<string> {
  const best = new Map<string, number>();
  for (const h of history) {
    if (h.id === session.id || h.status !== 'done' || (h.endedAt ?? '') >= (session.endedAt ?? '￿')) continue;
    for (const e of h.exercises) best.set(e.exerciseId, Math.max(best.get(e.exerciseId) ?? 0, maxKg(e.sets)));
  }
  const out = new Set<string>();
  for (const e of session.exercises) {
    const before = best.get(e.exerciseId);
    const now = maxKg(e.sets);
    if (before !== undefined && before > 0 && now > before) out.add(e.exerciseId);
  }
  return out;
}

/** Séries feitas da última vez em que o exercício apareceu (para a coluna ANTERIOR). */
export function previousSets(exerciseId: string, history: StrengthSession[], excludeId?: string): SetEntry[] {
  for (const h of history) {
    if (h.id === excludeId || h.status !== 'done') continue;
    const e = h.exercises.find((x) => x.exerciseId === exerciseId);
    if (e) return e.sets.filter((s) => s.done);
  }
  return [];
}

export function formatKg(kg: number | null): string {
  if (kg === null) return '';
  return String(Math.round(kg * 100) / 100).replace('.', ',');
}

export function parseKg(text: string): number | null {
  const v = parseFloat(text.replace(',', '.'));
  return Number.isFinite(v) ? v : null;
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export const newKey = () => Math.random().toString(36).slice(2, 10);

export function newWorkoutExercise(exerciseId: string): WorkoutExercise {
  return {
    key: newKey(),
    exerciseId,
    sets: [
      { kg: null, reps: 10 },
      { kg: null, reps: 10 },
      { kg: null, reps: 10 },
    ],
    restS: 90,
  };
}
