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

export type ModuleSlots = { library?: LibrarySlot };

const SlotsContext = createContext<ModuleSlots>({});
export const ModuleSlotsProvider = SlotsContext.Provider;
export const useModuleSlots = () => useContext(SlotsContext);
