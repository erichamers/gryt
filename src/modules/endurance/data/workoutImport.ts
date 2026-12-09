import { supabase } from '../../../core/supabase';
import type { DayKey } from '../domain/calendar';
import type { WorkoutBlock } from '../domain/workout';

// Importação de treinos com IA (função import-workouts no Supabase).
// A função devolve rascunhos; nada é salvo até o atleta confirmar na tela de revisão.

export type ImportedWorkout = { key: string; name: string; day: DayKey | null; steps: WorkoutBlock[] };

export async function importWorkoutsFromText(text: string, today: DayKey): Promise<ImportedWorkout[]> {
  const { data, error } = await supabase.functions.invoke<{
    workouts: { name: string; day: DayKey | null; steps: WorkoutBlock[] }[];
  }>('import-workouts', { method: 'POST', body: { text, today } });
  if (error) {
    // FunctionsHttpError traz a resposta da função em error.context.
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(body?.error ?? 'Não foi possível ler o treino.');
  }
  return (data?.workouts ?? []).map((w, i) => ({ ...w, key: `${Date.now().toString(36)}-${i}` }));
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
