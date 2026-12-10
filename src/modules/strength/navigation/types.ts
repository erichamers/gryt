// Telas do módulo de força. Ficam na pilha raiz do app (por cima das abas).
export type StrengthStackParamList = {
  /** Sem id: treino novo (com day: agenda nesse dia ao salvar). plannedId: cópia agendada num dia.
   *  importKey: rascunho da importação com IA (salvar grava de volta no rascunho; day só mostra o dia). */
  StrengthBuilder: { id?: string; day?: string; plannedId?: string; importKey?: string } | undefined;
  /** target: quem recebe a escolha (ver data/pick). query: busca já preenchida. */
  ExercisePicker: { target: string; query?: string };
  StrengthSession: undefined;
  StrengthSummary: { id: string };
  StrengthShare: { id: string };
};
