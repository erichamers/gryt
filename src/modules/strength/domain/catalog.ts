import type { Exercise, Muscle } from './types';

// Catálogo de exercícios (ExerciseDB Pro em pt-BR), gerado por scripts/strength/build-catalog.mjs.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const RAW = require('../data/catalog.json') as {
  id: string;
  n: string;
  t: Muscle;
  s: Muscle[];
  e: string;
  i: string[];
  h?: 1;
}[];

export const EXERCISES: Exercise[] = RAW.map((r) => ({
  id: r.id,
  name: r.n,
  target: r.t,
  secondary: r.s,
  equipment: r.e,
  instructions: r.i,
}));

const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));
/** Variações repetidas (mesmo nome e equipamento) ficam fora da busca. */
const HIDDEN = new Set(RAW.filter((r) => r.h).map((r) => r.id));

export function exerciseById(id: string): Exercise {
  return BY_ID.get(id) ?? { id, name: 'Exercício', target: 'abs', secondary: [], equipment: '', instructions: [] };
}

const GIF_BASE = 'https://pub-9814bad083004175811888db2045da5c.r2.dev';
export const gifUrl = (id: string) => `${GIF_BASE}/${id}.gif`;
/** Primeiro quadro em WebP pequeno (~6 KB), fundo transparente, para listas. */
export const thumbUrl = (id: string) => `${GIF_BASE}/thumbs/${id}.webp`;

export const MUSCLE_LABEL: Record<Muscle, string> = {
  chest: 'Peito',
  'upper-back': 'Costas',
  'lower-back': 'Lombar',
  trapezius: 'Trapézio',
  deltoids: 'Ombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  forearm: 'Antebraço',
  abs: 'Abdômen',
  obliques: 'Oblíquos',
  quadriceps: 'Quadríceps',
  hamstring: 'Posteriores',
  gluteal: 'Glúteos',
  calves: 'Panturrilhas',
  adductors: 'Adutores',
  tibialis: 'Tibial',
};

export type Group = { label: string; muscles: Muscle[] };
export const GROUPS: Group[] = [
  { label: 'Peito', muscles: ['chest'] },
  { label: 'Costas', muscles: ['upper-back', 'lower-back', 'trapezius'] },
  { label: 'Pernas', muscles: ['quadriceps', 'hamstring', 'gluteal', 'calves', 'adductors', 'tibialis'] },
  { label: 'Ombros', muscles: ['deltoids'] },
  { label: 'Braços', muscles: ['biceps', 'triceps', 'forearm'] },
  { label: 'Core', muscles: ['abs', 'obliques'] },
];

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const FOLDED = new Map(EXERCISES.map((e) => [e.id, fold(`${e.name} ${e.equipment} ${MUSCLE_LABEL[e.target]}`)]));

/** Busca por palavras (sem acento, em qualquer ordem) e filtro por grupo. */
export function searchExercises(query: string, group: Group | null): Exercise[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return EXERCISES.filter((e) => {
    if (HIDDEN.has(e.id)) return false;
    if (group && !group.muscles.includes(e.target)) return false;
    const text = FOLDED.get(e.id)!;
    return words.every((w) => text.includes(w));
  });
}
