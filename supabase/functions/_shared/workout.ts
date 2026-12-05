// Modelo de treino estruturado do Gryt e conversão para o formato da Training API V2 da Garmin.
// O app manda o treino neste formato; os alvos em % são convertidos para valores absolutos
// com o perfil do atleta, porque a Garmin só entende FC em bpm e pace como velocidade (m/s).

export type Intensity = 'warmup' | 'active' | 'recovery' | 'rest' | 'cooldown';

export type Duration =
  | { kind: 'time'; seconds: number }
  | { kind: 'distance'; meters: number }
  | { kind: 'lap_button' };

/** Faixas: low/high. Pace em segundos por km (low = mais rápido). Percentuais em %. */
export type Target =
  | { kind: 'open' }
  | { kind: 'hr'; low: number; high: number }
  | { kind: 'pace'; low: number; high: number }
  | { kind: 'pct_max_hr'; low: number; high: number }
  | { kind: 'pct_threshold_hr'; low: number; high: number }
  /** % da velocidade de limiar, como no TrainingPeaks: 90% = 90% da velocidade, ou seja, mais lento. */
  | { kind: 'pct_threshold_pace'; low: number; high: number };

export type Step =
  | { type: 'step'; intensity: Intensity; duration: Duration; target: Target; note?: string }
  | { type: 'repeat'; times: number; steps: Step[] };

export type GrytWorkout = {
  id: string;
  name: string;
  description?: string;
  sport: 'running';
  steps: Step[];
};

export type AthleteProfile = {
  max_hr: number | null;
  threshold_hr: number | null;
  threshold_pace_s_per_km: number | null;
};

export class WorkoutError extends Error {}

// ---------- Conversão de alvos ----------

type AbsTarget =
  | { targetType: 'OPEN' }
  | { targetType: 'HEART_RATE'; low: number; high: number }
  | { targetType: 'PACE'; low: number; high: number }; // m/s

const paceToSpeed = (sPerKm: number) => 1000 / sPerKm;
const round = (n: number, d = 0) => Math.round(n * 10 ** d) / 10 ** d;

function need(v: number | null, label: string): number {
  if (!v) throw new WorkoutError(`Preencha ${label} no perfil para usar alvos em %.`);
  return v;
}

export function resolveTarget(t: Target, p: AthleteProfile): AbsTarget {
  switch (t.kind) {
    case 'open':
      return { targetType: 'OPEN' };
    case 'hr':
      return { targetType: 'HEART_RATE', low: round(t.low), high: round(t.high) };
    case 'pct_max_hr': {
      const max = need(p.max_hr, 'a FC máxima');
      return { targetType: 'HEART_RATE', low: round((max * t.low) / 100), high: round((max * t.high) / 100) };
    }
    case 'pct_threshold_hr': {
      const thr = need(p.threshold_hr, 'a FC de limiar');
      return { targetType: 'HEART_RATE', low: round((thr * t.low) / 100), high: round((thr * t.high) / 100) };
    }
    case 'pace': {
      // pace maior (mais lento) = velocidade menor
      const a = paceToSpeed(t.low), b = paceToSpeed(t.high);
      return { targetType: 'PACE', low: round(Math.min(a, b), 3), high: round(Math.max(a, b), 3) };
    }
    case 'pct_threshold_pace': {
      const speed = paceToSpeed(need(p.threshold_pace_s_per_km, 'o pace de limiar'));
      const a = (speed * t.low) / 100, b = (speed * t.high) / 100;
      return { targetType: 'PACE', low: round(Math.min(a, b), 3), high: round(Math.max(a, b), 3) };
    }
  }
}

// ---------- Conversão para a Training API V2 ----------
// Campos conforme a Training API V2 (workoutportal/workout/v2). Validar contra a spec do portal.

const INTENSITY: Record<Intensity, string> = {
  warmup: 'WARMUP',
  active: 'INTERVAL',
  recovery: 'RECOVERY',
  rest: 'REST',
  cooldown: 'COOLDOWN',
};

const MAX_STEPS = 100; // limite de etapas por treino na Garmin

export function toGarminWorkout(w: GrytWorkout, profile: AthleteProfile) {
  let order = 0;
  let count = 0;

  const convert = (s: Step): Record<string, unknown> => {
    count++;
    if (count > MAX_STEPS) throw new WorkoutError(`O treino passa de ${MAX_STEPS} etapas.`);
    const stepOrder = ++order;

    if (s.type === 'repeat') {
      if (!Number.isInteger(s.times) || s.times < 1) throw new WorkoutError('Repetições inválidas.');
      return {
        type: 'WorkoutRepeatStep',
        stepOrder,
        repeatType: 'REPEAT_UNTIL_STEPS_CMPLT',
        repeatValue: s.times,
        steps: s.steps.map(convert),
      };
    }

    const d = s.duration;
    const t = resolveTarget(s.target, profile);
    return {
      type: 'WorkoutStep',
      stepOrder,
      intensity: INTENSITY[s.intensity],
      description: s.note ?? null,
      durationType: d.kind === 'time' ? 'TIME' : d.kind === 'distance' ? 'DISTANCE' : 'OPEN',
      durationValue: d.kind === 'time' ? d.seconds : d.kind === 'distance' ? d.meters : null,
      targetType: t.targetType,
      targetValue: null,
      targetValueLow: t.targetType === 'OPEN' ? null : t.low,
      targetValueHigh: t.targetType === 'OPEN' ? null : t.high,
    };
  };

  if (!w.steps.length) throw new WorkoutError('O treino não tem etapas.');

  return {
    workoutName: w.name.slice(0, 100),
    description: w.description?.slice(0, 1000) ?? null,
    sport: 'RUNNING',
    workoutProvider: 'Gryt',
    workoutSourceId: 'Gryt',
    segments: [{ segmentOrder: 1, sport: 'RUNNING', steps: w.steps.map(convert) }],
  };
}
