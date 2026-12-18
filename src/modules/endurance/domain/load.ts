// Carga de treino no modelo fitness/fadiga/forma (CTL/ATL/TSB do TrainingPeaks), com status em texto.
import type { AthleteProfile } from '../data/athleteProfile';
import type { ActivitySummary } from '../data/activities';
import { activityDayKey, keyOf, type DayKey } from './calendar';

export const FITNESS_DAYS = 42;
export const FATIGUE_DAYS = 7;
/** Dias de histórico até o status deixar de ser "calibrando". */
export const CALIBRATION_DAYS = 28;
/** Fitness subindo mais que isso em 7 dias também conta como sobrecarga. */
const MAX_WEEKLY_RAMP = 8;

export type LoadStatus = 'overload' | 'building' | 'maintaining' | 'fresh' | 'detraining';

/** Do mais cansado ao mais descansado (posição na barra). */
export const STATUS_ORDER: LoadStatus[] = ['overload', 'building', 'maintaining', 'fresh', 'detraining'];

export const STATUS_INFO: Record<LoadStatus, { name: string; range: string; text: string }> = {
  overload: { name: 'SOBRECARGA', range: 'abaixo de −30', text: 'Carga subiu rápido demais. Hora de aliviar.' },
  building: { name: 'EVOLUINDO', range: '−30 a −10', text: 'Treinando acima do normal. O fitness está subindo.' },
  maintaining: { name: 'MANTENDO', range: '−10 a +5', text: 'Carga estável. O fitness se mantém.' },
  fresh: { name: 'DESCANSADO', range: '+5 a +25', text: 'Fresco. Bom momento para prova ou teste.' },
  detraining: { name: 'PERDENDO FORMA', range: 'acima de +25', text: 'Pouco treino há algum tempo. O fitness está caindo.' },
};

export type LoadSummary = {
  fitness: number;
  fatigue: number;
  form: number;
  status: LoadStatus;
  /** Dias de histórico (desde a conexão ou a primeira corrida, o que vier antes). */
  historyDays: number;
  calibrating: boolean;
  /** Pace de limiar (s/km) estimado pelas corridas, quando o perfil não tem limiar; null se usou o perfil. */
  estimatedThresholdPace: number | null;
};

const isRun = (sport: string) => /RUN/i.test(sport);

/**
 * Carga de uma atividade (estilo TSS): horas × IF² × 100.
 * IF pelo pace médio contra o pace de limiar (corrida); sem isso, pela FC média contra a FC de limiar.
 */
export function activityLoad(a: ActivitySummary, p: AthleteProfile): number | null {
  if (!a.durationS || a.durationS <= 0) return null;
  let intensity: number | null = null;
  if (isRun(a.sport) && a.avgSpeedMps && a.avgSpeedMps > 0 && p.thresholdPaceSPerKm) {
    intensity = a.avgSpeedMps / (1000 / p.thresholdPaceSPerKm);
  } else if (a.avgHr && p.thresholdHr) {
    intensity = a.avgHr / p.thresholdHr;
  }
  if (intensity === null) return null;
  intensity = Math.min(intensity, 1.5);
  return (a.durationS / 3600) * intensity * intensity * 100;
}

/** Corrida mais curta que isso não entra na estimativa (projetar 1 hora de um tiro curto exagera). */
const MIN_ESTIMATE_S = 15 * 60;
/** Expoente de Riegel: tempo cresce com a distância elevada a isso. */
const RIEGEL = 1.06;

/**
 * Pace de limiar estimado pelas corridas (s/km), para quem não preencheu limiar: limiar ≈ o pace que dá
 * para sustentar por 1 hora. Cada corrida de 15 min ou mais é projetada para 1 hora (Riegel) e vale a
 * mais rápida. Treinos marcados como feitos à mão (estimados pelo planejado) não entram. Não vai para o perfil.
 */
export function estimateThresholdPace(activities: ActivitySummary[]): number | null {
  let best = 0;
  for (const a of activities) {
    if (!isRun(a.sport) || a.id.startsWith('manual-')) continue;
    if (!a.durationS || a.durationS < MIN_ESTIMATE_S || !a.distanceM || !a.avgSpeedMps) continue;
    if (a.avgSpeedMps > 6.5) continue; // erro de GPS
    const meters = a.distanceM * Math.pow(3600 / a.durationS, 1 / RIEGEL);
    best = Math.max(best, meters / 3600);
  }
  return best > 0 ? Math.round(1000 / best) : null;
}

function dayIndex(key: DayKey): number {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

function keyFromIndex(i: number): DayKey {
  const d = new Date(i * 86400000);
  return keyOf(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function statusOf(form: number, weeklyRamp: number): LoadStatus {
  if (form < -30 || weeklyRamp > MAX_WEEKLY_RAMP) return 'overload';
  if (form < -10) return 'building';
  if (form <= 5) return 'maintaining';
  if (form <= 25) return 'fresh';
  return 'detraining';
}

/**
 * Fitness (média exponencial de 42 dias), fadiga (7 dias) e forma (fitness − fadiga) em `today`.
 * Sem limiar no perfil, usa um pace de limiar estimado pelas corridas; null se nem isso der.
 */
export function computeLoad(
  activities: ActivitySummary[],
  profile: AthleteProfile,
  today: DayKey,
  connectedAt: string | null,
): LoadSummary | null {
  let estimatedThresholdPace: number | null = null;
  if (!profile.thresholdPaceSPerKm && !profile.thresholdHr) {
    estimatedThresholdPace = estimateThresholdPace(activities);
    if (!estimatedThresholdPace) return null;
    profile = { ...profile, thresholdPaceSPerKm: estimatedThresholdPace };
  }

  const daily = new Map<number, number>();
  let first = connectedAt ? dayIndex(activityDayKey(connectedAt, null)) : Infinity;
  for (const a of activities) {
    const day = dayIndex(activityDayKey(a.startTime, a.utcOffsetS));
    first = Math.min(first, day);
    const load = activityLoad(a, profile);
    if (load !== null) daily.set(day, (daily.get(day) ?? 0) + load);
  }

  const end = dayIndex(today);
  if (!Number.isFinite(first) || first > end) first = end;

  // Sem histórico anterior à conexão (Garmin), começar de zero faria o fitness "subir" sozinho por semanas.
  // Parte da carga diária média das primeiras semanas, como se o atleta já treinasse assim antes.
  const seedDays = Math.min(FITNESS_DAYS, end - first + 1);
  let seed = 0;
  for (let d = first; d < first + seedDays; d++) seed += daily.get(d) ?? 0;
  seed /= seedDays;
  let fitness = seed;
  let fatigue = seed;
  const fitnessHistory: number[] = [];
  for (let d = first; d <= end; d++) {
    const load = daily.get(d) ?? 0;
    fitness += (load - fitness) / FITNESS_DAYS;
    fatigue += (load - fatigue) / FATIGUE_DAYS;
    fitnessHistory.push(fitness);
  }
  const weekAgo = fitnessHistory.length > 7 ? fitnessHistory[fitnessHistory.length - 8] : seed;
  const form = fitness - fatigue;
  const historyDays = end - first + 1;
  return {
    fitness,
    fatigue,
    form,
    status: statusOf(form, fitness - weekAgo),
    historyDays,
    calibrating: historyDays < CALIBRATION_DAYS,
    estimatedThresholdPace,
  };
}

/** Horas em que pernas seguem cansadas depois de força pesada de pernas. */
export const TIRED_LEGS_HOURS = 48;

/**
 * Pernas cansadas: alguma sessão de outro módulo (força) marcada como perna pesada terminou nas últimas 48 h.
 * Sem horário de fim, conta o dia: hoje ou ontem.
 */
export function tiredLegs(
  entries: { day: DayKey; done: boolean; heavyLegs?: boolean; endedAt?: string | null }[],
  today: DayKey,
  now: Date = new Date(),
): boolean {
  return entries.some((e) => {
    if (!e.done || !e.heavyLegs) return false;
    if (e.endedAt) {
      const h = (now.getTime() - new Date(e.endedAt).getTime()) / 3600000;
      return h >= 0 && h < TIRED_LEGS_HOURS;
    }
    const d = dayIndex(today) - dayIndex(e.day);
    return d >= 0 && d <= 1;
  });
}

/** Primeiro dia da janela de atividades buscada para o cálculo (~6 meses). */
export function loadWindowStart(today: DayKey): DayKey {
  return keyFromIndex(dayIndex(today) - 180);
}
