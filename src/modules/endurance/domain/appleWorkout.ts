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

function step(s: ExportStep): Step {
  const d = s.duration;
  const goal: Goal =
    d.type === 'time' ? { type: 'time', value: d.seconds } : d.type === 'distance' ? { type: 'distance', value: d.meters } : { type: 'open' };
  const t = s.target;
  const alert: Alert | undefined = !t
    ? undefined
    : t.kind === 'hr'
      ? { type: 'hr', low: t.low, high: t.high }
      : { type: 'speed', low: 1000 / t.slow, high: 1000 / t.fast };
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
