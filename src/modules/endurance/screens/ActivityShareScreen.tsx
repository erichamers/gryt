import { useEffect, useState } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import SharePicker from '../../../core/share/SharePicker';
import { fetchActivitiesBetween, fetchActivity, fetchAdvancedData, type ActivityDetail } from '../data/activities';
import { fetchAthleteProfile } from '../data/athleteProfile';
import { fetchPlannedBetween } from '../data/workouts';
import { activityDayKey } from '../domain/calendar';
import { pairDone } from '../domain/done';
import { hrZones } from '../domain/zones';
import type { EnduranceStackParamList } from '../navigation/types';
import ShareCard, { availableLayouts } from '../share/ShareCard';
import { buildExtras, type ShareExtras } from '../share/shareData';
import { refreshRecords } from '../data/records';

/** Início e fim (ISO, UTC) de um dia local com folga de um dia para cada lado; o filtro fino é por activityDayKey. */
function dayWindow(day: string): { from: string; to: string } {
  const d = new Date(`${day}T00:00:00Z`).getTime();
  return {
    from: new Date(d - 86400000).toISOString(),
    to: new Date(d + 2 * 86400000).toISOString(),
  };
}

// Compartilhar uma corrida: layouts de ShareCard na tela comum de compartilhar.
// Carrega junto o treino agendado que a corrida cumpriu (nome e etapas), o .FIT e as zonas de FC.
export default function ActivityShareScreen() {
  const { id } = useRoute<RouteProp<EnduranceStackParamList, 'ActivityShare'>>().params;
  const [data, setData] = useState<{
    activity: ActivityDetail;
    extras: ShareExtras;
  } | null>(null);

  useEffect(() => {
    (async () => {
      const activity = await fetchActivity(id);
      const day = activityDayKey(activity.startTime, activity.utcOffsetS);
      const win = dayWindow(day);
      const [planned, runs, prof, adv, recs] = await Promise.allSettled([
        fetchPlannedBetween(day, day),
        fetchActivitiesBetween(win.from, win.to),
        fetchAthleteProfile(),
        activity.fitPath ? fetchAdvancedData(activity.fitPath) : Promise.resolve(null),
        refreshRecords(),
      ]);
      let mine = null;
      if (planned.status === 'fulfilled' && runs.status === 'fulfilled') {
        const sameDay = runs.value.filter((r) => activityDayKey(r.startTime, r.utcOffsetS) === day);
        const { doneBy } = pairDone(planned.value, sameDay);
        mine = planned.value.find((p) => doneBy[p.id]?.id === activity.id) ?? null;
      }
      const ctx = prof.status === 'fulfilled' ? prof.value : null;
      const zr = ctx ? hrZones(ctx.methods.hr, ctx.profile) : null;
      const extras = buildExtras(
        activity,
        mine,
        ctx,
        adv.status === 'fulfilled' ? adv.value : null,
        zr && 'zones' in zr ? zr.zones : null,
      );
      // Um carimbo para cada recorde batido nesta corrida (no fim da grade).
      const rps = recs.status === 'fulfilled' ? recs.value.byActivity[activity.id] ?? [] : [];
      extras.rps = rps.map((r) => ({ distance: r.distance, seconds: r.mark.effort.s }));
      setData({ activity, extras });
    })().catch((e) => console.warn('compartilhar: carregar falhou', e));
  }, [id]);

  return (
    <SharePicker
      layouts={data ? availableLayouts(data.activity, data.extras) : []}
      maxRatio={1.5}
      render={(layout, width) =>
        data && <ShareCard activity={data.activity} extras={data.extras} layout={layout} width={width} />
      }
    />
  );
}
