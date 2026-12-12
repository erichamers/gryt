import { supabase } from '../../../core/supabase';
import type { DayKey } from '../domain/calendar';
import type { WorkoutBlock } from '../domain/workout';
import type { ImportedExercise, ImportedStrength } from '../../../core/importedStrength';

// Importação de treinos com IA (função import-workouts no Supabase).
// A função devolve rascunhos; nada é salvo até o atleta confirmar na tela de revisão.

/** imageUri: foto ou print de onde o treino veio (mostrado como original no editor). */
export type ImportedWorkout = { key: string; name: string; day: DayKey | null; steps: WorkoutBlock[]; imageUri?: string };

export type ImportInput =
  | { kind: 'text'; text: string }
  | { kind: 'image'; data: string; mediaType: string; uri: string }
  | { kind: 'pdf'; data: string };

/** Conteúdo recebido pelo Compartilhar de outro app (id muda a cada envio). */
export type SharedImport = { id: string } & (
  | { kind: 'text'; text: string }
  | { kind: 'image'; uri: string }
  | { kind: 'pdf'; uri: string; name: string; size: number | null }
);

type Result =
  | { sport: 'run'; name: string; day: DayKey | null; steps: WorkoutBlock[] }
  | { sport: 'strength'; name: string; day: DayKey | null; exercises: Omit<ImportedExercise, 'key'>[] };

/** Corrida já feita, lida de um print (Strava ou outro app). Vira atividade só se o atleta salvar. */
export type ImportedRun = {
  name: string | null;
  day: DayKey;
  /** "HH:MM", se o print mostra. */
  time: string | null;
  /** App de onde veio o print (vai como aparelho da corrida). */
  app: string | null;
  distanceM: number | null;
  durationS: number | null;
  avgHr: number | null;
  maxHr: number | null;
  elevationGainM: number | null;
  calories: number | null;
  cadenceSpm: number | null;
  laps: { distanceM: number | null; durationS: number | null; avgHr: number | null }[];
};

/** keys: todos os treinos lidos, na ordem (corrida e força misturadas). Força só com withStrength. done: corridas feitas. */
export type ImportResult = { runs: ImportedWorkout[]; strength: ImportedStrength[]; keys: string[]; done: ImportedRun[] };

export async function importWorkouts(input: ImportInput, today: DayKey, withStrength: boolean): Promise<ImportResult> {
  const base = { today, ...(withStrength ? { strength: true } : {}) };
  const body =
    input.kind === 'text'
      ? { text: input.text, ...base }
      : input.kind === 'image'
        ? { image: { data: input.data, mediaType: input.mediaType }, ...base }
        : { pdf: { data: input.data }, ...base };
  const { data, error } = await supabase.functions.invoke<{ workouts: Result[]; completed?: ImportedRun[] }>('import-workouts', {
    method: 'POST',
    body,
  });
  if (error) {
    // FunctionsHttpError traz a resposta da função em error.context.
    const res = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(res?.error ?? 'Não foi possível ler o treino.');
  }
  const imageUri = input.kind === 'image' ? input.uri : undefined;
  const stamp = Date.now().toString(36);
  const out: ImportResult = { runs: [], strength: [], keys: [], done: data?.completed ?? [] };
  (data?.workouts ?? []).forEach((w, i) => {
    const key = `${stamp}-${i}`;
    out.keys.push(key);
    if (w.sport === 'strength') {
      if (!withStrength) return;
      out.strength.push({
        key,
        name: w.name,
        day: w.day,
        exercises: w.exercises.map((e, j) => ({ ...e, key: `${key}-${j}` })),
      });
    } else out.runs.push({ key, name: w.name, day: w.day, steps: w.steps, imageUri });
  });
  out.keys = out.keys.filter((k) => out.runs.some((w) => w.key === k) || out.strength.some((w) => w.key === k));
  return out;
}

// ---------- Rascunhos em memória ----------
// A revisão e o editor de treino compartilham os rascunhos por chave: o editor abre um rascunho
// (param draft), e ao salvar grava de volta aqui em vez de no banco.

const drafts = new Map<string, ImportedWorkout>();

export function setDrafts(list: ImportedWorkout[]) {
  drafts.clear();
  for (const w of list) drafts.set(w.key, w);
}

export const getDraft = (key: string) => drafts.get(key) ?? null;

export function updateDraft(key: string, w: { name: string; steps: WorkoutBlock[] }) {
  const d = drafts.get(key);
  if (d) drafts.set(key, { ...d, ...w });
}

// Corrida feita lida pela IA: a prévia abre por aqui (não vai no parâmetro da navegação).
let doneDraft: ImportedRun | null = null;
export const setDoneDraft = (r: ImportedRun | null) => {
  doneDraft = r;
};
export const getDoneDraft = () => doneDraft;
