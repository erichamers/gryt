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

/** keys: todos os treinos lidos, na ordem (corrida e força misturadas). Força só com withStrength. */
export type ImportResult = { runs: ImportedWorkout[]; strength: ImportedStrength[]; keys: string[] };

export async function importWorkouts(input: ImportInput, today: DayKey, withStrength: boolean): Promise<ImportResult> {
  const base = { today, ...(withStrength ? { strength: true } : {}) };
  const body =
    input.kind === 'text'
      ? { text: input.text, ...base }
      : input.kind === 'image'
        ? { image: { data: input.data, mediaType: input.mediaType }, ...base }
        : { pdf: { data: input.data }, ...base };
  const { data, error } = await supabase.functions.invoke<{ workouts: Result[] }>('import-workouts', {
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
  const out: ImportResult = { runs: [], strength: [], keys: [] };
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
