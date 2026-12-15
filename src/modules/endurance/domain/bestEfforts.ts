// Melhores trechos de uma corrida (recordes pessoais): o menor tempo para cobrir 1K, 5K, 10K, 21K e 42K
// em qualquer ponto da corrida (um 5K rápido dentro de um longão vale).
// Copiado em supabase/functions/_shared/bestEfforts.ts (o app e as Edge Functions não compartilham código).

/** Distâncias de recorde, em metros. */
export const RECORD_DISTANCES = [1000, 5000, 10000, 21097.5, 42195] as const;
export type RecordDistance = (typeof RECORD_DISTANCES)[number];

export const RECORD_LABEL: Record<RecordDistance, string> = {
  1000: '1K',
  5000: '5K',
  10000: '10K',
  21097.5: '21K',
  42195: '42K',
};

/** Melhor trecho de uma distância: tempo (s) e onde começou e terminou na corrida (m). */
export type Effort = { s: number; from: number; to: number };

/**
 * Coluna activities.best_efforts. src: de onde veio o cálculo ('fit' e 'samples' são exatos;
 * 'laps' estima a partir de laps de 1 km; 'none' sem dados suficientes).
 */
export type BestEfforts = { src: 'fit' | 'samples' | 'laps' | 'none'; e: Partial<Record<string, Effort>> };

/** Ponto da corrida: tempo de relógio rodando (s, sem pausas) e distância acumulada (m). */
export type TrackPoint = { t: number; d: number };

/** Mais rápido que isso (2:34/km) é erro de GPS, não corrida. */
const MAX_SPEED = 6.5;

/** Tempo em que a distância `d` é alcançada, interpolando entre pontos (i = índice do ponto com d[i] >= d). */
function timeAt(p: TrackPoint[], i: number, d: number): number {
  if (i <= 0) return p[0].t;
  const a = p[i - 1];
  const b = p[i];
  if (b.d === a.d) return b.t;
  return a.t + ((d - a.d) / (b.d - a.d)) * (b.t - a.t);
}

/** Menor tempo para cobrir `dist` metros: janela que começa em cada ponto e termina onde completa a distância. */
function bestFor(p: TrackPoint[], dist: number): Effort | null {
  const total = p[p.length - 1].d - p[0].d;
  if (total < dist) return null;
  let best: Effort | null = null;
  let j = 0;
  for (let i = 0; i < p.length; i++) {
    const target = p[i].d + dist;
    if (target > p[p.length - 1].d) break;
    if (j < i) j = i;
    while (j < p.length && p[j].d < target) j++;
    if (j >= p.length) break;
    const s = timeAt(p, j, target) - p[i].t;
    if (s <= 0 || dist / s > MAX_SPEED) continue;
    if (!best || s < best.s) best = { s, from: p[i].d, to: target };
  }
  // A janela também pode terminar num ponto e começar no meio de um intervalo.
  let k = 0;
  for (let j2 = 0; j2 < p.length; j2++) {
    const start = p[j2].d - dist;
    if (start < p[0].d) continue;
    while (k < p.length - 1 && p[k + 1].d < start) k++;
    const a = p[k];
    const b = p[Math.min(k + 1, p.length - 1)];
    const tStart = b.d === a.d ? a.t : a.t + ((start - a.d) / (b.d - a.d)) * (b.t - a.t);
    const s = p[j2].t - tStart;
    if (s <= 0 || dist / s > MAX_SPEED) continue;
    if (!best || s < best.s) best = { s, from: start, to: p[j2].d };
  }
  return best;
}

/** Melhores trechos das distâncias de recorde que cabem na corrida. */
export function computeBestEfforts(points: TrackPoint[], src: BestEfforts['src']): BestEfforts {
  // Só pontos com distância crescente (descarta repetidos e voltas do GPS).
  const p: TrackPoint[] = [];
  for (const q of points) {
    if (!Number.isFinite(q.t) || !Number.isFinite(q.d)) continue;
    if (p.length && (q.d <= p[p.length - 1].d || q.t < p[p.length - 1].t)) continue;
    p.push(q);
  }
  const e: BestEfforts['e'] = {};
  if (p.length < 2) return { src: 'none', e };
  for (const dist of RECORD_DISTANCES) {
    const b = bestFor(p, dist);
    if (b) e[String(dist)] = { s: Math.round(b.s * 10) / 10, from: Math.round(b.from), to: Math.round(b.to) };
  }
  return { src, e };
}

/** Pontos a partir de laps de 1 km (Apple Saúde, Health Connect e prints já gravados): estimativa por km. */
export function pointsFromKmLaps(laps: { distance_m?: number | null; duration_s?: number | null }[]): TrackPoint[] | null {
  if (!laps.length) return null;
  const pts: TrackPoint[] = [{ t: 0, d: 0 }];
  for (let i = 0; i < laps.length; i++) {
    const d = laps[i].distance_m;
    const s = laps[i].duration_s;
    if (!d || !s || d <= 0 || s <= 0) return null;
    // Só laps de até ~1 km (o último pode ser menor): laps longos esconderiam o trecho mais rápido.
    if (d > 1050) return null;
    pts.push({ t: pts[i].t + s, d: pts[i].d + d });
  }
  return pts;
}

/**
 * Pontos de um .FIT já decodificado: mensagens record (20: 253 timestamp, 5 distância em cm) e
 * event (21: 0 evento, 1 tipo), descontando as pausas do timer (stop → start).
 */
export function pointsFromFit(
  records: Record<number, number | number[]>[],
  events: Record<number, number | number[]>[],
): TrackPoint[] {
  const num = (v: number | number[] | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const pauses: [number, number][] = [];
  let stoppedAt: number | null = null;
  for (const ev of events) {
    if (num(ev[0]) !== 0) continue;
    const ts = num(ev[253]);
    const type = num(ev[1]);
    if (ts === null || type === null) continue;
    // Tipos de parada: stop, stop_all, stop_disable, stop_disable_all; 0 = start.
    if ([1, 4, 8, 9].includes(type)) stoppedAt ??= ts;
    else if (type === 0 && stoppedAt !== null) {
      pauses.push([stoppedAt, ts]);
      stoppedAt = null;
    }
  }
  const pausedBefore = (ts: number) => pauses.reduce((s, [a, b]) => s + Math.max(0, Math.min(ts, b) - a), 0);
  const pts: TrackPoint[] = [];
  let t0: number | null = null;
  for (const r of records) {
    const ts = num(r[253]);
    const dist = num(r[5]);
    if (ts === null || dist === null) continue;
    if (t0 === null) t0 = ts;
    pts.push({ t: ts - t0 - pausedBefore(ts), d: dist / 100 });
  }
  return pts;
}
