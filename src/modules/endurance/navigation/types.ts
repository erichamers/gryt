import type { SharedImport } from '../data/workoutImport';

export type EnduranceStackParamList = {
  Today: undefined;
  /** Com day: abre o calendário nesse dia (vindo da barra da semana na Home). */
  Calendar: { day?: string } | undefined;
  WorkoutLibrary: undefined;
  ActivityDetail: { id: string };
  ActivityShare: { id: string };
  ActivityAdvanced: { id: string };
  /** Sem id: treino novo. Com day: agenda o treino novo nesse dia ao salvar. Com plannedId: aberto a partir de um dia agendado. */
  /** draft: rascunho importado (preenche um treino novo); com keepDraft, salvar volta para a revisão da importação. */
  WorkoutBuilder: { id?: string; day?: string; plannedId?: string; draft?: string; keepDraft?: boolean };
  /** shared: conteúdo vindo do Compartilhar de outro app; a tela já começa a ler. */
  Import: { shared?: SharedImport } | undefined;
  /** Rascunhos lidos pela IA (chaves em data/workoutImport). */
  ImportReview: { keys: string[] };
};
