import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { supabase } from '../../../core/supabase';
import { notifyActivitiesChanged } from './activityEvents';
import { SAME_RUN_WINDOW_MS, toActivityRow, type HkPoint, type HkRun, type HkSample } from '../domain/healthkitRun';

// Corridas do Health Connect (Android): Samsung Health / Galaxy Watch, Xiaomi, Amazfit (Zepp), Polar etc.
// O Health Connect só existe no aparelho: o app lê ao abrir e grava na tabela activities (source 'health_connect').
// O módulo nativo é carregado sob demanda: em builds sem ele (ou no iOS) tudo vira "indisponível".

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type HC = any;
let hcCache: HC | null | undefined;

/** versionCode do primeiro build da Play com as permissões do Health Connect (o 5 saiu sem). */
const FIRST_PLAY_BUILD_WITH_HC = 6;

/**
 * O build nativo tem as permissões do Health Connect? Vale para o build, não para a OTA:
 * APKs de teste (canal preview/development) sempre têm; na Play, só do versionCode 6 em diante (ver app.config.js).
 */
function buildHasHealthConnect(): boolean {
  if (Updates.channel === 'preview' || Updates.channel === 'development' || __DEV__) return true;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const app = require('expo-application');
    return Number(app.nativeBuildVersion) >= FIRST_PLAY_BUILD_WITH_HC;
  } catch {
    return false;
  }
}
function hc(): HC | null {
  if (hcCache !== undefined) return hcCache;
  hcCache = null;
  if (Platform.OS !== 'android') return null;
  if (!buildHasHealthConnect()) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    hcCache = require('react-native-health-connect');
  } catch (e) {
    console.warn('Health Connect indisponível', e);
  }
  return hcCache;
}

const SDK_UNAVAILABLE = 1;
const SDK_UPDATE_REQUIRED = 2;
const HC_PLAY_URL = 'market://details?id=com.google.android.apps.healthdata&url=healthconnect%3A%2F%2Fonboarding';

const READ_TYPES = ['ExerciseSession', 'HeartRate', 'Distance', 'Steps', 'ActiveCaloriesBurned', 'ElevationGained'];
const PERMISSIONS = [
  ...READ_TYPES.map((recordType) => ({ accessType: 'read', recordType })),
  // Trajetos de outros apps (patch nosso na lib: vira android.permission.health.READ_EXERCISE_ROUTES).
  { accessType: 'read', recordType: 'ExerciseRoute' },
];

const RUNNING = 56;
const RUNNING_TREADMILL = 57;
const PAUSE = 39;
const HISTORY_DAYS = 365;
const OVERLAP_DAYS = 3;

/** Nome do app de origem (pacote Android) mostrado na corrida. */
const ORIGIN_NAMES: Record<string, string> = {
  'com.sec.android.app.shealth': 'Samsung Health',
  'com.mi.health': 'Mi Fitness',
  'com.xiaomi.wearable': 'Mi Fitness',
  'com.xiaomi.hm.health': 'Zepp Life',
  'com.huami.watch.hmwatchmanager': 'Zepp',
  'fi.polar.polarflow': 'Polar Flow',
  'com.google.android.apps.fitness': 'Google Fit',
  'com.fitbit.FitbitMobile': 'Fitbit',
  'com.garmin.android.apps.connectmobile': 'Garmin Connect',
  'com.coros.coros': 'COROS',
  'com.huawei.health': 'Huawei Saúde',
  'com.suunto.android': 'Suunto',
  'com.strava': 'Strava',
  'com.nike.plusgps': 'Nike Run Club',
  'com.runtastic.android': 'adidas Running',
};

async function userKey(name: string): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user.id;
  return uid ? `healthconnect:${name}:${uid}` : null;
}

let initPromise: Promise<number> | null = null;
/** Status do SDK (3 = disponível). Inicializa uma vez. */
function sdkStatus(): Promise<number> {
  const mod = hc();
  if (!mod) return Promise.resolve(SDK_UNAVAILABLE);
  if (!initPromise) {
    initPromise = (async () => {
      const status: number = await mod.getSdkStatus();
      if (status === mod.SdkAvailabilityStatus?.SDK_AVAILABLE || status === 3) await mod.initialize();
      return status;
    })().catch((e) => {
      console.warn('Health Connect getSdkStatus', e);
      initPromise = null;
      return SDK_UNAVAILABLE;
    });
  }
  return initPromise;
}

export function isHealthConnectAvailable(): boolean {
  return hc() !== null;
}

export async function isHealthConnectConnected(): Promise<boolean> {
  if (!hc()) return false;
  const key = await userKey('connected');
  return key ? (await AsyncStorage.getItem(key)) === '1' : false;
}

/**
 * Pede a permissão de leitura (tela do Health Connect) e importa o histórico.
 * Devolve quantas corridas entraram, ou null se o Health Connect precisa ser instalado (abre a Play Store).
 */
export async function connectHealthConnect(): Promise<number | null> {
  const mod = hc();
  if (!mod) throw new Error('Health Connect indisponível');
  const status = await sdkStatus();
  if (status === SDK_UPDATE_REQUIRED) {
    initPromise = null;
    await Linking.openURL(HC_PLAY_URL).catch(() => {});
    return null;
  }
  if (status === SDK_UNAVAILABLE) throw new Error('Health Connect indisponível');

  const perms: object[] = [...PERMISSIONS];
  // Sem esta permissão o Health Connect só deixa ler os 30 dias anteriores à conexão.
  try {
    const history = await mod.getFeatureStatus(mod.HealthConnectFeature.READ_HEALTH_DATA_HISTORY);
    if (history === mod.FeatureStatus.AVAILABLE) perms.push({ accessType: 'read', recordType: 'ReadHealthDataHistory' });
  } catch {
    // versão antiga do Health Connect: segue sem histórico
  }
  const granted: { recordType: string; accessType: string }[] = await mod.requestPermission(perms);
  if (!granted.some((p) => p.recordType === 'ExerciseSession' && p.accessType === 'read')) {
    throw new Error('Permissão negada');
  }
  const key = await userKey('connected');
  if (key) await AsyncStorage.setItem(key, '1');
  return syncHealthConnect({ force: true });
}

/** Para de ler o Health Connect neste aparelho. A permissão em si o usuário tira no próprio Health Connect. */
export async function disconnectHealthConnect(deleteData: boolean): Promise<void> {
  const [k1, k2] = await Promise.all([userKey('connected'), userKey('lastSync')]);
  await AsyncStorage.multiRemove([k1, k2].filter(Boolean) as string[]);
  if (deleteData) {
    const { error } = await supabase.from('activities').delete().eq('source', 'health_connect');
    if (error) throw error;
  }
}

const ms = (d: string) => new Date(d).getTime();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function readAll(mod: HC, type: string, startTime: string, endTime: string): Promise<any[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const out: any[] = [];
  let pageToken: string | undefined;
  do {
    const res = await mod.readRecords(type, {
      timeRangeFilter: { operator: 'between', startTime, endTime },
      ascendingOrder: true,
      pageSize: 1000,
      pageToken,
    });
    out.push(...res.records);
    pageToken = res.pageToken || undefined;
  } while (pageToken);
  return out;
}

async function readOrEmpty(mod: HC, type: string, a: string, b: string) {
  try {
    return await readAll(mod, type, a, b);
  } catch (e) {
    console.warn('Health Connect leitura falhou', type, e);
    return [];
  }
}

/** Distância entre dois pontos em metros. */
function haversine(a: HkPoint, b: HkPoint): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Amostras de distância para os laps de 1 km. Muitos apps gravam a distância da corrida num registro só;
 * com GPS, a distância entre os pontos (ajustada ao total) dá os parciais de verdade.
 */
function distanceSamples(records: HkSample[], route: HkPoint[], totalM: number | null): HkSample[] {
  const fine = records.length >= 5;
  if (fine || route.length < 10) return records;
  const segs: HkSample[] = [];
  for (let i = 1; i < route.length; i++) {
    segs.push({ start: route[i - 1].t, end: route[i].t, value: haversine(route[i - 1], route[i]) });
  }
  const gps = segs.reduce((s, x) => s + x.value, 0);
  const total = totalM ?? records.reduce((s, x) => s + x.value, 0);
  const k = gps > 0 && total > 0 ? total / gps : 1;
  return segs.map((s) => ({ ...s, value: s.value * k }));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function readRun(mod: HC, s: any): Promise<HkRun> {
  const a: string = s.startTime;
  const b: string = s.endTime;
  const [hrRecs, distRecs, stepRecs, kcalRecs, elevRecs] = await Promise.all([
    readOrEmpty(mod, 'HeartRate', a, b),
    readOrEmpty(mod, 'Distance', a, b),
    readOrEmpty(mod, 'Steps', a, b),
    readOrEmpty(mod, 'ActiveCaloriesBurned', a, b),
    readOrEmpty(mod, 'ElevationGained', a, b),
  ]);
  // Só os dados do mesmo app que gravou a corrida (o celular também grava passos e distância por conta própria).
  const origin: string | undefined = s.metadata?.dataOrigin;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const same = (r: any) => !origin || r.metadata?.dataOrigin === origin;

  const route: HkPoint[] =
    s.exerciseRoute?.type === 'DATA'
      ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (s.exerciseRoute.route as any[])
          .map((l) => ({
            t: ms(l.time),
            lat: l.latitude,
            lon: l.longitude,
            alt: typeof l.altitude?.inMeters === 'number' ? l.altitude.inMeters : null,
          }))
          .sort((x, y) => x.t - y.t)
      : [];
  const hr: HkSample[] = hrRecs
    .filter(same)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .flatMap((r) => (r.samples ?? []).map((x: any) => ({ start: ms(x.time), end: ms(x.time), value: x.beatsPerMinute })))
    .sort((x, y) => x.start - y.start);
  const distRaw: HkSample[] = distRecs
    .filter(same)
    .map((r) => ({ start: ms(r.startTime), end: ms(r.endTime), value: r.distance?.inMeters ?? 0 }))
    .sort((x, y) => x.start - y.start);
  const steps: HkSample[] = stepRecs.filter(same).map((r) => ({ start: ms(r.startTime), end: ms(r.endTime), value: r.count }));
  const kcal = kcalRecs.filter(same).reduce((t, r) => t + (r.energy?.inKilocalories ?? 0), 0);
  const elev = elevRecs.filter(same).reduce((t, r) => t + (r.elevation?.inMeters ?? 0), 0);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pauses = (s.segments ?? [])
    .filter((g: { segmentType: number }) => g.segmentType === PAUSE)
    .map((g: { startTime: string; endTime: string }) => ({ start: ms(g.startTime), end: ms(g.endTime) }));
  const start = ms(a);
  const end = ms(b);
  const pausedS = pauses.reduce((t: number, p: { start: number; end: number }) => t + (p.end - p.start) / 1000, 0);
  const distSum = distRaw.reduce((t, d) => t + d.value, 0);
  const distanceM = distSum > 0 ? distSum : null;

  const device = s.metadata?.device;
  const deviceModel = [device?.manufacturer, device?.model].filter(Boolean).join(' ').trim();
  return {
    uuid: s.metadata?.id,
    start,
    end,
    durationS: Math.max(0, (end - start) / 1000 - pausedS),
    distanceM,
    energyKcal: kcal > 0 ? kcal : null,
    elevationGainM: elev > 0 ? elev : null,
    deviceName: (origin && ORIGIN_NAMES[origin]) || deviceModel || null,
    indoor: s.exerciseType === RUNNING_TREADMILL,
    pauses,
    route,
    hr,
    distance: distanceSamples(distRaw, route, distanceM),
    steps,
  };
}

let running: Promise<number> | null = null;
let lastRun = 0;

/**
 * Lê corridas novas do Health Connect e grava no Supabase. Pula as que já existem e as que são a mesma
 * corrida de outra fonte (a da Garmin, com o .FIT completo, tem prioridade). Devolve quantas entraram.
 */
export function syncHealthConnect(opts: { force?: boolean } = {}): Promise<number> {
  if (running) return running;
  if (!opts.force && Date.now() - lastRun < 60_000) return Promise.resolve(0);
  running = doSync()
    .catch((e) => {
      console.warn('syncHealthConnect falhou', e);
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
  const mod = hc();
  if (!mod || !(await isHealthConnectConnected())) return 0;
  if ((await sdkStatus()) !== 3) return 0;
  const syncKey = await userKey('lastSync');
  if (!syncKey) return 0;
  const last = Number(await AsyncStorage.getItem(syncKey)) || 0;
  const now = Date.now();
  const since = last ? last - OVERLAP_DAYS * 86400_000 : now - HISTORY_DAYS * 86400_000;

  const sessions = (await readAll(mod, 'ExerciseSession', new Date(since).toISOString(), new Date(now).toISOString()))
    .filter((s) => s.exerciseType === RUNNING || s.exerciseType === RUNNING_TREADMILL)
    .filter((s) => s.metadata?.id);
  if (!sessions.length) {
    await AsyncStorage.setItem(syncKey, String(now));
    return 0;
  }

  // Tudo o que já está no Gryt nesse período, inclusive excluídas (para não voltarem pelo Health Connect).
  const { data: existing, error } = await supabase
    .from('activities')
    .select('source, source_id, start_time')
    .gte('start_time', new Date(since - SAME_RUN_WINDOW_MS).toISOString());
  if (error) throw error;
  const known = new Set((existing ?? []).filter((a) => a.source === 'health_connect').map((a) => a.source_id));
  const others = (existing ?? []).filter((a) => a.source !== 'health_connect').map((a) => ms(a.start_time));

  // O mesmo treino pode chegar de dois apps (ex.: Samsung Health e Strava): fica o primeiro.
  const fresh: typeof sessions = [];
  for (const s of sessions) {
    const t = ms(s.startTime);
    if (known.has(s.metadata.id)) continue;
    if (others.some((o) => Math.abs(o - t) <= SAME_RUN_WINDOW_MS)) continue;
    if (fresh.some((f) => Math.abs(ms(f.startTime) - t) <= SAME_RUN_WINDOW_MS)) continue;
    fresh.push(s);
  }

  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return 0;

  let inserted = 0;
  let syncedUntil = now;
  for (let i = 0; i < fresh.length; i += 5) {
    const chunk = fresh.slice(i, i + 5);
    let batch: HkRun[];
    try {
      batch = await Promise.all(chunk.map((s) => readRun(mod, s)));
    } catch (e) {
      // Limite de leituras do Health Connect: continua na próxima abertura a partir daqui.
      console.warn('Health Connect: parou no meio', e);
      syncedUntil = ms(chunk[0].startTime) + OVERLAP_DAYS * 86400_000 - 60_000;
      break;
    }
    const rows = batch
      .map((r) => toActivityRow(r, 'health_connect'))
      .filter((r) => (r.distance_m ?? 0) > 0 || (r.duration_s ?? 0) >= 60)
      .map((r) => ({ ...r, user_id: userId }));
    if (!rows.length) continue;
    const { error: upErr } = await supabase
      .from('activities')
      .upsert(rows, { onConflict: 'source,source_id', ignoreDuplicates: true });
    if (upErr) throw upErr;
    inserted += rows.length;
  }
  await AsyncStorage.setItem(syncKey, String(syncedUntil));
  return inserted;
}
