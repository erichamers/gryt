import type { ActivitySummary } from '../data/activities';
import type { PlannedWorkout } from '../data/workouts';
import { activityDayKey, type DayKey } from './calendar';
import { flatten, totals, type Context, type WorkoutBlock, type WorkoutStep } from './workout';

// Junta as corridas de um dia aos treinos planejados desse dia, por ordem de horário:
// a primeira corrida conta como feito do primeiro treino, e assim por diante.
// Corridas que sobram continuam com card próprio.
export function pairDone<
  P extends { id: string },
  A extends { id: string; startTime: string; source?: string; plannedId?: string | null },
>(planned: P[], runs: A[]): { doneBy: Record<string, A>; loose: A[] } {
  const sorted = [...runs].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const doneBy: Record<string, A> = {};
  // Treino feito pelo celular sabe de qual agendado saiu; o da biblioteca não conta como nenhum agendado.
  for (const a of sorted) if (a.plannedId && planned.some((p) => p.id === a.plannedId)) doneBy[a.plannedId] = a;
  const free = sorted.filter((a) => a.source !== 'phone');
  let i = 0;
  for (const p of planned) {
    if (doneBy[p.id]) continue;
    if (free[i]) doneBy[p.id] = free[i];
    i++;
  }
  const used = new Set(Object.values(doneBy).map((a) => a.id));
  return { doneBy, loose: sorted.filter((a) => !used.has(a.id)) };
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

/** Peso da etapa no treino (≈ segundos): só para ponderar quanto do treino foi cumprido. */
function stepWeight(step: WorkoutStep): number {
  const d = step.duration;
  if (d.type === 'time') return d.seconds;
  if (d.type === 'distance') return d.seconds ?? d.meters * 0.36; // ~6:00/km
  return 60;
}

/**
 * Quanto do treino planejado a corrida cumpriu (0 a 1), pela métrica que quem montou escolheu em cada
 * etapa: etapa por tempo conta o tempo, por distância conta a distância, nunca a estimativa da outra.
 * Com laps (treino feito no relógio: cada etapa começa num lap), casa laps e etapas em ordem; uma etapa
 * longa pode vir em vários laps (lap automático). Sem laps, compara o total da corrida com o do treino.
 */
export function completion(blocks: WorkoutBlock[], run: ActivitySummary, ctx: Context): number {
  const steps = flatten(blocks);
  if (!steps.length) return 1;
  const laps = (run.laps ?? []).filter((l) => (l.duration_s ?? 0) > 0);
  if (laps.length >= 2) {
    let i = 0;
    let got = 0;
    let total = 0;
    for (const step of steps) {
      const w = stepWeight(step);
      total += w;
      const d = step.duration;
      if (d.type === 'lap') {
        if (i < laps.length) {
          i++;
          got += w;
        }
        continue;
      }
      const want = d.type === 'time' ? d.seconds : d.meters;
      if (!(want > 0)) {
        got += w;
        continue;
      }
      // Mesma folga do casamento de laps do compartilhar: relógio fecha a etapa um pouco antes ou depois.
      const tol = d.type === 'time' ? Math.min(want * 0.1, 15) : Math.min(want * 0.05, 30);
      let sum = 0;
      while (i < laps.length && sum < want - tol) {
        const l = laps[i++];
        sum += (d.type === 'time' ? l.duration_s : l.distance_m) ?? 0;
      }
      got += w * (sum >= want - tol ? 1 : sum / want);
    }
    return total > 0 ? got / total : 1;
  }
  const t = totals(blocks, ctx);
  const allTime = steps.every((s) => s.duration.type === 'time');
  const allDistance = steps.every((s) => s.duration.type === 'distance');
  const byTime = t.hasSeconds && t.seconds > 0 && run.durationS ? run.durationS / t.seconds : 0;
  const byDistance = t.hasMeters && t.meters > 0 && run.distanceM ? run.distanceM / t.meters : 0;
  const r = allTime ? byTime : allDistance ? byDistance : Math.max(byTime, byDistance);
  return r >= 0.95 ? 1 : Math.min(1, r);
}
