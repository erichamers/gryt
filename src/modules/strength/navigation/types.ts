// Telas do módulo de força. Ficam na pilha raiz do app (por cima das abas).
export type StrengthStackParamList = {
  /** Sem id: treino novo (com day: agenda nesse dia ao salvar). plannedId: cópia agendada num dia. */
  StrengthBuilder: { id?: string; day?: string; plannedId?: string } | undefined;
  /** target: quem recebe a escolha (ver data/pick). */
  ExercisePicker: { target: string };
  StrengthSession: undefined;
  StrengthSummary: { id: string };
  StrengthShare: { id: string };
};
