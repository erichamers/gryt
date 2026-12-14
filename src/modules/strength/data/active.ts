import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { syncRestAlert } from '../../../core/restAlert';
import type { StrengthSession, WorkoutExercise } from '../domain/types';

// Sessão em andamento: fica só no aparelho (sobrevive a fechar o app) até finalizar.

export type ActiveSession = StrengthSession & {
  /** Fim do descanso em andamento (ms), ou null. */
  restEndsAt: number | null;
  restTotalS: number;
  /** Treino planejado (séries com peso e reps), para placeholders. */
  plan: WorkoutExercise[];
};

const KEY = 'gryt_strength_active';
let current: ActiveSession | null | undefined;
const listeners = new Set<(s: ActiveSession | null) => void>();

export async function loadActive(): Promise<ActiveSession | null> {
  if (current !== undefined) return current;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    current = raw ? (JSON.parse(raw) as ActiveSession) : null;
    syncRestAlert(current?.restEndsAt ?? null);
  } catch {
    current = null;
  }
  return current;
}

export function getActive(): ActiveSession | null {
  return current ?? null;
}

export function setActive(s: ActiveSession | null) {
  current = s;
  // Aviso de fim do descanso com o celular bloqueado acompanha o estado da sessão.
  syncRestAlert(s?.restEndsAt ?? null);
  listeners.forEach((l) => l(s));
  (s ? AsyncStorage.setItem(KEY, JSON.stringify(s)) : AsyncStorage.removeItem(KEY)).catch(() => {});
}

export function useActiveSession(): ActiveSession | null {
  const [s, setS] = useState<ActiveSession | null>(current ?? null);
  useEffect(() => {
    listeners.add(setS);
    loadActive().then(setS);
    return () => {
      listeners.delete(setS);
    };
  }, []);
  return s;
}
