import type { ActivitySummary } from '../data/activities';
import type { PlannedWorkout } from '../data/workouts';
import { activityDayKey, type DayKey } from './calendar';
import { totals, type Context } from './workout';

// Junta as corridas de um dia aos treinos planejados desse dia, por ordem de horário:
// a primeira corrida conta como feito do primeiro treino, e assim por diante.
// Corridas que sobram continuam com card próprio.
export function pairDone<P extends { id: string }, A extends { id: string; startTime: string }>(
  planned: P[],
  runs: A[],
): { doneBy: Record<string, A>; loose: A[] } {
  const sorted = [...runs].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const doneBy: Record<string, A> = {};
  planned.forEach((p, i) => {
    if (sorted[i]) doneBy[p.id] = sorted[i];
  });
  return { doneBy, loose: sorted.slice(planned.length) };
}

/**
 * Treinos marcados como feitos à mão (sem corrida do relógio no dia) viram atividades estimadas
 * pelo planejado: tempo e distância das etapas. Entram na semana e na carga como uma corrida.
 */
export function withManualDone(runs: ActivitySummary[], planned: PlannedWorkout[], ctx: Context): ActivitySummary[] {
  const runsByDay: Record<DayKey, ActivitySummary[]> = {};
  for (const a of runs) (runsByDay[activityDayKey(a.startTime, a.utcOffsetS)] ??= []).push(a);
  const plannedByDay: Record<DayKey, PlannedWorkout[]> = {};
  for (const p of planned) (plannedByDay[p.day] ??= []).push(p);
  const extra: ActivitySummary[] = [];
  for (const [day, list] of Object.entries(plannedByDay)) {
    const { doneBy } = pairDone(list, runsByDay[day] ?? []);
    for (const p of list) {
      if (!p.doneAt || doneBy[p.id]) continue;
      const t = totals(p.workout.steps, ctx);
      const seconds = t.hasSeconds && t.seconds > 0 ? t.seconds : null;
      const meters = t.hasMeters && t.meters > 0 ? t.meters : null;
      extra.push({
        id: `manual-${p.id}`,
        sport: 'RUNNING',
        name: p.workout.name,
        startTime: `${day}T12:00:00Z`,
        utcOffsetS: 0,
        durationS: seconds,
        distanceM: meters,
        avgSpeedMps: seconds && meters ? meters / seconds : null,
        avgHr: null,
      });
    }
  }
  return extra.length ? [...runs, ...extra] : runs;
}
