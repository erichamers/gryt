import { useEffect, useState } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import SharePicker from '../../../core/share/SharePicker';
import { fetchDoneSessions, fetchSession } from '../data/workouts';
import { records } from '../domain/stats';
import type { StrengthSession } from '../domain/types';
import type { StrengthStackParamList } from '../navigation/types';
import StrengthShareCard, { STRENGTH_SHARE_LAYOUTS, strengthShareRatio } from '../share/StrengthShareCard';

// Compartilhar um treino de força: mesma tela de compartilhar da corrida.
export default function StrengthShareScreen() {
  const { id } = useRoute<RouteProp<StrengthStackParamList, 'StrengthShare'>>().params;
  const [session, setSession] = useState<StrengthSession | null>(null);
  const [recs, setRecs] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetchSession(id)
      .then(async (s) => {
        setSession(s);
        if (s) setRecs(records(s, await fetchDoneSessions()));
      })
      .catch((e) => console.warn('fetchSession falhou', e));
  }, [id]);

  return (
    <SharePicker
      layouts={session ? STRENGTH_SHARE_LAYOUTS : []}
      maxRatio={session ? strengthShareRatio(session) : 1.36}
      render={(layout, width) =>
        session && <StrengthShareCard session={session} records={recs} layout={layout} width={width} />
      }
    />
  );
}
