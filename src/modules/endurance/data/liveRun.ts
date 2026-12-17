import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as Device from 'expo-device';
import { supabase } from '../../../core/supabase';
import {
  addFix,
  addHr,
  finish,
  newRun,
  pause as pauseRun,
  resume as resumeRun,
  skipStep as skipRunStep,
  tick,
  type RunEvent,
  type RunState,
  type RunStep,
} from '../domain/run';
import { computeBestEfforts, type TrackPoint } from '../domain/bestEfforts';
import { simplifyRoute } from '../domain/healthkitRun';
import { announce, announceStart, stopVoice } from './runVoice';
import { endRunBanner, syncRunBanner } from './runBanner';
import { onHeartRate } from './hrStrap';
import { track } from '../../../core/analytics';

// Treino em andamento pelo celular: GPS (também com a tela bloqueada), estado salvo no aparelho,
// voz e banner. No fim vira uma linha de activities (source 'phone'), igual às do relógio.

export const RUN_TASK = 'gryt-run-location';
const KEY = 'gryt.run.active';
const PENDING_KEY = 'gryt.run.pending';

let state: RunState | null = null;
let loaded = false;
const listeners = new Set<(s: RunState | null) => void>();

function emit() {
  const snap = state ? { ...state } : null;
  listeners.forEach((l) => l(snap));
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function persist(now = false) {
  const write = () => {
    saveTimer = null;
    (state ? AsyncStorage.setItem(KEY, JSON.stringify(state)) : AsyncStorage.removeItem(KEY)).catch(() => {});
  };
  if (now) {
    if (saveTimer) clearTimeout(saveTimer);
    write();
  } else if (!saveTimer) saveTimer = setTimeout(write, 5000);
}

function handle(events: RunEvent[]) {
  if (!state) return;
  for (const e of events) announce(state, e);
  syncRunBanner(state);
  emit();
  persist(events.some((e) => e.type === 'step' || e.type === 'finish' || e.type === 'pause' || e.type === 'resume'));
}

// GPS chega aqui também com o app em segundo plano (tela bloqueada).
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(RUN_TASK, async ({ data, error }) => {
  if (error || !data) return;
  if (!state) await load();
  if (!state) return;
  const events: RunEvent[] = [];
  for (const l of data.locations) {
    events.push(
      ...addFix(state, {
        t: l.timestamp,
        lat: l.coords.latitude,
        lon: l.coords.longitude,
        // Altitude 0 ou ausente é falta de leitura, não o nível do mar.
        alt: l.coords.altitude ? l.coords.altitude : null,
        acc: l.coords.accuracy ?? null,
        speed: l.coords.speed ?? null,
      }),
    );
  }
  handle(events);
});

onHeartRate((bpm) => {
  if (!state) return;
  addHr(state, Date.now(), bpm);
});

// Relógio de 1 s (tempo da etapa, bipes, troca por tempo) enquanto o app está aberto.
// Com a tela bloqueada, o GPS chega a cada segundo e faz o mesmo papel.
let clock: ReturnType<typeof setInterval> | null = null;
function startClock() {
  if (clock) return;
  clock = setInterval(() => {
    if (!state) return;
    handle(tick(state, Date.now()));
  }, 1000);
}
function stopClock() {
  if (clock) clearInterval(clock);
  clock = null;
}

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw && !state) {
      state = JSON.parse(raw) as RunState;
      emit();
      startClock();
    }
  } catch {
    // estado corrompido: ignora
  }
}
void load();

AppState.addEventListener('change', (s) => {
  if (s === 'active' && state) {
    handle(tick(state, Date.now()));
    // App fechado pelo sistema durante o treino: o GPS para. Ao voltar, retoma.
    void ensureLocation();
  }
});

export function getRun(): RunState | null {
  return state;
}

export function useRun(): RunState | null {
  const [s, setS] = useState<RunState | null>(state);
  useEffect(() => {
    listeners.add(setS);
    setS(state ? { ...state } : null);
    void load();
    return () => {
      listeners.delete(setS);
    };
  }, []);
  return s;
}

/** GPS: pede permissão e diz se está pronto (para a folha de início). */
export async function requestGps(): Promise<boolean> {
  const fg = await Location.requestForegroundPermissionsAsync();
  return fg.granted;
}

/** Primeira posição com precisão boa; resolve false se não achar em `ms`. */
export function watchGpsReady(cb: (ready: boolean) => void): () => void {
  let sub: Location.LocationSubscription | null = null;
  let stopped = false;
  // Android: sem o diálogo de "Precisão de localização" do Google; o GPS do aparelho basta.
  Location.watchPositionAsync(
    { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0, mayShowUserSettingsDialog: false },
    (l) =>
    cb((l.coords.accuracy ?? 999) <= 25),
  )
    .then((s) => {
      if (stopped) s.remove();
      else sub = s;
    })
    .catch(() => cb(false));
  return () => {
    stopped = true;
    sub?.remove();
  };
}

async function ensureLocation(): Promise<boolean> {
  if (!state) return false;
  try {
    if (await Location.hasStartedLocationUpdatesAsync(RUN_TASK)) return true;
    await Location.startLocationUpdatesAsync(RUN_TASK, {
      accuracy: Location.Accuracy.BestForNavigation,
      timeInterval: 1000,
      distanceInterval: 0,
      activityType: Location.ActivityType.Fitness,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: state.workoutName,
        notificationBody: state.steps[0]?.name ?? '',
        notificationColor: '#3DFF5C',
        killServiceOnDestroy: false,
      },
    });
    return true;
  } catch (e) {
    console.warn('ensureLocation', e);
    return false;
  }
}

export async function startRun(p: {
  workoutName: string;
  plannedId: string | null;
  steps: RunStep[];
  autoPause: boolean;
  voice: boolean;
}): Promise<boolean> {
  const now = Date.now();
  state = newRun({ id: `phone-${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, now, ...p });
  emit();
  persist(true);
  if (!(await ensureLocation())) {
    state = null;
    emit();
    persist(true);
    return false;
  }
  startClock();
  announceStart(state);
  syncRunBanner(state);
  track('run_start', { steps: p.steps.length, planned: !!p.plannedId });
  return true;
}

export function pauseCurrent() {
  if (!state) return;
  pauseRun(state, Date.now());
  handle([]);
  persist(true);
}

export function resumeCurrent() {
  if (!state) return;
  resumeRun(state, Date.now());
  handle([]);
  persist(true);
}

export function skipCurrent() {
  if (!state) return;
  handle(skipRunStep(state, Date.now()));
}

export function setVoice(on: boolean) {
  if (!state) return;
  state.voice = on;
  if (!on) stopVoice();
  handle([]);
}

async function stopEverything() {
  stopClock();
  stopVoice();
  endRunBanner();
  try {
    if (await Location.hasStartedLocationUpdatesAsync(RUN_TASK)) await Location.stopLocationUpdatesAsync(RUN_TASK);
  } catch {
    // já parado
  }
}

/** Descarta sem salvar. */
export async function discardRun() {
  await stopEverything();
  track('run_discard', {});
  state = null;
  emit();
  persist(true);
}

/** Linha da tabela activities. */
export function toActivityRow(s: RunState) {
  const hrs = s.hr.map((h) => h.v);
  const avgHr = hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : null;
  const gain = s.laps.reduce((a, l) => a + (l.elevation_gain_m ?? 0), 0);
  const pts: TrackPoint[] = [{ t: 0, d: 0 }];
  // Distância acumulada ao longo do tempo (sem pausas): refaz a partir do trajeto.
  let acc = 0;
  let moving = 0;
  for (let i = 1; i < s.route.length; i++) {
    const a = s.route[i - 1];
    const b = s.route[i];
    const dt = (b.t - a.t) / 1000;
    if (dt > 10) continue;
    const dLat = ((b.lat - a.lat) * Math.PI) / 180;
    const dLon = ((b.lon - a.lon) * Math.PI) / 180;
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    acc += 2 * 6371000 * Math.asin(Math.sqrt(h));
    moving += dt;
    pts.push({ t: moving, d: acc });
  }
  return {
    source: 'phone',
    source_id: s.id,
    sport: 'running',
    name: s.workoutName,
    start_time: new Date(s.startedAt).toISOString(),
    utc_offset_s: -new Date(s.startedAt).getTimezoneOffset() * 60,
    // Como o relógio: tempo do cronômetro, sem as pausas (o pace médio fecha com ele).
    duration_s: Math.round(s.movingS),
    moving_duration_s: Math.round(s.movingS),
    distance_m: Math.round(s.distM * 10) / 10,
    avg_speed_mps: s.movingS > 0 ? Math.round((s.distM / s.movingS) * 1000) / 1000 : null,
    max_speed_mps: null,
    avg_hr: avgHr,
    max_hr: hrs.length ? Math.max(...hrs) : null,
    elevation_gain_m: s.route.some((p) => p.alt !== null) ? Math.round(gain * 10) / 10 : null,
    elevation_loss_m: null,
    calories: null,
    avg_cadence_spm: null,
    device_name: Device.modelName ?? (Platform.OS === 'ios' ? 'iPhone' : 'Celular'),
    laps: s.laps,
    route: simplifyRoute(s.route),
    best_efforts: computeBestEfforts(pts, 'samples'),
    raw_summary: { planned_id: s.plannedId, workout: s.workoutName },
  };
}

type Row = ReturnType<typeof toActivityRow>;

async function insertRow(row: Row): Promise<string | null> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data, error } = await supabase
    .from('activities')
    .insert({ ...row, user_id: u.user.id })
    .select('id')
    .single();
  if (error?.code === '23505') {
    // Já subiu antes (tentativa repetida): devolve a existente.
    const { data: old } = await supabase.from('activities').select('id').eq('source', 'phone').eq('source_id', row.source_id).single();
    return (old?.id as string) ?? null;
  }
  if (error) throw error;
  return data.id as string;
}

/** Corridas que não subiram (sem internet no fim): tenta de novo ao abrir o app. */
export async function flushPendingRuns() {
  const raw = await AsyncStorage.getItem(PENDING_KEY).catch(() => null);
  if (!raw) return;
  const rows = JSON.parse(raw) as Row[];
  const left: Row[] = [];
  for (const r of rows) {
    try {
      await insertRow(r);
    } catch {
      left.push(r);
    }
  }
  await (left.length ? AsyncStorage.setItem(PENDING_KEY, JSON.stringify(left)) : AsyncStorage.removeItem(PENDING_KEY));
}

/** Encerra e salva. Retorna o id da atividade (null se ficou para depois, sem internet). */
export async function finishRun(): Promise<{ id: string | null }> {
  if (!state) return { id: null };
  finish(state, Date.now());
  await stopEverything();
  const row = toActivityRow(state);
  track('run_finish', { distance_m: row.distance_m, laps: state.laps.length, steps: state.steps.length });
  let id: string | null = null;
  try {
    id = await insertRow(row);
  } catch (e) {
    console.warn('finishRun', e);
    const raw = await AsyncStorage.getItem(PENDING_KEY).catch(() => null);
    const rows = raw ? (JSON.parse(raw) as Row[]) : [];
    rows.push(row);
    await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(rows)).catch(() => {});
  }
  state = null;
  emit();
  persist(true);
  return { id };
}
