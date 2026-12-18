import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { fetchPlanRows, type PlanRow } from '../data/workouts';

/** Treinos agendados do plano pronto, recarregados a cada vez que a tela ganha foco. null = carregando. */
export function usePlanRows(planId: string) {
  const [rows, setRows] = useState<PlanRow[] | null>(null);
  const reload = useCallback(() => {
    fetchPlanRows(planId)
      .then(setRows)
      .catch(() => setRows((prev) => prev ?? []));
  }, [planId]);
  useFocusEffect(reload);
  return { rows, reload };
}
