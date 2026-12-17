import type { SharedImport } from '../data/workoutImport';
import type { StudentRef } from '../../../core/coach';

export type EnduranceStackParamList = {
  Today: undefined;
  /** Com day: abre o calendário nesse dia (vindo da barra da semana na Home). */
  /** Com student: o treinador no calendário de um aluno (tela StudentCalendar da pilha raiz). */
  Calendar: { day?: string; student?: StudentRef } | undefined;
  WorkoutLibrary: undefined;
  ActivityDetail: { id: string; student?: StudentRef };
  ActivityShare: { id: string };
  ActivityAdvanced: { id: string };
  /** Sem id: treino novo. Com day: agenda o treino novo nesse dia ao salvar. Com plannedId: aberto a partir de um dia agendado. */
  /** draft: rascunho importado (preenche um treino novo); com keepDraft, salvar volta para a revisão da importação. */
  /** student: o treinador agendando ou vendo o treino do aluno; activityId: corrida feita no dia (planejado × realizado). */
  WorkoutBuilder: {
    id?: string;
    day?: string;
    plannedId?: string;
    draft?: string;
    keepDraft?: boolean;
    student?: StudentRef;
    activityId?: string;
    /** Treino novo criado com o grupo "Alunos" aberto na biblioteca do treinador. */
    forStudents?: boolean;
  };
  /** Planos prontos (aba Treinos). */
  Plans: undefined;
  Plan: { id: string };
  /** Treino de um plano pronto, só leitura. */
  PlanWorkout: { id: string; week: number; index: number };
  /** Treinador editando limiares e zonas do aluno (pilha raiz). */
  StudentProfile: { student: StudentRef };
  /** shared: conteúdo vindo do Compartilhar de outro app; a tela já começa a ler. */
  /** Com student: o treinador importando para o calendário de um aluno (tela StudentImport da pilha raiz). */
  Import: { shared?: SharedImport; student?: StudentRef } | undefined;
  /** Rascunhos lidos pela IA (chaves em data/workoutImport). */
  ImportReview: { keys: string[]; student?: StudentRef };
  /** Prévia de uma corrida feita lida de um print (rascunho em data/workoutImport). */
  ImportRun: undefined;
};
