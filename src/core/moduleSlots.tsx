import { createContext, useContext, type ComponentType } from 'react';
import type { ImportedStrength } from './importedStrength';
import type { StudentRef } from './coach';
import type { ToastMessage } from './components/ActionToast';

/**
 * Grupo da biblioteca do treinador: false = "Meus", true = "Alunos" (treinos montados ou importados
 * para um aluno). undefined = quem não é treinador, sem grupos (mostra tudo).
 */
export type LibraryGroup = boolean | undefined;

// Pontos onde um módulo mostra conteúdo dentro de telas de outro, sem importar um do outro.
// A navegação raiz (src/navigation) preenche com o que cada módulo ativo oferece.
export type LibrarySlot = {
  /** Nome do segmento na aba Treinos (ex.: "Força"). */
  label: string;
  /** onToast: aviso depois de agendar pelo menu do card (a tela da aba mostra). */
  List: ComponentType<{ group: LibraryGroup; onToast: (t: ToastMessage) => void }>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  /** forStudents: treino novo vai para o grupo "Alunos" (estava aberto). */
  onAdd: (navigation: any, forStudents?: boolean) => void;
};

/**
 * Sessão de outro módulo num dia: feita (com a carga, mesma escala da corrida) ou só agendada.
 * heavyLegs: treino pesado de pernas (pernas cansadas por 48 h a partir de endedAt).
 * durationS: duração da sessão feita (entra no TEMPO da semana); plannedS: duração estimada (TEMPO planejado).
 */
export type DayEntry = {
  id: string;
  day: string;
  load: number | null;
  done: boolean;
  heavyLegs?: boolean;
  endedAt?: string | null;
  durationS?: number | null;
  plannedS?: number;
};

// Com student: o treinador olhando e agendando no calendário de um aluno.
export type DaysSlot = {
  /** Sessões entre dois dias (YYYY-MM-DD, inclusive): marcas do calendário e carga. */
  fetchDays: (from: string, to: string, studentId?: string) => Promise<DayEntry[]>;
  /** Cards das sessões do dia (lista do dia no calendário e treino do dia na Home). */
  DayItems: ComponentType<{ day: string; reloadKey: number; student?: StudentRef }>;
  /** Nome do segmento na folha de agendar (ex.: "Força"). */
  label: string;
  /** Lista para agendar no dia (dentro da folha do + do calendário). */
  PickerList: ComponentType<{ day: string; onPicked: () => void; student?: StudentRef; group: LibraryGroup }>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onNew: (navigation: any, day: string, student?: StudentRef) => void;
};

/** Treinos de força na importação com IA (revisão da corrida). */
export type ImportSlot = {
  /** Conteúdo do card na revisão: nome, miniaturas e totais. */
  CardBody: ComponentType<{ item: ImportedStrength }>;
  /** Abre o rascunho no editor de força (salvar grava de volta no rascunho). */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  open: (navigation: any, key: string, day: string | null, student?: StudentRef) => void;
  /** Agenda no dia (cópia independente) ou, sem dia, salva na biblioteca. Com student: no dia do aluno. */
  save: (item: ImportedStrength, day: string | null, student?: StudentRef) => Promise<void>;
};

export type ModuleSlots = { library?: LibrarySlot; days?: DaysSlot; importer?: ImportSlot };

const SlotsContext = createContext<ModuleSlots>({});
export const ModuleSlotsProvider = SlotsContext.Provider;
export const useModuleSlots = () => useContext(SlotsContext);
