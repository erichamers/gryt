import { computeBestEfforts, type TrackPoint } from './bestEfforts';

// Converte uma corrida lida do Apple Saúde (HealthKit) ou do Health Connect (Android) numa linha da tabela activities,
// no mesmo formato que o garmin-webhook grava (laps, trajeto, resumo).

export type HkPoint = { t: number; lat: number; lon: number; alt: number | null };
/** Amostra com início/fim em ms e um valor (FC em bpm, distância em m, passos). */
export type HkSample = { start: number; end: number; value: number };

export type HkRun = {
  uuid: string;
  start: number;
  end: number;
  /** Tempo ativo (sem pausas), em segundos. */
  durationS: number;
  distanceM: number | null;
  energyKcal: number | null;
  elevationGainM: number | null;
  deviceName: string | null;
  indoor: boolean;
  pauses: { start: number; end: number }[];
  route: HkPoint[];
  hr: HkSample[];
  distance: HkSample[];
  steps: HkSample[];
};

export type HkLap = {
  index: number;
  start_time: string;
  duration_s: number;
  distance_m: number;
  avg_speed_mps: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  elevation_gain_m: number | null;
};

const round = (v: number, d = 0) => Math.round(v * 10 ** d) / 10 ** d;

/** Segundos de pausa dentro de [a, b]. */
function pausedS(pauses: HkRun['pauses'], a: number, b: number): number {
  let ms = 0;
  for (const p of pauses) ms += Math.max(0, Math.min(b, p.end) - Math.max(a, p.start));
  return ms / 1000;
}

function hrStats(hr: HkSample[], a: number, b: number) {
  const vs = hr.filter((s) => s.start >= a && s.start < b && s.value > 0).map((s) => s.value);
  if (!vs.length) return { avg: null, max: null };
  return { avg: Math.round(vs.reduce((x, y) => x + y, 0) / vs.length), max: Math.round(Math.max(...vs)) };
}

/** Ganho de elevação com histerese (a altitude do GPS oscila), em metros. */
function elevationGain(points: HkPoint[], a = -Infinity, b = Infinity): number | null {
  const alts = points.filter((p) => p.t >= a && p.t < b && p.alt !== null).map((p) => p.alt as number);
  if (alts.length < 2) return null;
  const H = 2;
  let gain = 0;
  let ref = alts[0];
  for (const v of alts) {
    if (v > ref + H) {
      gain += v - ref;
      ref = v;
    } else if (v < ref - H) ref = v;
  }
  return round(gain, 1);
}

/** Instante (ms) em que a distância acumulada passa de `target` metros, interpolando dentro da amostra. */
function crossings(distance: HkSample[], every: number): number[] {
  const out: number[] = [];
  let acc = 0;
  let next = every;
  for (const s of distance) {
    if (s.value <= 0) continue;
    while (acc + s.value >= next) {
      const frac = (next - acc) / s.value;
      out.push(s.start + frac * (s.end - s.start));
      next += every;
    }
    acc += s.value;
  }
  return out;
}

/** Laps de 1 km a partir das amostras de distância (o Saúde não guarda laps). O último, parcial, entra se tiver 50 m ou mais. */
export function computeKmLaps(run: HkRun): HkLap[] | null {
  const dist = [...run.distance].sort((x, y) => x.start - y.start);
  const total = dist.reduce((s, d) => s + Math.max(0, d.value), 0);
  if (total < 50) return null;
  const marks = crossings(dist, 1000);
  const bounds = [run.start, ...marks];
  const lastFull = marks.length * 1000;
  if (total - lastFull >= 50) bounds.push(run.end);
  const laps: HkLap[] = [];
  for (let i = 0; i + 1 < bounds.length; i++) {
    const a = bounds[i];
    const b = bounds[i + 1];
    const distanceM = i < marks.length ? 1000 : round(total - lastFull, 1);
    const durationS = Math.max(1, (b - a) / 1000 - pausedS(run.pauses, a, b));
    const hr = hrStats(run.hr, a, b);
    laps.push({
      index: i + 1,
      start_time: new Date(a).toISOString(),
      duration_s: Math.round(durationS),
      distance_m: distanceM,
      avg_speed_mps: round(distanceM / durationS, 3),
      avg_hr: hr.avg,
      max_hr: hr.max,
      elevation_gain_m: run.route.length ? elevationGain(run.route, a, b) : null,
    });
  }
  return laps;
}

/** Trajeto simplificado [[lat, lon], ...] com até 600 pontos, ou null sem GPS. */
export function simplifyRoute(points: HkPoint[]): [number, number][] | null {
  const pts = points
    .filter((p) => p.lat !== 0 || p.lon !== 0)
    .map((p) => [round(p.lat, 6), round(p.lon, 6)] as [number, number]);
  if (pts.length < 2) return null;
  const MAX = 600;
  if (pts.length <= MAX) return pts;
  const step = (pts.length - 1) / (MAX - 1);
  return Array.from({ length: MAX }, (_, i) => pts[Math.round(i * step)]);
}

/** Linha pronta para a tabela activities (sem user_id). */
export function toActivityRow(run: HkRun, source: 'healthkit' | 'health_connect' = 'healthkit') {
  const distanceM = run.distanceM ?? (run.distance.reduce((s, d) => s + d.value, 0) || null);
  const hr = hrStats(run.hr, run.start, run.end + 1);
  const steps = run.steps.reduce((s, d) => s + d.value, 0);
  const elapsedS = (run.end - run.start) / 1000;
  return {
    source,
    source_id: run.uuid,
    sport: run.indoor ? 'treadmill_running' : 'running',
    name: null,
    start_time: new Date(run.start).toISOString(),
    utc_offset_s: -new Date(run.start).getTimezoneOffset() * 60,
    duration_s: Math.round(run.durationS || elapsedS),
    moving_duration_s: Math.round(run.durationS || elapsedS),
    distance_m: distanceM !== null ? round(distanceM, 1) : null,
    avg_speed_mps: distanceM && run.durationS ? round(distanceM / run.durationS, 3) : null,
    max_speed_mps: null,
    avg_hr: hr.avg,
    max_hr: hr.max,
    elevation_gain_m: run.elevationGainM ?? (run.route.length ? elevationGain(run.route) : null),
    elevation_loss_m: null,
    calories: run.energyKcal !== null ? Math.round(run.energyKcal) : null,
    avg_cadence_spm: steps > 0 && run.durationS > 0 ? round(steps / (run.durationS / 60), 1) : null,
    device_name: run.deviceName,
    laps: computeKmLaps(run),
    route: simplifyRoute(run.route),
    best_efforts: computeBestEfforts(trackPoints(run), 'samples'),
  };
}

/** Pontos (tempo rodando, distância acumulada) a partir das amostras de distância, sem as pausas. */
function trackPoints(run: HkRun): TrackPoint[] {
  const dist = [...run.distance].sort((x, y) => x.start - y.start);
  const pts: TrackPoint[] = [{ t: 0, d: 0 }];
  let acc = 0;
  for (const s of dist) {
    if (s.value <= 0) continue;
    acc += s.value;
    pts.push({ t: (s.end - run.start) / 1000 - pausedS(run.pauses, run.start, s.end), d: acc });
  }
  return pts;
}

/** Duas atividades são a mesma corrida se começam com até 3 minutos de diferença. */
export const SAME_RUN_WINDOW_MS = 3 * 60 * 1000;
