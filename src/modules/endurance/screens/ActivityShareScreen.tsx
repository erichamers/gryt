import { useEffect, useState } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import SharePicker from '../../../core/share/SharePicker';
import { fetchActivity, type ActivityDetail } from '../data/activities';
import type { EnduranceStackParamList } from '../navigation/types';
import ShareCard, { availableLayouts } from '../share/ShareCard';

// Compartilhar uma corrida: layouts de ShareCard na tela comum de compartilhar.
export default function ActivityShareScreen() {
  const { id } = useRoute<RouteProp<EnduranceStackParamList, 'ActivityShare'>>().params;
  const [activity, setActivity] = useState<ActivityDetail | null>(null);

  useEffect(() => {
    fetchActivity(id)
      .then(setActivity)
      .catch((e) => console.warn('fetchActivity falhou', e));
  }, [id]);

  return (
    <SharePicker
      layouts={activity ? availableLayouts(activity) : []}
      maxRatio={1.36}
      render={(layout, width) => activity && <ShareCard activity={activity} layout={layout} width={width} />}
    />
  );
}
