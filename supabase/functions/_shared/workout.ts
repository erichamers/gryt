// Conversão de um treino do Gryt para o formato da Training API V2 da Garmin.
// O app já manda o treino com os alvos resolvidos (FC em bpm, pace em s/km), calculados com o perfil
// do atleta e a metodologia de zonas dele (src/modules/endurance/domain/garminExport.ts). Assim a
// lógica de % e zonas fica num lugar só. Aqui só validamos e traduzimos para os campos da Garmin.

export type Kind = 'warmup' | 'active' | 'recovery' | 'cooldown';

export type ExportDuration = { type: 'time'; seconds: number } | { type: 'distance'; meters: number } | { type: 'lap' };

/** null = sem alvo (livre). Pace em s/km, fast ≤ slow. */
export type ExportTarget = { kind: 'hr'; low: number; high: number } | { kind: 'pace'; fast: number; slow: number } | null;

export type ExportStep = { type: 'step'; kind: Kind; name: string; duration: ExportDuration; target: ExportTarget };
export type ExportRepeat = { type: 'repeat'; count: number; steps: ExportStep[] };
export type ExportBlock = ExportStep | ExportRepeat;

export type ExportWorkout = { id: string; name: string; steps: ExportBlock[] };

export class WorkoutError extends Error {}

// Nomes da Training API V2. Se a Garmin recusar algum, a mensagem de erro dela aparece no log da função.
const PACE_TARGET = 'PACE'; // valores em m/s
const MAX_STEPS = 100; // limite de etapas por treino na Garmin
const NOTE_MAX = 512;

// No app, título e nome das etapas aparecem sempre em maiúsculas; na Garmin fica igual.
const upper = (s: string) => s.toLocaleUpperCase('pt-BR');
const round = (n: number, d = 0) => Math.round(n * 10 ** d) / 10 ** d;
const speed = (sPerKm: number) => round(1000 / sPerKm, 3);

function intensity(kind: Kind, inRepeat: boolean): string {
  switch (kind) {
    case 'warmup':
      return 'WARMUP';
    case 'cooldown':
      return 'COOLDOWN';
    case 'recovery':
      return 'RECOVERY';
    case 'active':
      return inRepeat ? 'INTERVAL' : 'ACTIVE';
  }
}

function positive(n: unknown, max: number): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= max;
}

export function toGarminWorkout(w: ExportWorkout) {
  if (!Array.isArray(w.steps) || !w.steps.length) throw new WorkoutError('O treino não tem etapas.');
  let order = 0;
  let count = 0;

  const step = (s: ExportStep, inRepeat: boolean): Record<string, unknown> => {
    if (++count > MAX_STEPS) throw new WorkoutError(`O treino passa de ${MAX_STEPS} etapas.`);
    const d = s.duration;
    if (d?.type === 'time' && !positive(d.seconds, 86_400)) throw new WorkoutError('Duração inválida.');
    if (d?.type === 'distance' && !positive(d.meters, 1_000_000)) throw new WorkoutError('Distância inválida.');
    if (!['time', 'distance', 'lap'].includes(d?.type)) throw new WorkoutError('Duração inválida.');

    const t = s.target;
    let target: Record<string, unknown> = { targetType: 'OPEN', targetValueLow: null, targetValueHigh: null };
    if (t?.kind === 'hr') {
      if (!positive(t.low, 250) || !positive(t.high, 250)) throw new WorkoutError('FC inválida.');
      target = {
        targetType: 'HEART_RATE',
        targetValueLow: Math.round(Math.min(t.low, t.high)),
        targetValueHigh: Math.round(Math.max(t.low, t.high)),
      };
    } else if (t?.kind === 'pace') {
      if (!positive(t.fast, 3600) || !positive(t.slow, 3600)) throw new WorkoutError('Pace inválido.');
      // pace mais lento = velocidade menor
      target = {
        targetType: PACE_TARGET,
        targetValueLow: speed(Math.max(t.fast, t.slow)),
        targetValueHigh: speed(Math.min(t.fast, t.slow)),
      };
    }

    return {
      type: 'WorkoutStep',
      stepOrder: ++order,
      intensity: intensity(s.kind, inRepeat),
      description: s.name?.trim() ? upper(s.name.trim()).slice(0, NOTE_MAX) : null,
      durationType: d.type === 'time' ? 'TIME' : d.type === 'distance' ? 'DISTANCE' : 'OPEN',
      durationValue: d.type === 'time' ? Math.round(d.seconds) : d.type === 'distance' ? Math.round(d.meters) : null,
      durationValueType: d.type === 'distance' ? 'METER' : null,
      targetValue: null,
      targetValueType: null,
      ...target,
    };
  };

  const block = (b: ExportBlock): Record<string, unknown> => {
    if (b.type !== 'repeat') return step(b, false);
    if (!Number.isInteger(b.count) || b.count < 1 || b.count > 99) throw new WorkoutError('Repetições inválidas.');
    if (!Array.isArray(b.steps) || !b.steps.length) throw new WorkoutError('Repetição sem etapas.');
    if (++count > MAX_STEPS) throw new WorkoutError(`O treino passa de ${MAX_STEPS} etapas.`);
    const stepOrder = ++order;
    return {
      type: 'WorkoutRepeatStep',
      stepOrder,
      repeatType: 'REPEAT_UNTIL_STEPS_CMPLT',
      repeatValue: b.count,
      skipLastRestStep: false,
      steps: b.steps.map((s) => step(s, true)),
    };
  };

  const steps = w.steps.map(block);
  return {
    workoutName: upper(w.name?.trim() || 'Treino Gryt').slice(0, 100),
    description: null,
    sport: 'RUNNING',
    workoutProvider: 'Gryt',
    workoutSourceId: 'Gryt',
    isSessionTransitionEnabled: false,
    segments: [{ segmentOrder: 1, sport: 'RUNNING', steps }],
  };
}
