// Dados avançados de uma corrida, extraídos do .FIT original do relógio.
import { decodeFit, type FitFields } from './fit';

const SESSION = 18;
const LAP = 19;
const RECORD = 20;

export type SeriesPoint = {
  /** Segundos desde o início. */
  t: number;
  speed: number | null;
  hr: number | null;
  power: number | null;
  /** Passos por minuto (as duas pernas). */
  cadence: number | null;
  altitude: number | null;
};

export type AdvancedLap = {
  index: number;
  distanceM: number | null;
  timerS: number | null;
  speedMps: number | null;
  avgHr: number | null;
  maxHr: number | null;
  power: number | null;
  cadenceSpm: number | null;
  ascentM: number | null;
};

export type AdvancedSession = {
  distanceM: number | null;
  timerS: number | null;
  movingS: number | null;
  elapsedS: number | null;
  avgSpeed: number | null;
  maxSpeed: number | null;
  gradeAdjustedSpeed: number | null;
  avgHr: number | null;
  maxHr: number | null;
  minHr: number | null;
  avgPower: number | null;
  maxPower: number | null;
  normalizedPower: number | null;
  avgCadenceSpm: number | null;
  maxCadenceSpm: number | null;
  stepLengthM: number | null;
  verticalOscillationCm: number | null;
  verticalRatioPct: number | null;
  groundContactMs: number | null;
  /** % do lado esquerdo. */
  groundContactBalanceLeftPct: number | null;
  steps: number | null;
  ascentM: number | null;
  descentM: number | null;
  minAltitudeM: number | null;
  maxAltitudeM: number | null;
  aerobicTe: number | null;
  anaerobicTe: number | null;
  trainingLoad: number | null;
  avgRespiration: number | null;
  minRespiration: number | null;
  maxRespiration: number | null;
  calories: number | null;
};

export type AdvancedData = {
  session: AdvancedSession;
  series: SeriesPoint[];
  laps: AdvancedLap[];
  /** Segundos de FC registrados, ponto a ponto, para calcular tempo em zonas. */
  hrSamples: { hr: number; dt: number }[];
};

/** Valor escalado de um campo (valor / escala + offset), ou null. */
function f(m: FitFields | undefined, num: number, scale = 1, offset = 0): number | null {
  const v = m?.[num];
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return v / scale + offset;
}

const first = (...vs: (number | null)[]) => vs.find((v) => v !== null) ?? null;

/** Cadência FIT (rpm de uma perna + fração) → passos por minuto. */
function spm(m: FitFields | undefined, whole: number, frac: number): number | null {
  const c = f(m, whole);
  if (c === null) return null;
  return (c + (f(m, frac, 128) ?? 0)) * 2;
}

export function parseAdvancedData(bytes: Uint8Array): AdvancedData {
  const msgs = decodeFit(bytes, [SESSION, LAP, RECORD]);
  const s = msgs[SESSION][0];
  const records = msgs[RECORD];

  const distanceM = f(s, 9, 100);
  const movingS = f(s, 59, 1000);
  const cycles = f(s, 10);
  const session: AdvancedSession = {
    distanceM,
    timerS: f(s, 8, 1000),
    movingS,
    elapsedS: f(s, 7, 1000),
    avgSpeed: first(f(s, 124, 1000), f(s, 14, 1000)),
    maxSpeed: first(f(s, 125, 1000), f(s, 15, 1000)),
    gradeAdjustedSpeed: f(s, 211, 1000),
    avgHr: f(s, 16),
    maxHr: f(s, 17),
    minHr: f(s, 64),
    avgPower: f(s, 20),
    maxPower: f(s, 21),
    normalizedPower: f(s, 34),
    avgCadenceSpm: spm(s, 18, 92),
    maxCadenceSpm: spm(s, 19, 93),
    stepLengthM: f(s, 134, 10000),
    verticalOscillationCm: f(s, 89, 100),
    verticalRatioPct: f(s, 132, 100),
    groundContactMs: f(s, 91, 10),
    groundContactBalanceLeftPct: f(s, 133, 100),
    steps: cycles !== null ? Math.round((cycles + (f(s, 94, 128) ?? 0)) * 2) : null,
    ascentM: f(s, 22),
    descentM: f(s, 23),
    minAltitudeM: first(f(s, 127, 5, -500), f(s, 71, 5, -500)),
    maxAltitudeM: first(f(s, 128, 5, -500), f(s, 50, 5, -500)),
    aerobicTe: f(s, 24, 10),
    anaerobicTe: f(s, 137, 10),
    trainingLoad: f(s, 168, 65536),
    avgRespiration: first(f(s, 169, 100), f(s, 147)),
    minRespiration: first(f(s, 180, 100), f(s, 149)),
    maxRespiration: first(f(s, 170, 100), f(s, 148)),
    calories: f(s, 11),
  };

  const start = first(f(s, 2), f(records[0], 253)) ?? 0;
  const points: SeriesPoint[] = [];
  const hrSamples: { hr: number; dt: number }[] = [];
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    const ts = f(r, 253);
    if (ts === null) continue;
    const hr = f(r, 3);
    points.push({
      t: ts - start,
      speed: first(f(r, 73, 1000), f(r, 6, 1000)),
      hr,
      power: f(r, 7),
      cadence: spm(r, 4, 53),
      altitude: first(f(r, 78, 5, -500), f(r, 2, 5, -500)),
    });
    const nextTs = f(records[i + 1], 253);
    if (hr !== null && hr > 0 && nextTs !== null) {
      // Pausas longas não contam como tempo na zona.
      const dt = nextTs - ts;
      if (dt > 0 && dt <= 10) hrSamples.push({ hr, dt });
    }
  }

  const laps: AdvancedLap[] = msgs[LAP].map((l, i) => ({
    index: i + 1,
    distanceM: f(l, 9, 100),
    timerS: f(l, 8, 1000),
    speedMps: first(f(l, 110, 1000), f(l, 13, 1000)),
    avgHr: f(l, 15),
    maxHr: f(l, 16),
    power: f(l, 19),
    cadenceSpm: spm(l, 17, 80),
    ascentM: f(l, 21),
  }));

  return { session, series: downsample(points, 240), laps, hrSamples };
}

/** Médias em blocos de tempo iguais, para no máximo `max` pontos. */
function downsample(points: SeriesPoint[], max: number): SeriesPoint[] {
  if (points.length <= max) return points;
  const span = points[points.length - 1].t - points[0].t;
  const bucket = span / max;
  const out: SeriesPoint[] = [];
  let i = 0;
  for (let b = 0; b < max && i < points.length; b++) {
    const until = points[0].t + (b + 1) * bucket;
    const group: SeriesPoint[] = [];
    while (i < points.length && (points[i].t <= until || b === max - 1)) group.push(points[i++]);
    if (!group.length) continue;
    const avg = (k: keyof SeriesPoint) => {
      const vs = group.map((p) => p[k]).filter((v): v is number => v !== null);
      return vs.length ? vs.reduce((a, c) => a + c, 0) / vs.length : null;
    };
    out.push({
      t: group[0].t,
      speed: avg('speed'),
      hr: avg('hr'),
      power: avg('power'),
      cadence: avg('cadence'),
      altitude: avg('altitude'),
    });
  }
  return out;
}

/** Segundos em cada zona de FC (zonas com low/high em bpm; null = aberta). */
export function timeInHrZones(samples: { hr: number; dt: number }[], zones: { low: number | null; high: number | null }[]) {
  const out = zones.map(() => 0);
  for (const { hr, dt } of samples) {
    const bpm = Math.round(hr);
    let i = zones.findIndex((z) => (z.low === null || bpm >= z.low) && (z.high === null || bpm <= z.high));
    // Acima do teto da última zona (FC máx desatualizada) conta na última.
    if (i < 0 && zones.length && bpm > (zones[zones.length - 1].low ?? 0)) i = zones.length - 1;
    if (i >= 0) out[i] += dt;
  }
  return out;
}
