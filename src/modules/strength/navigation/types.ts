import type { StudentRef } from '../../../core/coach';

// Telas do módulo de força. Ficam na pilha raiz do app (por cima das abas).
export type StrengthStackParamList = {
  /** Sem id: treino novo (com day: agenda nesse dia ao salvar). plannedId: cópia agendada num dia.
   *  importKey: rascunho da importação com IA (salvar grava de volta no rascunho; day só mostra o dia). */
  /** student: o treinador montando ou mudando o treino do aluno (day obrigatório). */
  StrengthBuilder: { id?: string; day?: string; plannedId?: string; importKey?: string; student?: StudentRef; forStudents?: boolean } | undefined;
  /** target: quem recebe a escolha (ver data/pick). query: busca já preenchida. */
  ExercisePicker: { target: string; query?: string; /** Trocar: escolhe um só, já no grupo do exercício. */ swap?: { group: string } };
  StrengthSession: undefined;
  /** student + day: o treinador vendo a sessão do aluno (prescrito × feito). */
  StrengthSummary: { id: string; student?: StudentRef; day?: string; finished?: boolean };
  StrengthShare: { id: string };
};
