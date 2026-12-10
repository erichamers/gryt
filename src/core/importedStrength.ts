// Treinos de força lidos pela importação com IA (a importação é da corrida; o treino é do módulo de força).
// Ficam aqui, no core, para os dois módulos usarem sem importar um do outro.
// Rascunhos em memória: nada vai para o banco até o atleta agendar ou salvar na revisão.

export type ImportedSet = { kg: number | null; reps: number | null };

/** exerciseId null: a IA não achou exercício equivalente no catálogo; o atleta escolhe no editor. */
export type ImportedExercise = { key: string; exerciseId: string | null; name: string; sets: ImportedSet[]; restS: number | null };

export type ImportedStrength = { key: string; name: string; day: string | null; exercises: ImportedExercise[] };

const drafts = new Map<string, ImportedStrength>();

export function setStrengthDrafts(list: ImportedStrength[]) {
  drafts.clear();
  for (const w of list) drafts.set(w.key, w);
}

export const getStrengthDraft = (key: string) => drafts.get(key) ?? null;

export function updateStrengthDraft(key: string, w: { name: string; exercises: ImportedExercise[] }) {
  const d = drafts.get(key);
  if (d) drafts.set(key, { ...d, ...w });
}
