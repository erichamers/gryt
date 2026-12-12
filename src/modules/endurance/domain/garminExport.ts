// Treino no formato que a função garmin-push-workout espera: alvos já em valores absolutos
// (FC em bpm, pace em s/km) e intensidade deduzida de cada etapa. A função traduz para a Training API.
import {
  inferKinds,
  isRepeat,
  resolveTarget,
  type Context,
  type ResolvedTarget,
  type StepDuration,
  type StepKind,
  type Workout,
  type WorkoutStep,
} from './workout';

export type ExportStep = { type: 'step'; kind: StepKind; name: string; duration: StepDuration; target: ResolvedTarget };
export type ExportBlock = ExportStep | { type: 'repeat'; count: number; steps: ExportStep[] };
export type ExportWorkout = { id: string; name: string; steps: ExportBlock[] };

/** O que falta no perfil para converter os alvos em %/zona; null se nada falta. */
export class MissingProfileError extends Error {}

function missingLabel(step: WorkoutStep): string {
  switch (step.target.type) {
    case 'pct_max_hr':
      return 'a FC máxima';
    case 'pct_threshold_hr':
    case 'hr_zone':
      return 'a FC de limiar';
    default:
      return 'o pace de limiar';
  }
}

export function toExport(w: Workout, ctx: Context): ExportWorkout {
  const kinds = inferKinds(w.steps, ctx);
  const step = (s: WorkoutStep): ExportStep => {
    const target = resolveTarget(s.target, ctx);
    if (s.target.type !== 'open' && !target)
      throw new MissingProfileError(`Preencha ${missingLabel(s)} no Perfil para enviar este treino.`);
    // Relógio aceita um fim só por etapa: com distância e tempo, termina pela distância (o pace vai no alvo).
    const d = s.duration;
    const duration: StepDuration = d.type === 'distance' ? { type: 'distance', meters: d.meters } : d;
    return { type: 'step', kind: kinds[s.id] ?? 'active', name: s.name, duration, target };
  };
  return {
    id: w.id,
    name: w.name,
    steps: w.steps.map((b) =>
      isRepeat(b) ? { type: 'repeat', count: Math.max(1, b.count), steps: b.steps.map(step) } : step(b),
    ),
  };
}
