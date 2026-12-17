import { supabase } from '../../../core/supabase';
import { parseAdvancedData, type AdvancedData } from '../domain/advancedData';

// Atividades recebidas da Garmin (tabela activities, preenchida pela Edge Function garmin-webhook).
export type Lap = {
  index: number;
  duration_s?: number | null;
  distance_m?: number | null;
  avg_speed_mps?: number | null;
  avg_hr?: number | null;
  max_hr?: number | null;
  elevation_gain_m?: number | null;
};

export type ActivitySummary = {
  id: string;
  sport: string;
  name: string | null;
  startTime: string;
  utcOffsetS: number | null;
  durationS: number | null;
  distanceM: number | null;
  avgSpeedMps: number | null;
  avgHr: number | null;
  /** Treino feito pelo celular: 'phone' e o agendado de onde saiu (null = treino da biblioteca). */
  source?: string;
  plannedId?: string | null;
  /** Só quando pedido (fetchActivitiesBetween com withLaps). */
  laps?: Lap[];
};

export type ActivityDetail = ActivitySummary & {
  movingDurationS: number | null;
  maxHr: number | null;
  elevationGainM: number | null;
  calories: number | null;
  avgCadenceSpm: number | null;
  deviceName: string | null;
  laps: Lap[];
  /** Trajeto GPS [[lat, lon], ...]; vazio sem GPS. */
  route: [number, number][];
  fitPath: string | null;
};

const LIST_COLUMNS =
  'id, sport, name, start_time, utc_offset_s, duration_s, distance_m, avg_speed_mps, avg_hr, source, planned_id:raw_summary->>planned_id';

function num(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toSummary(r: any): ActivitySummary {
  return {
    id: r.id,
    sport: r.sport,
    name: r.name,
    startTime: r.start_time,
    utcOffsetS: num(r.utc_offset_s),
    durationS: num(r.duration_s),
    distanceM: num(r.distance_m),
    avgSpeedMps: num(r.avg_speed_mps),
    avgHr: num(r.avg_hr),
    source: r.source,
    plannedId: r.planned_id ?? r.raw_summary?.planned_id ?? null,
  };
}

export async function fetchActivity(id: string): Promise<ActivityDetail> {
  // '*' para não quebrar se uma coluna nova (ex.: route) ainda não existir no banco.
  const { data, error } = await supabase.from('activities').select('*').eq('id', id).single();
  if (error) throw error;
  return toDetail(data);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toDetail(data: any): ActivityDetail {
  return {
    ...toSummary(data),
    movingDurationS: num(data.moving_duration_s),
    maxHr: num(data.max_hr),
    elevationGainM: num(data.elevation_gain_m),
    calories: num(data.calories),
    avgCadenceSpm: num(data.avg_cadence_spm),
    deviceName: data.device_name,
    laps: Array.isArray(data.laps) ? data.laps : [],
    route: Array.isArray(data.route) ? data.route : [],
    fitPath: data.fit_path ?? null,
  };
}

/** Atividades com início entre `from` e `to` (ISO), para o calendário. withLaps: traz os laps (barra da semana). */
export async function fetchActivitiesBetween(from: string, to: string, opts?: { withLaps?: boolean }): Promise<ActivitySummary[]> {
  const { data, error } = await supabase
    .from('activities')
    .select(opts?.withLaps ? `${LIST_COLUMNS}, laps` : LIST_COLUMNS)
    .is('deleted_at', null)
    .gte('start_time', from)
    .lt('start_time', to)
    .order('start_time', { ascending: true });
  if (error) throw error;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((r: any) => (opts?.withLaps ? { ...toSummary(r), laps: Array.isArray(r.laps) ? r.laps : [] } : toSummary(r)));
}

/** Atividade mais recente, ou null. */
export async function fetchLatestActivity(): Promise<ActivitySummary | null> {
  const { data, error } = await supabase
    .from('activities')
    .select(LIST_COLUMNS)
    .is('deleted_at', null)
    .order('start_time', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ? toSummary(data) : null;
}

/** Exclui a corrida (marca deleted_at). Ela e o .FIT continuam guardados para restaurar. */
export async function deleteActivity(id: string): Promise<void> {
  const { error } = await supabase.rpc('set_activity_deleted', { activity_id: id, deleted: true });
  if (error) throw error;
}

export async function restoreActivity(id: string): Promise<void> {
  const { error } = await supabase.rpc('set_activity_deleted', { activity_id: id, deleted: false });
  if (error) throw error;
}

/** Corridas excluídas, mais recentes primeiro. */
export async function fetchDeletedActivities(): Promise<ActivitySummary[]> {
  const { data, error } = await supabase
    .from('activities')
    .select(LIST_COLUMNS)
    .not('deleted_at', 'is', null)
    .order('start_time', { ascending: false });
  if (error) throw error;
  return (data ?? []).map(toSummary);
}

export async function countDeletedActivities(): Promise<number> {
  const { count, error } = await supabase
    .from('activities')
    .select('id', { count: 'exact', head: true })
    .not('deleted_at', 'is', null);
  if (error) throw error;
  return count ?? 0;
}

const advancedCache = new Map<string, Promise<AdvancedData>>();

/** Baixa o .FIT original da corrida e extrai os dados avançados (guardado em memória por arquivo). */
export function fetchAdvancedData(fitPath: string): Promise<AdvancedData> {
  let p = advancedCache.get(fitPath);
  if (!p) {
    p = (async () => {
      const { data, error } = await supabase.storage.from('activity-files').createSignedUrl(fitPath, 60);
      if (error) throw error;
      const res = await fetch(data.signedUrl);
      if (!res.ok) throw new Error(`download FIT ${res.status}`);
      return parseAdvancedData(new Uint8Array(await res.arrayBuffer()));
    })();
    p.catch(() => advancedCache.delete(fitPath));
    advancedCache.set(fitPath, p);
  }
  return p;
}

/** Grava a corrida lida de um print (source 'manual', sem mapa). Devolve o id da atividade. */
export async function saveImportedRun(r: {
  name: string | null;
  day: string;
  time: string | null;
  app: string | null;
  distanceM: number | null;
  durationS: number | null;
  avgHr: number | null;
  maxHr: number | null;
  elevationGainM: number | null;
  calories: number | null;
  cadenceSpm: number | null;
  laps: { distanceM: number | null; durationS: number | null; avgHr: number | null }[];
}): Promise<string> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) throw new Error('sem sessão');
  const [y, m, d] = r.day.split('-').map(Number);
  const [hh, mm] = (r.time ?? '12:00').split(':').map(Number);
  const start = new Date(y, m - 1, d, hh, mm);
  const speed = (dist: number | null, s: number | null) => (dist && s ? Math.round((dist / s) * 1000) / 1000 : null);
  const row = {
    user_id: userId,
    source: 'manual',
    source_id: `import-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    sport: 'running',
    name: r.name,
    start_time: start.toISOString(),
    utc_offset_s: -start.getTimezoneOffset() * 60,
    duration_s: r.durationS,
    distance_m: r.distanceM,
    avg_speed_mps: speed(r.distanceM, r.durationS),
    avg_hr: r.avgHr,
    max_hr: r.maxHr,
    elevation_gain_m: r.elevationGainM,
    calories: r.calories,
    avg_cadence_spm: r.cadenceSpm,
    device_name: r.app,
    laps: r.laps.map((l, i) => ({
      index: i + 1,
      distance_m: l.distanceM,
      duration_s: l.durationS,
      avg_speed_mps: speed(l.distanceM, l.durationS),
      avg_hr: l.avgHr,
    })),
  };
  const { data, error } = await supabase.from('activities').insert(row).select('id').single();
  if (error) throw error;
  return data.id;
}
