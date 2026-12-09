import { createContext, useContext, type ComponentType } from 'react';

// Pontos onde um módulo mostra conteúdo dentro de telas de outro, sem importar um do outro.
// A navegação raiz (src/navigation) preenche com o que cada módulo ativo oferece.
export type LibrarySlot = {
  /** Nome do segmento na aba Treinos (ex.: "Força"). */
  label: string;
  List: ComponentType;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onAdd: (navigation: any) => void;
};

/** Sessão feita de outro módulo num dia, com a carga (mesma escala da corrida). */
export type DayEntry = { id: string; day: string; load: number | null };

export type DaysSlot = {
  /** Sessões feitas entre dois dias (YYYY-MM-DD, inclusive): marcas do calendário e carga. */
  fetchDone: (from: string, to: string) => Promise<DayEntry[]>;
  /** Cards das sessões do dia (lista do dia no calendário e treino do dia na Home). */
  DayItems: ComponentType<{ day: string; reloadKey: number }>;
};

export type ModuleSlots = { library?: LibrarySlot; days?: DaysSlot };

const SlotsContext = createContext<ModuleSlots>({});
export const ModuleSlotsProvider = SlotsContext.Provider;
export const useModuleSlots = () => useContext(SlotsContext);
