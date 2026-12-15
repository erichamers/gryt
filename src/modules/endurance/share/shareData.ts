import type { ActivityDetail, Lap } from '../data/activities';
import type { RecordDistance } from '../domain/bestEfforts';
import type { PlannedWorkout } from '../data/workouts';
import type { AdvancedData } from '../domain/advancedData';
import type { Zone } from '../domain/zones';
import {
  flatten,
  inferKinds,
  isPaceTarget,
  resolveTarget,
  type Context,
  type StepKind,
  type WorkoutBlock,
  type WorkoutStep,
} from '../domain/workout';

// Dados extras das artes de compartilhar, além da corrida: o treino agendado que ela cumpriu
// (nome e etapas), o .FIT (curva de pace) e as zonas de FC do perfil.

export type ShareExtras = {
  /** Nome do treino agendado; sem treino, o nome que veio do relógio. */
  name: string | null;
  /** Etapas do treino casadas com os laps do relógio (um lap por etapa); null se não casam. */
  executed: ExecutedStep[] | null;
  blocks: WorkoutBlock[] | null;
  advanced: AdvancedData | null;
  hrZones: Zone[] | null;
  ctx: Context | null;
  /** Recordes batidos nesta corrida (um carimbo de compartilhar para cada). */
  rps?: { distance: RecordDistance; seconds: number }[];
};

export type ExecutedStep = {
  step: WorkoutStep;
  kind: StepKind;
  lap: Lap;
  /** m/s do lap. */
  speed: number | null;
};

export const NO_EXTRAS: ShareExtras = {
  name: null,
  executed: null,
  blocks: null,
  advanced: null,
  hrZones: null,
  ctx: null,
};

/** "Corrida", "Running" etc. não servem de título. */
function usefulName(n: string | null | undefined): string | null {
  const t = n?.trim();
  if (!t || /^(corrida|running|run|treino)$/i.test(t)) return null;
  return t;
}

export function buildExtras(
  a: ActivityDetail,
  planned: PlannedWorkout | null,
  ctx: Context | null,
  advanced: AdvancedData | null,
  hrZones: Zone[] | null,
): ShareExtras {
  const name = usefulName(planned?.workout.name) ?? usefulName(a.name);
  const blocks = planned?.workout.steps ?? null;
  return {
    name,
    blocks,
    executed: blocks && ctx ? matchLaps(blocks, a.laps, ctx) : null,
    advanced: advanced && advanced.series.some((p) => p.speed) ? advanced : null,
    hrZones: advanced?.hrSamples.length ? hrZones : null,
    ctx,
  };
}

/**
 * Treino feito no relógio a partir do Gryt: cada etapa começa num lap novo, mas uma etapa longa pode vir
 * quebrada em vários laps (lap automático por km). Junta laps seguidos até fechar o tempo ou a distância
 * da etapa; etapa "até o lap" leva um lap. Se sobrar ou faltar lap (fora um fiapo no fim), não casa.
 */
function matchLaps(blocks: WorkoutBlock[], laps: Lap[], ctx: Context): ExecutedStep[] | null {
  const steps = flatten(blocks);
  const ls = laps.filter((l) => (l.duration_s ?? 0) > 0);
  if (steps.length < 2 || ls.length < steps.length) return null;
  const kinds = inferKinds(blocks, ctx);
  const out: ExecutedStep[] = [];
  let i = 0;
  for (const step of steps) {
    if (i >= ls.length) return null;
    const group: Lap[] = [];
    const d = step.duration;
    if (d.type === 'lap') group.push(ls[i++]);
    else {
      const want = d.type === 'time' ? d.seconds : d.meters;
      const tol = d.type === 'time' ? Math.min(want * 0.1, 15) : Math.min(want * 0.05, 30);
      let sum = 0;
      while (i < ls.length && sum < want - tol) {
        const l = ls[i++];
        group.push(l);
        sum += (d.type === 'time' ? l.duration_s : l.distance_m) ?? 0;
      }
      if (sum < want - tol) return null;
    }
    out.push({ step, kind: kinds[step.id] ?? 'active', lap: mergeLaps(group), speed: null });
  }
  // Sobra no máximo um lap curto (parar o relógio depois do fim).
  const rest = ls.slice(i);
  if (rest.length > 1 || (rest[0] && (rest[0].duration_s ?? 0) >= 60 && (rest[0].distance_m ?? 0) >= 200)) return null;
  for (const e of out) {
    const dm = e.lap.distance_m ?? 0;
    const t = e.lap.duration_s ?? 0;
    e.speed = dm > 0 && t > 0 ? dm / t : null;
  }
  return out;
}

/** Laps de uma mesma etapa somados; FC média ponderada pelo tempo. */
function mergeLaps(group: Lap[]): Lap {
  const t = group.reduce((s, l) => s + (l.duration_s ?? 0), 0);
  const d = group.reduce((s, l) => s + (l.distance_m ?? 0), 0);
  const withHr = group.filter((l) => l.avg_hr);
  const hrT = withHr.reduce((s, l) => s + (l.duration_s ?? 0), 0);
  const hr = hrT > 0 ? withHr.reduce((s, l) => s + (l.avg_hr as number) * (l.duration_s ?? 0), 0) / hrT : null;
  return { index: group[0].index, duration_s: t, distance_m: d, avg_hr: hr };
}

/** Etapas fortes (tiros); para Séries e Estrutura. */
export function activeSteps(ex: ExecutedStep[]): ExecutedStep[] {
  return ex.filter((e) => e.kind === 'active');
}

/** Alvo das etapas fortes se todas pedem o mesmo pace (s/km, meio da faixa); senão null. */
export function commonPaceTarget(ex: ExecutedStep[], ctx: Context): number | null {
  const act = activeSteps(ex);
  const paces = act.map((e) => {
    if (!isPaceTarget(e.step.target)) return null;
    const r = resolveTarget(e.step.target, ctx);
    return r?.kind === 'pace' ? (r.fast + r.slow) / 2 : null;
  });
  if (!paces.length || paces.some((p) => p === null)) return null;
  return paces.every((p) => p === paces[0]) ? paces[0] : null;
}

/** Velocidade média (m/s) de um conjunto de laps, pelo total de distância e tempo. */
export function avgSpeed(ex: ExecutedStep[]): number | null {
  const d = ex.reduce((s, e) => s + (e.lap.distance_m ?? 0), 0);
  const t = ex.reduce((s, e) => s + (e.lap.duration_s ?? 0), 0);
  return d > 0 && t > 0 ? d / t : null;
}
