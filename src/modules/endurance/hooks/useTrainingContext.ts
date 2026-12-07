import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { DEFAULT_METHODS, EMPTY_PROFILE, fetchAthleteProfile } from '../data/athleteProfile';
import type { Context } from '../domain/workout';

const EMPTY: Context = { profile: EMPTY_PROFILE, methods: DEFAULT_METHODS };
let cache: Context | null = null;

/** Perfil do atleta e metodologia de zonas, para converter os alvos dos treinos. Recarrega ao focar a tela. */
export function useTrainingContext(): Context {
  const [ctx, setCtx] = useState<Context>(cache ?? EMPTY);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      fetchAthleteProfile()
        .then((r) => {
          cache = r;
          if (alive) setCtx(r);
        })
        .catch((e) => console.warn('fetchAthleteProfile falhou', e));
      return () => {
        alive = false;
      };
    }, []),
  );
  return ctx;
}
