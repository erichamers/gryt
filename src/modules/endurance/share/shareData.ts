import type { ActivityDetail, Lap } from '../data/activities';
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
 * Treino feito no relógio a partir do Gryt: cada etapa vira um lap. Casa quando o número de laps
 * bate com o de etapas (um lap curto a mais no fim, de parar o relógio, é ignorado).
 */
function matchLaps(blocks: WorkoutBlock[], laps: Lap[], ctx: Context): ExecutedStep[] | null {
  const steps = flatten(blocks);
  let ls = laps.filter((l) => (l.duration_s ?? 0) > 0);
  if (ls.length === steps.length + 1) {
    const last = ls[ls.length - 1];
    if ((last.duration_s ?? 0) < 60 || (last.distance_m ?? 0) < 200) ls = ls.slice(0, -1);
  }
  if (steps.length < 2 || ls.length !== steps.length) return null;
  const kinds = inferKinds(blocks, ctx);
  return steps.map((step, i) => {
    const lap = ls[i];
    const d = lap.distance_m ?? 0;
    const t = lap.duration_s ?? 0;
    return {
      step,
      kind: kinds[step.id] ?? 'active',
      lap,
      speed: d > 0 && t > 0 ? d / t : (lap.avg_speed_mps ?? null),
    };
  });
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
