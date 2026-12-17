// Treino no formato que o módulo nativo GrytWorkoutKit espera (WorkoutKit / CustomWorkout).
// Parte do mesmo export da Garmin (alvos já em bpm e s/km); pace vira faixa de velocidade em m/s.
import type { DayKey } from './calendar';
import type { ExportStep, ExportWorkout } from './garminExport';

type Goal = { type: 'open' } | { type: 'time' | 'distance'; value: number };
type Alert = { type: 'hr' | 'speed'; low: number; high: number };
type Step = { name: string; goal: Goal; alert?: Alert };
type Interval = { purpose: 'work' | 'recovery'; step: Step };
export type AppleWorkout = {
  id: string;
  name: string;
  year: number;
  month: number;
  day: number;
  warmup?: Step;
  cooldown?: Step;
  blocks: { iterations: number; steps: Interval[] }[];
};

/**
 * O WorkoutKit derruba o app (erro fatal no Swift, sem como capturar) com faixa de largura zero,
 * como FC "136" (136–136) ou pace exato. Valor único vira faixa curta em volta dele.
 */
function widen(type: Alert['type'], low: number, high: number): Alert {
  if (high > low) return { type, low, high };
  const half = type === 'hr' ? 2 : low * 0.015;
  return { type, low: low - half, high: low + half };
}

function step(s: ExportStep): Step {
  const d = s.duration;
  const goal: Goal =
    d.type === 'time' ? { type: 'time', value: d.seconds } : d.type === 'distance' ? { type: 'distance', value: d.meters } : { type: 'open' };
  const t = s.target;
  const alert: Alert | undefined = !t
    ? undefined
    : t.kind === 'hr'
      ? widen('hr', t.low, t.high)
      : widen('speed', 1000 / t.slow, 1000 / t.fast);
  return { name: s.name, goal, ...(alert ? { alert } : {}) };
}

const interval = (s: ExportStep): Interval => ({ purpose: s.kind === 'recovery' ? 'recovery' : 'work', step: step(s) });

export function toAppleWorkout(w: ExportWorkout, day: DayKey): AppleWorkout {
  const [year, month, dd] = day.split('-').map(Number);
  const blocks = [...w.steps];
  const first = blocks[0];
  const last = blocks[blocks.length - 1];
  const warmup = first?.type === 'step' && first.kind === 'warmup' && blocks.length > 1 ? (blocks.shift() as ExportStep) : null;
  const cooldown = last?.type === 'step' && last.kind === 'cooldown' && blocks.length > 1 ? (blocks.pop() as ExportStep) : null;
  return {
    id: w.id,
    name: w.name,
    year,
    month,
    day: dd,
    ...(warmup ? { warmup: step(warmup) } : {}),
    ...(cooldown ? { cooldown: step(cooldown) } : {}),
    blocks: blocks.map((b) =>
      b.type === 'repeat' ? { iterations: b.count, steps: b.steps.map(interval) } : { iterations: 1, steps: [interval(b)] },
    ),
  };
}
