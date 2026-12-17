// Treino estruturado, estilo TrainingPeaks: etapas com duração e alvo, e blocos de repetição.
// O formato espelha a Training API da Garmin para o envio ao relógio:
// - name: nome livre da etapa → nota da etapa (description), que o relógio mostra quando a etapa começa
// - intensidade (obrigatória na Garmin): não é escolhida pelo usuário, é deduzida em inferKinds()
//   warmup → WARMUP, active → INTERVAL, recovery → RECOVERY, cooldown → COOLDOWN
// - duration: time → TIME, distance → DISTANCE, lap → OPEN (botão lap)
// - target: convertido para FC (bpm) ou pace absolutos com o perfil do atleta (resolveTarget)
// - repeat: WorkoutRepeatStep com REPEAT_UNTIL_STEPS_CMPLT
// O app não prescreve nada: quem monta decide duração e alvo de cada etapa.

import type { AthleteProfile, ZoneMethods } from '../data/athleteProfile';
import { hrZones, paceZones, type Zone } from './zones';

/** Intensidade da etapa para a Garmin, deduzida da posição e do alvo (inferKinds). */
export type StepKind = 'warmup' | 'active' | 'recovery' | 'cooldown';

/**
 * Fim da etapa. Distância pode vir com o tempo junto (o atleta deu os dois e o pace saiu calculado):
 * o relógio termina pela distância e leva o pace como alvo.
 */
export type StepDuration =
  | { type: 'time'; seconds: number }
  | { type: 'distance'; meters: number; seconds?: number }
  | { type: 'lap' };

/**
 * Alvo da etapa. Faixas sempre com low ≤ high no valor guardado:
 * - hr: bpm; pace: s/km (low = mais rápido, high = mais lento)
 * - pct_*: porcentagem (100 = limiar ou máxima). % do pace de limiar segue o TrainingPeaks: % da velocidade.
 * - zonas: id da zona (Z1, Z2...) na metodologia escolhida no perfil.
 * - bound (só FC e % de FC): 'max' = "até" o valor, 'min' = "a partir de" o valor; low = high = o valor.
 */
export type StepTarget =
  | { type: 'open' }
  | { type: 'hr'; low: number; high: number; bound?: HrBound }
  | { type: 'pace'; low: number; high: number }
  | { type: 'pct_max_hr'; low: number; high: number; bound?: HrBound }
  | { type: 'pct_threshold_hr'; low: number; high: number; bound?: HrBound }
  | { type: 'pct_threshold_pace'; low: number; high: number }
  | { type: 'hr_zone'; zone: string }
  | { type: 'pace_zone'; zone: string };

export type TargetType = StepTarget['type'];

/** Alvo de FC com um lado só: 'max' = até o valor (teto), 'min' = a partir do valor (piso). */
export type HrBound = 'max' | 'min';
export const isHrRangeType = (t: TargetType): t is 'hr' | 'pct_max_hr' | 'pct_threshold_hr' =>
  t === 'hr' || t === 'pct_max_hr' || t === 'pct_threshold_hr';

export const TARGET_TYPES: { id: TargetType; label: string }[] = [
  { id: 'open', label: 'Livre' },
  { id: 'hr', label: 'FC' },
  { id: 'pace', label: 'Pace' },
  { id: 'pct_max_hr', label: '% FC máx' },
  { id: 'pct_threshold_hr', label: '% FC lim' },
  { id: 'pct_threshold_pace', label: '% Pace lim' },
  { id: 'hr_zone', label: 'Zona FC' },
  { id: 'pace_zone', label: 'Zona pace' },
];

export type WorkoutStep = { id: string; kind: 'step'; name: string; duration: StepDuration; target: StepTarget };
export type RepeatBlock = { id: string; kind: 'repeat'; count: number; steps: WorkoutStep[] };
export type WorkoutBlock = WorkoutStep | RepeatBlock;

/**
 * Treino da biblioteca, ou cópia agendada num dia (aí id é o do agendamento
 * e templateId é o treino da biblioteca de onde veio, ou null).
 */
export type Workout = {
  id: string;
  name: string;
  steps: WorkoutBlock[];
  updatedAt?: string;
  templateId?: string | null;
  /** Biblioteca do treinador: treino montado ou importado para um aluno (grupo "Alunos"). */
  forStudents?: boolean;
};

/** Nome de uma etapa nova (o usuário troca à vontade). */
export const DEFAULT_STEP_NAME = 'Corrida';

/** Tamanho máximo do nome da etapa (vira a nota da etapa no relógio). */
export const STEP_NAME_MAX = 40;

export const isRepeat = (b: WorkoutBlock): b is RepeatBlock => b.kind === 'repeat';

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** Etapas na ordem em que serão executadas (repetições expandidas). */
export function flatten(blocks: WorkoutBlock[]): WorkoutStep[] {
  const out: WorkoutStep[] = [];
  for (const b of blocks) {
    if (isRepeat(b)) for (let i = 0; i < b.count; i++) out.push(...b.steps);
    else out.push(b);
  }
  return out;
}

// ---------- Alvo em valores absolutos ----------

export type Context = { profile: AthleteProfile; methods: ZoneMethods };

/**
 * FC em bpm ou pace em s/km (fast ≤ slow). null quando livre ou quando falta dado no perfil.
 * FC com bound: o relógio só aceita faixa, então "até 136" vira 30–136 e "a partir de 150" vai até a FC máx;
 * value é o número que o atleta definiu (para os textos).
 */
export type ResolvedTarget =
  | { kind: 'hr'; low: number; high: number; bound?: HrBound; value?: number }
  | { kind: 'pace'; fast: number; slow: number }
  | null;

/** Piso de FC enviado ao relógio quando o alvo é só "até" (o relógio exige faixa). */
const HR_FLOOR = 30;

function bounded(r: { kind: 'hr'; low: number; high: number }, bound: HrBound | undefined, maxHr: number | null) {
  if (!bound) return r;
  if (bound === 'max') return { kind: 'hr' as const, low: HR_FLOOR, high: r.high, bound, value: r.high };
  return { kind: 'hr' as const, low: r.low, high: Math.max(maxHr ?? 220, r.low + 1), bound, value: r.low };
}

/** "até 136", "a partir de 150" ou a faixa "128–145". */
export function hrRangeText(r: { low: number; high: number; bound?: HrBound; value?: number }): string {
  if (r.bound === 'max') return `até ${r.value ?? r.high}`;
  if (r.bound === 'min') return `a partir de ${r.value ?? r.low}`;
  return r.low === r.high ? `${r.low}` : `${r.low}–${r.high}`;
}

function zoneById(zones: Zone[], id: string) {
  return zones.find((z) => z.id === id) ?? null;
}

export function resolveTarget(t: StepTarget, ctx: Context): ResolvedTarget {
  const { maxHr, thresholdHr, thresholdPaceSPerKm: tp } = ctx.profile;
  switch (t.type) {
    case 'open':
      return null;
    case 'hr':
      return bounded({ kind: 'hr', low: t.low, high: t.high }, t.bound, maxHr);
    case 'pace':
      return { kind: 'pace', fast: t.low, slow: t.high };
    case 'pct_max_hr':
      return maxHr
        ? bounded(
            { kind: 'hr', low: Math.round((maxHr * t.low) / 100), high: Math.round((maxHr * t.high) / 100) },
            t.bound,
            maxHr,
          )
        : null;
    case 'pct_threshold_hr':
      return thresholdHr
        ? bounded(
            {
              kind: 'hr',
              low: Math.round((thresholdHr * t.low) / 100),
              high: Math.round((thresholdHr * t.high) / 100),
            },
            t.bound,
            maxHr,
          )
        : null;
    case 'pct_threshold_pace':
      // % da velocidade: 105% = mais rápido que o limiar.
      return tp ? { kind: 'pace', fast: Math.round((tp * 100) / t.high), slow: Math.round((tp * 100) / t.low) } : null;
    case 'hr_zone': {
      const r = hrZones(ctx.methods.hr, ctx.profile);
      const z = 'zones' in r ? zoneById(r.zones, t.zone) : null;
      if (!z) return null;
      const low = z.low ?? (z.high !== null ? Math.round(z.high * 0.85) : null);
      const high = z.high ?? maxHr ?? (low !== null ? Math.round(low * 1.05) : null);
      return low !== null && high !== null ? { kind: 'hr', low, high } : null;
    }
    case 'pace_zone': {
      const r = paceZones(ctx.methods.pace, ctx.profile);
      const z = 'zones' in r ? zoneById(r.zones, t.zone) : null;
      if (!z) return null;
      // Zona de pace: low = mais lento, high = mais rápido; abertas nas pontas.
      const slow = z.low ?? (z.high !== null ? Math.round(z.high * 1.15) : null);
      const fast = z.high ?? (slow !== null ? Math.round(slow * 0.9) : null);
      return slow !== null && fast !== null ? { kind: 'pace', fast, slow } : null;
    }
  }
}

// ---------- Textos ----------

/** 754 → "12:34"; 3725 → "1:02:05". */
export function formatClock(s: number): string {
  const t = Math.round(s);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = String(t % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

export function formatPaceS(s: number): string {
  const t = Math.round(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

/** Distância total do treino, sempre com 1 casa: 10400 → "10,4 km". */
export function formatTotalKm(m: number): string {
  return `${(m / 1000).toFixed(1).replace('.', ',')} km`;
}

/**
 * Distância total planejada. Exata (só etapas por distância): igual às etapas ("10 km", "10,4 km").
 * Estimada pelo pace: "~10,4 km", com 1 casa (o resto é chute).
 */
export function formatPlannedKm(t: { meters: number; metersEstimated: boolean }): string {
  return t.metersEstimated ? `~${formatTotalKm(t.meters)}` : formatDistance(t.meters);
}

/** 400 → "400 m"; 5000 → "5 km"; 1500 → "1,5 km". */
export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m)} m`;
  const km = m / 1000;
  return `${(Math.round(km * 100) / 100).toString().replace('.', ',')} km`;
}

export function durationLabel(d: StepDuration): string {
  if (d.type === 'time') return formatClock(d.seconds);
  if (d.type === 'distance') return formatDistance(d.meters);
  return 'Lap';
}

/** Alvo que define um pace (pace, % do pace de limiar, zona de pace). */
export const isPaceTarget = (t: StepTarget) => t.type === 'pace' || t.type === 'pct_threshold_pace' || t.type === 'pace_zone';

/**
 * O valor que falta (tempo ou distância), calculado pelo pace do alvo; null se o alvo não define pace
 * ou se a etapa já tem os dois. exact = pace de um valor só (sem faixa).
 */
export function derivedDuration(
  d: StepDuration,
  t: StepTarget,
  ctx: Context,
): { kind: 'time' | 'distance'; value: number; exact: boolean } | null {
  if (d.type === 'lap' || (d.type === 'distance' && d.seconds) || !isPaceTarget(t)) return null;
  const r = resolveTarget(t, ctx);
  if (r?.kind !== 'pace') return null;
  const pace = (r.fast + r.slow) / 2;
  const exact = r.fast === r.slow;
  if (d.type === 'time') return { kind: 'distance', value: (d.seconds / pace) * 1000, exact };
  return { kind: 'time', value: (d.meters / 1000) * pace, exact };
}

const range = (a: number, b: number, bound?: HrBound) => hrRangeText({ low: a, high: b, bound });

export function targetLabel(t: StepTarget): string {
  switch (t.type) {
    case 'open':
      return 'Livre';
    case 'hr':
      return `${range(t.low, t.high, t.bound)} bpm`;
    case 'pace':
      return t.low === t.high ? `${formatPaceS(t.low)} /km` : `${formatPaceS(t.high)}–${formatPaceS(t.low)} /km`;
    case 'pct_max_hr':
      return `${range(t.low, t.high, t.bound)}% FC máx`;
    case 'pct_threshold_hr':
      return `${range(t.low, t.high, t.bound)}% FC lim`;
    case 'pct_threshold_pace':
      return `${range(t.low, t.high)}% pace lim`;
    case 'hr_zone':
      return `${t.zone} FC`;
    case 'pace_zone':
      return `${t.zone} pace`;
  }
}

/** Valor absoluto ao lado da etapa ("128–145", "4:05–3:53"); vazio quando o alvo já é absoluto ou não dá para calcular. */
export function resolvedLabel(t: StepTarget, ctx: Context): string {
  if (t.type === 'open' || t.type === 'hr' || t.type === 'pace') return '';
  const r = resolveTarget(t, ctx);
  if (!r) return '';
  // Ao lado da etapa, curto: o texto da etapa já diz "até" ou "a partir de".
  if (r.kind === 'hr') return r.bound ? `${r.bound === 'max' ? '≤' : '≥'}${r.value}` : hrRangeText(r);
  return r.fast === r.slow ? formatPaceS(r.fast) : `${formatPaceS(r.slow)}–${formatPaceS(r.fast)}`;
}

// ---------- Estimativas (tempo, distância, intensidade) ----------

/** Velocidade relativa ao limiar (1 = pace de limiar) que o alvo da etapa pede, aproximada; null se livre. */
export function targetIntensity(step: WorkoutStep, ctx: Context): number | null {
  const { maxHr, thresholdHr, thresholdPaceSPerKm: tp } = ctx.profile;
  const t = step.target;
  const fromHrFraction = (f: number) => 1 - 1.5 * (1 - f); // 85% FC lim ≈ 78% da velocidade de limiar (Friel)
  if (t.type === 'open') return null;
  if (t.type === 'pct_threshold_pace') return (t.low + t.high) / 200;
  // "até X": corre abaixo do teto (≈95% dele); "a partir de X": um pouco acima do piso.
  const side = (t.type === 'hr' || t.type === 'pct_max_hr' || t.type === 'pct_threshold_hr') && t.bound;
  const k = side === 'max' ? 0.95 : side === 'min' ? 1.03 : 1;
  if (t.type === 'pct_threshold_hr') return fromHrFraction(((t.low + t.high) / 200) * k);
  if (t.type === 'pct_max_hr') return fromHrFraction(((t.low + t.high) / 200 / 0.9) * k);
  const r = resolveTarget(t, ctx);
  if (r?.kind === 'pace') return tp ? (2 * tp) / (r.fast + r.slow) : 0.9;
  if (r?.kind === 'hr') {
    const mid = r.value !== undefined ? r.value * k : (r.low + r.high) / 2;
    if (thresholdHr) return fromHrFraction(mid / thresholdHr);
    if (maxHr) return fromHrFraction(mid / maxHr / 0.9);
  }
  if (t.type === 'hr_zone' || t.type === 'pace_zone') {
    const n = Number(t.zone.replace(/\D/g, '')) || 2;
    return 0.6 + n * 0.08;
  }
  return 0.85;
}

/** ~45% da velocidade de limiar: limiar 5:00/km dá caminhada a ~11:00/km. */
const WALK_INTENSITY = 0.45;
const DEFAULT_INTENSITY: Record<StepKind, number> = { warmup: 0.68, active: 0.85, recovery: 0.6, cooldown: 0.68 };

/**
 * Intensidade de cada etapa (por id), deduzida: com mais de um bloco, a primeira etapa solta é aquecimento
 * e a última é desaquecimento; dentro da repetição, a etapa mais forte é o tiro e as outras são recuperação.
 */
export function inferKinds(blocks: WorkoutBlock[], ctx: Context): Record<string, StepKind> {
  const out: Record<string, StepKind> = {};
  blocks.forEach((b, i) => {
    if (isRepeat(b)) {
      const scores = b.steps.map((s) => targetIntensity(s, ctx));
      const known = scores.filter((x): x is number => x !== null);
      const max = known.length ? Math.max(...known) : null;
      b.steps.forEach((s, j) => {
        const strong = max === null ? j === 0 : scores[j] === max;
        out[s.id] = strong ? 'active' : 'recovery';
      });
    } else if (blocks.length > 1 && i === 0) out[b.id] = 'warmup';
    else if (blocks.length > 1 && i === blocks.length - 1) out[b.id] = 'cooldown';
    else out[b.id] = 'active';
  });
  return out;
}

/** Intensidade usada no gráfico e nas estimativas: a do alvo, ou um padrão pelo papel da etapa. */
function intensity(step: WorkoutStep, kind: StepKind, ctx: Context): number {
  // Caminhada sem alvo (planos de corrida e caminhada): bem mais lenta que um trote.
  if (step.target.type === 'open' && /^caminhada/i.test(step.name.trim())) return WALK_INTENSITY;
  return targetIntensity(step, ctx) ?? DEFAULT_INTENSITY[kind];
}

/** Pace estimado da etapa em s/km; null sem pace de limiar no perfil. */
function estimatedPace(step: WorkoutStep, kind: StepKind, ctx: Context): number | null {
  const r = resolveTarget(step.target, ctx);
  if (r?.kind === 'pace') return (r.fast + r.slow) / 2;
  const tp = ctx.profile.thresholdPaceSPerKm;
  return tp ? tp / Math.max(0.4, intensity(step, kind, ctx)) : null;
}

/** exact: o valor calculado sai de um pace de valor só, não de faixa nem de suposição. */
export type StepEstimate = { seconds: number | null; meters: number | null; exact: boolean };

function estimateStep(step: WorkoutStep, kind: StepKind, ctx: Context): StepEstimate {
  const d = step.duration;
  if (d.type === 'lap') return { seconds: null, meters: null, exact: false };
  if (d.type === 'distance' && d.seconds) return { seconds: d.seconds, meters: d.meters, exact: true };
  const derived = derivedDuration(d, step.target, ctx);
  const exact = !!derived?.exact;
  const pace = estimatedPace(step, kind, ctx);
  if (d.type === 'time') return { seconds: d.seconds, meters: pace ? (d.seconds / pace) * 1000 : null, exact };
  return { seconds: pace ? (d.meters / 1000) * pace : null, meters: d.meters, exact };
}

export type WorkoutTotals = {
  seconds: number;
  meters: number;
  /** true quando o tempo/distância inclui estimativa (ou etapas sem duração conhecida). */
  secondsEstimated: boolean;
  metersEstimated: boolean;
  /** false quando nenhuma etapa permite estimar. */
  hasSeconds: boolean;
  hasMeters: boolean;
};

export function totals(blocks: WorkoutBlock[], ctx: Context): WorkoutTotals {
  const out: WorkoutTotals = {
    seconds: 0,
    meters: 0,
    secondsEstimated: false,
    metersEstimated: false,
    hasSeconds: false,
    hasMeters: false,
  };
  const kinds = inferKinds(blocks, ctx);
  for (const s of flatten(blocks)) {
    const e = estimateStep(s, kinds[s.id], ctx);
    if (e.seconds !== null) {
      out.seconds += e.seconds;
      out.hasSeconds = true;
      if (s.duration.type !== 'time' && !e.exact) out.secondsEstimated = true;
    } else out.secondsEstimated = true;
    if (e.meters !== null) {
      out.meters += e.meters;
      out.hasMeters = true;
      if (s.duration.type !== 'distance' && !e.exact) out.metersEstimated = true;
    } else out.metersEstimated = true;
  }
  return out;
}

/** Barras do gráfico: largura proporcional ao tempo, altura à intensidade (0 a 1). */
export function chartBars(blocks: WorkoutBlock[], ctx: Context): { weight: number; height: number }[] {
  const kinds = inferKinds(blocks, ctx);
  return flatten(blocks).map((s) => {
    const e = estimateStep(s, kinds[s.id], ctx);
    let weight = e.seconds;
    if (weight === null) weight = s.duration.type === 'distance' ? (s.duration.meters / 1000) * 300 : 60;
    const i = intensity(s, kinds[s.id], ctx);
    const height = Math.min(1, Math.max(0.12, (i - 0.55) / 0.55));
    return { weight: Math.max(weight, 1), height };
  });
}

// ---------- Novas etapas ----------

export function defaultStep(seconds: number): WorkoutStep {
  return {
    id: newId(),
    kind: 'step',
    name: DEFAULT_STEP_NAME,
    duration: { type: 'time', seconds },
    target: { type: 'open' },
  };
}

export function defaultRepeat(): RepeatBlock {
  return { id: newId(), kind: 'repeat', count: 5, steps: [defaultStep(60), defaultStep(60)] };
}

// ---------- Leitura segura do JSON do banco ----------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseStep(raw: any): WorkoutStep | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw.duration;
  const duration: StepDuration | null =
    d?.type === 'time' && d.seconds > 0
      ? { type: 'time', seconds: Number(d.seconds) }
      : d?.type === 'distance' && d.meters > 0
        ? { type: 'distance', meters: Number(d.meters), ...(d.seconds > 0 ? { seconds: Number(d.seconds) } : {}) }
        : d?.type === 'lap'
          ? { type: 'lap' }
          : null;
  if (!duration) return null;
  const t = raw.target;
  let target: StepTarget = { type: 'open' };
  if (t && TARGET_TYPES.some((x) => x.id === t.type)) {
    if (t.type === 'hr_zone' || t.type === 'pace_zone') target = { type: t.type, zone: String(t.zone) };
    else if (t.type !== 'open' && Number.isFinite(t.low) && Number.isFinite(t.high))
      target = {
        type: t.type,
        low: Number(t.low),
        high: Number(t.high),
        // "até X" / "a partir de X" (só nos alvos de FC).
        ...((t.bound === 'max' || t.bound === 'min') && isHrRangeType(t.type) ? { bound: t.bound } : {}),
      } as StepTarget;
  }
  const name = typeof raw.name === 'string' ? raw.name.slice(0, STEP_NAME_MAX) : '';
  return { id: String(raw.id ?? newId()), kind: 'step', name, duration, target };
}

export function parseBlocks(raw: unknown): WorkoutBlock[] {
  if (!Array.isArray(raw)) return [];
  const out: WorkoutBlock[] = [];
  for (const b of raw) {
    if (b?.kind === 'repeat') {
      const steps = (Array.isArray(b.steps) ? b.steps : []).map(parseStep).filter(Boolean) as WorkoutStep[];
      if (steps.length)
        out.push({ id: String(b.id ?? newId()), kind: 'repeat', count: Math.max(1, Number(b.count) || 1), steps });
    } else {
      const s = parseStep(b);
      if (s) out.push(s);
    }
  }
  return out;
}
