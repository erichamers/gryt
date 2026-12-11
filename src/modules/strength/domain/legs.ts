import { exerciseById } from './catalog';
import type { Muscle, StrengthSession } from './types';

// Perna pesada: base do aviso "pernas cansadas" da Home (força pesada de pernas prejudica tiro e limiar por 24–48 h).
const LEG_MUSCLES = new Set<Muscle>(['quadriceps', 'gluteal', 'hamstring', 'calves', 'adductors']);
const MIN_LEG_SETS = 6;
const MIN_RPE = 6;

/** Sessão feita com 6+ séries concluídas de perna e RPE 6+ (sem RPE anotado também conta). */
export function isHeavyLegs(s: Pick<StrengthSession, 'exercises' | 'rpe'>): boolean {
  if (s.rpe !== null && s.rpe < MIN_RPE) return false;
  let sets = 0;
  for (const ex of s.exercises) {
    if (!ex.exerciseId || !LEG_MUSCLES.has(exerciseById(ex.exerciseId).target)) continue;
    sets += ex.sets.filter((x) => x.done).length;
  }
  return sets >= MIN_LEG_SETS;
}
