import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { supabase } from '../../../core/supabase';
import { notifyActivitiesChanged } from './activityEvents';
import { SAME_RUN_WINDOW_MS, toActivityRow, type HkRun, type HkSample } from '../domain/healthkitRun';

// Corridas do Apple Saúde (Apple Watch, iPhone e apps que gravam no Saúde).
// O HealthKit só existe no aparelho: o app lê ao abrir e grava na tabela activities (source 'healthkit').
// O módulo nativo é carregado sob demanda: em builds sem ele (ou no Android) tudo vira "indisponível".

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type HK = any;
let hkCache: HK | null | undefined;
function hk(): HK | null {
  if (hkCache !== undefined) return hkCache;
  hkCache = null;
  if (Platform.OS !== 'ios') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@kingstinct/react-native-healthkit');
    if (mod.isHealthDataAvailable?.()) hkCache = mod;
  } catch (e) {
    console.warn('HealthKit indisponível', e);
  }
  return hkCache;
}

const READ_TYPES = [
  'HKWorkoutTypeIdentifier',
  'HKWorkoutRouteTypeIdentifier',
  'HKQuantityTypeIdentifierHeartRate',
  'HKQuantityTypeIdentifierDistanceWalkingRunning',
  'HKQuantityTypeIdentifierActiveEnergyBurned',
  'HKQuantityTypeIdentifierStepCount',
] as const;

const RUNNING = 37;
const HISTORY_DAYS = 365;
const OVERLAP_DAYS = 3;

async function userKey(name: string): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user.id;
  return uid ? `healthkit:${name}:${uid}` : null;
}

export function isHealthKitAvailable(): boolean {
  return hk() !== null;
}

export async function isHealthKitConnected(): Promise<boolean> {
  if (!hk()) return false;
  const key = await userKey('connected');
  return key ? (await AsyncStorage.getItem(key)) === '1' : false;
}

/** Pede a permissão de leitura (folha do iOS) e importa o histórico. Devolve quantas corridas entraram. */
export async function connectHealthKit(): Promise<number> {
  const mod = hk();
  if (!mod) throw new Error('HealthKit indisponível');
  // Escrita só em desenvolvimento (corrida falsa no simulador). Na loja o Gryt só lê.
  const toShare = __DEV__
    ? ['HKWorkoutTypeIdentifier', 'HKWorkoutRouteTypeIdentifier', 'HKQuantityTypeIdentifierHeartRate', 'HKQuantityTypeIdentifierDistanceWalkingRunning']
    : [];
  await mod.requestAuthorization({ toRead: READ_TYPES, toShare });
  if (__DEV__) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    await require('./healthkitDev').seedFakeRun(mod).catch((e: unknown) => console.warn('seedFakeRun', e));
  }
  const key = await userKey('connected');
  if (key) await AsyncStorage.setItem(key, '1');
  return syncHealthKit({ force: true });
}

/** Para de ler o Saúde neste aparelho. A permissão em si só o usuário tira, nos Ajustes do iOS. */
export async function disconnectHealthKit(deleteData: boolean): Promise<void> {
  const [k1, k2] = await Promise.all([userKey('connected'), userKey('lastSync')]);
  await AsyncStorage.multiRemove([k1, k2].filter(Boolean) as string[]);
  if (deleteData) {
    const { error } = await supabase.from('activities').delete().eq('source', 'healthkit');
    if (error) throw error;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toMeters(q: any): number | null {
  if (!q || typeof q.quantity !== 'number') return null;
  const f: Record<string, number> = { m: 1, km: 1000, cm: 0.01, mi: 1609.344, ft: 0.3048, yd: 0.9144 };
  return q.quantity * (f[q.unit] ?? 1);
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toKcal(q: any): number | null {
  if (!q || typeof q.quantity !== 'number') return null;
  return q.unit === 'kJ' ? q.quantity / 4.184 : q.quantity;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toSeconds(q: any): number {
  if (!q || typeof q.quantity !== 'number') return 0;
  const f: Record<string, number> = { s: 1, min: 60, hr: 3600, ms: 0.001 };
  return q.quantity * (f[q.unit] ?? 1);
}

const ms = (d: Date | string) => new Date(d).getTime();

async function samples(mod: HK, type: string, unit: string, workout: HK): Promise<HkSample[]> {
  try {
    const rows = await mod.queryQuantitySamples(type, { limit: 0, ascending: true, unit, filter: { workout } });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return rows.map((s: any) => ({ start: ms(s.startDate), end: ms(s.endDate), value: s.quantity }));
  } catch (e) {
    console.warn('HealthKit amostras falharam', type, e);
    return [];
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function pausesOf(events: any[] | undefined): HkRun['pauses'] {
  const out: HkRun['pauses'] = [];
  let open: number | null = null;
  for (const e of [...(events ?? [])].sort((a, b) => ms(a.startDate) - ms(b.startDate))) {
    if ((e.type === 1 || e.type === 5) && open === null) open = ms(e.startDate);
    if ((e.type === 2 || e.type === 6) && open !== null) {
      out.push({ start: open, end: ms(e.startDate) });
      open = null;
    }
  }
  return out;
}

async function readRun(mod: HK, w: HK): Promise<HkRun> {
  const [routes, hr, distance, steps] = await Promise.all([
    w.getWorkoutRoutes().catch(() => []),
    samples(mod, 'HKQuantityTypeIdentifierHeartRate', 'count/min', w),
    samples(mod, 'HKQuantityTypeIdentifierDistanceWalkingRunning', 'm', w),
    samples(mod, 'HKQuantityTypeIdentifierStepCount', 'count', w),
  ]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const route = (routes as any[])
    .flatMap((r) => r.locations ?? [])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((l: any) => ({
      t: ms(l.date),
      lat: l.latitude,
      lon: l.longitude,
      alt: l.verticalAccuracy >= 0 ? l.altitude : null,
    }))
    .sort((a, b) => a.t - b.t);
  const meta = w.metadata ?? {};
  return {
    uuid: w.uuid,
    start: ms(w.startDate),
    end: ms(w.endDate),
    durationS: toSeconds(w.duration),
    distanceM: toMeters(w.totalDistance),
    energyKcal: toKcal(w.totalEnergyBurned),
    elevationGainM: toMeters(meta.HKElevationAscended),
    deviceName: w.device?.name ?? w.sourceRevision?.source?.name ?? null,
    indoor: meta.HKIndoorWorkout === true,
    pauses: pausesOf(w.events),
    route,
    hr,
    distance,
    steps,
  };
}

let running: Promise<number> | null = null;
let lastRun = 0;

/**
 * Lê corridas novas do Saúde e grava no Supabase. Pula as que já existem e as que são a mesma corrida
 * de outra fonte (ex.: a Garmin manda a mesma corrida com o .FIT completo, e ela tem prioridade).
 * Devolve quantas corridas novas entraram.
 */
export function syncHealthKit(opts: { force?: boolean } = {}): Promise<number> {
  if (running) return running;
  if (!opts.force && Date.now() - lastRun < 60_000) return Promise.resolve(0);
  running = doSync()
    .catch((e) => {
      console.warn('syncHealthKit falhou', e);
      return 0;
    })
    .then((n) => {
      if (n > 0) notifyActivitiesChanged();
      return n;
    })
    .finally(() => {
      running = null;
      lastRun = Date.now();
    });
  return running;
}

async function doSync(): Promise<number> {
  const mod = hk();
  if (!mod || !(await isHealthKitConnected())) return 0;
  const syncKey = await userKey('lastSync');
  if (!syncKey) return 0;
  const last = Number(await AsyncStorage.getItem(syncKey)) || 0;
  const now = Date.now();
  const since = last ? last - OVERLAP_DAYS * 86400_000 : now - HISTORY_DAYS * 86400_000;

  const workouts: HK[] = await mod.queryWorkoutSamples({
    limit: 0,
    ascending: true,
    filter: { workoutActivityType: RUNNING, date: { startDate: new Date(since) } },
  });
  if (!workouts.length) {
    await AsyncStorage.setItem(syncKey, String(now));
    return 0;
  }

  // Tudo o que já está no Gryt nesse período, inclusive excluídas (para não voltarem pelo Saúde).
  const { data: existing, error } = await supabase
    .from('activities')
    .select('source, source_id, start_time')
    .gte('start_time', new Date(since - SAME_RUN_WINDOW_MS).toISOString());
  if (error) throw error;
  const known = new Set((existing ?? []).filter((a) => a.source === 'healthkit').map((a) => a.source_id));
  const others = (existing ?? []).filter((a) => a.source !== 'healthkit').map((a) => ms(a.start_time));

  const fresh = workouts.filter(
    (w) => !known.has(w.uuid) && !others.some((t) => Math.abs(t - ms(w.startDate)) <= SAME_RUN_WINDOW_MS),
  );

  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return 0;

  let inserted = 0;
  for (let i = 0; i < fresh.length; i += 10) {
    const batch = await Promise.all(fresh.slice(i, i + 10).map((w) => readRun(mod, w)));
    const rows = batch
      .map((r) => toActivityRow(r))
      .filter((r) => (r.distance_m ?? 0) > 0 || (r.duration_s ?? 0) >= 60)
      .map((r) => ({ ...r, user_id: userId }));
    if (!rows.length) continue;
    const { error: upErr } = await supabase
      .from('activities')
      .upsert(rows, { onConflict: 'source,source_id', ignoreDuplicates: true });
    if (upErr) throw upErr;
    inserted += rows.length;
  }
  await AsyncStorage.setItem(syncKey, String(now));
  return inserted;
}
