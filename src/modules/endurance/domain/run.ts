import {
  DEFAULT_STEP_NAME,
  inferKinds,
  isRepeat,
  resolveTarget,
  type Context,
  type ResolvedTarget,
  type StepDuration,
  type WorkoutBlock,
} from './workout';

// Treino executado pelo celular: etapas em ordem, GPS, FC da cinta, pausa automática e o que falar.
// Tudo puro e serializável: o estado é salvo a cada amostra para sobreviver ao app ser fechado.

export type RunStep = {
  name: string;
  /** "TIRO 3 DE 6" dentro de repetição; senão o nome em maiúsculas. */
  label: string;
  /** Nome curto da etapa na frase ("Tiro 3 de 6"). */
  spoken: string;
  duration: StepDuration;
  target: ResolvedTarget | null;
};

export type GeoFix = { t: number; lat: number; lon: number; alt: number | null; acc: number | null; speed: number | null };

export type RunLap = {
  index: number;
  start_time: string;
  duration_s: number;
  distance_m: number;
  avg_speed_mps: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  elevation_gain_m: number | null;
};

export type RunState = {
  id: string;
  workoutName: string;
  plannedId: string | null;
  steps: RunStep[];
  startedAt: number;
  /** running: rodando; paused: botão Pausar; auto: parado (pausa automática); done: salvo/encerrado. */
  status: 'running' | 'paused' | 'auto';
  autoPause: boolean;
  voice: boolean;
  /** Etapa atual. Igual a steps.length quando todas acabaram (continua gravando até Finalizar). */
  stepIdx: number;
  stepStartS: number;
  stepStartM: number;
  stepStartT: number;
  /** Tempo em movimento (sem pausas), em segundos, e distância, em metros. */
  movingS: number;
  distM: number;
  lastT: number;
  lastFix: GeoFix | null;
  /** Pontos aceitos (trajeto e elevação). */
  route: { t: number; lat: number; lon: number; alt: number | null }[];
  /** [ms, metros acumulados] recentes, para o pace atual. */
  recent: [number, number][];
  hr: { t: number; v: number }[];
  pauses: { start: number; end: number }[];
  laps: RunLap[];
  stillSince: number | null;
  movingSince: number | null;
  offSince: number | null;
  offWarned: boolean;
  nextKm: number;
  kmStartS: number;
};

export type RunEvent =
  | { type: 'step'; from: number; to: number; tookS: number }
  | { type: 'finish' }
  | { type: 'km'; km: number; paceS: number }
  | { type: 'off'; dir: 'up' | 'down' }
  | { type: 'beep'; n: number }
  | { type: 'pause' }
  | { type: 'resume' };

/** Etapas na ordem de execução, com rótulos e alvos em valores absolutos. */

export function planSteps(blocks: WorkoutBlock[], ctx: Context): RunStep[] {
  const out: RunStep[] = [];
  // Recuperação sem nome próprio ("Corrida") vira "Recuperação", para não se confundir com o tiro da mesma repetição.
  const kinds = inferKinds(blocks, ctx);
  for (const b of blocks) {
    const group = isRepeat(b) ? b.steps : [b];
    const count = isRepeat(b) ? b.count : 1;
    for (let i = 0; i < count; i++) {
      for (const s of group) {
        const own = s.name.trim();
        const name = own && own !== DEFAULT_STEP_NAME ? own : count > 1 && kinds[s.id] === 'recovery' ? 'Recuperação' : DEFAULT_STEP_NAME;
        const rep = count > 1 ? ` ${i + 1} DE ${count}` : '';
        out.push({
          name,
          label: `${name.toUpperCase()}${rep}`,
          spoken: count > 1 ? `${name} ${i + 1} de ${count}` : name,
          duration: s.duration,
          target: resolveTarget(s.target, ctx),
        });
      }
    }
  }
  return out;
}

export function newRun(p: {
  id: string;
  workoutName: string;
  plannedId: string | null;
  steps: RunStep[];
  autoPause: boolean;
  voice: boolean;
  now: number;
}): RunState {
  return {
    ...p,
    startedAt: p.now,
    status: 'running',
    stepIdx: 0,
    stepStartS: 0,
    stepStartM: 0,
    stepStartT: p.now,
    movingS: 0,
    distM: 0,
    lastT: p.now,
    lastFix: null,
    route: [],
    recent: [[p.now, 0]],
    hr: [],
    pauses: [],
    laps: [],
    stillSince: null,
    movingSince: null,
    offSince: null,
    offWarned: false,
    nextKm: 1000,
    kmStartS: 0,
  };
}

// ---------- Limites do GPS e da pausa automática ----------

/** Fixes com erro maior que isso são ignorados. */
const MAX_ACC_M = 30;
/** Velocidade impossível para corrida (salto do GPS). */
const MAX_SPEED_MPS = 12;
/** Abaixo disso por STILL_S segundos: pausa automática. */
const STILL_MPS = 0.6;
const STILL_S = 6;
/** Acima disso por MOVE_S segundos: volta da pausa automática. */
const MOVE_MPS = 1.2;
const MOVE_S = 2;
/** Fora do alvo por este tempo seguido: aviso por voz (uma vez, até voltar ao alvo). */
const OFF_S = 15;
/** Começo da etapa sem aviso de alvo (tempo de acelerar ou desacelerar). */
const GRACE_S = 20;

const rad = (d: number) => (d * Math.PI) / 180;
export function haversineM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371000;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const running = (s: RunState) => s.status === 'running';

// ---------- Leituras da etapa ----------

export const stepElapsedS = (s: RunState) => s.movingS - s.stepStartS;
export const stepElapsedM = (s: RunState) => s.distM - s.stepStartM;
export const allDone = (s: RunState) => s.stepIdx >= s.steps.length;
export const currentStep = (s: RunState): RunStep | null => s.steps[s.stepIdx] ?? null;

/** O que falta da etapa: segundos, metros, ou null (etapa por volta: termina no botão). */
export function remaining(s: RunState): { kind: 'time'; s: number } | { kind: 'distance'; m: number } | null {
  const st = currentStep(s);
  if (!st) return null;
  if (st.duration.type === 'time') return { kind: 'time', s: Math.max(0, st.duration.seconds - stepElapsedS(s)) };
  if (st.duration.type === 'distance') return { kind: 'distance', m: Math.max(0, st.duration.meters - stepElapsedM(s)) };
  return null;
}

/** 0..1 da etapa atual (etapa por volta: 0). */
export function stepProgress(s: RunState): number {
  const st = currentStep(s);
  if (!st) return 1;
  if (st.duration.type === 'time') return Math.min(1, stepElapsedS(s) / Math.max(1, st.duration.seconds));
  if (st.duration.type === 'distance') return Math.min(1, stepElapsedM(s) / Math.max(1, st.duration.meters));
  return 0;
}

/** Pace atual (s/km) nos últimos ~15 s; null parado ou sem GPS. */
export function currentPace(s: RunState): number | null {
  if (!running(s) || s.recent.length < 2) return null;
  const [t0, d0] = s.recent[0];
  const [t1, d1] = s.recent[s.recent.length - 1];
  const dd = d1 - d0;
  if (dd < 15 || t1 - t0 < 4000) return null;
  const pace = ((t1 - t0) / 1000 / dd) * 1000;
  return pace > 1800 ? null : pace;
}

export function currentHr(s: RunState, now: number): number | null {
  const last = s.hr[s.hr.length - 1];
  return last && now - last.t < 10000 ? last.v : null;
}

/** Pace médio da etapa atual (s/km). */
export function stepAvgPace(s: RunState): number | null {
  const m = stepElapsedM(s);
  return m >= 20 ? (stepElapsedS(s) / m) * 1000 : null;
}

export function avgPace(s: RunState): number | null {
  return s.distM >= 50 ? (s.movingS / s.distM) * 1000 : null;
}

/** Dentro do alvo (ok), devagar/FC baixa (up) ou rápido/FC alta (down); null sem alvo ou sem leitura. */
export function targetStatus(s: RunState, now: number): 'ok' | 'up' | 'down' | null {
  const t = currentStep(s)?.target;
  if (!t || !running(s)) return null;
  if (t.kind === 'pace') {
    const p = currentPace(s);
    if (p === null) return null;
    return p > t.slow ? 'up' : p < t.fast ? 'down' : 'ok';
  }
  const hr = currentHr(s, now);
  if (hr === null) return null;
  return hr > t.high ? 'down' : hr < t.low ? 'up' : 'ok';
}

// ---------- Avanço ----------

function hrStats(s: RunState, a: number, b: number) {
  const vs = s.hr.filter((h) => h.t >= a && h.t < b).map((h) => h.v);
  if (!vs.length) return { avg: null, max: null };
  return { avg: Math.round(vs.reduce((x, y) => x + y, 0) / vs.length), max: Math.max(...vs) };
}

function elevationGain(s: RunState, a: number, b: number): number | null {
  const alts = s.route.filter((p) => p.t >= a && p.t < b && p.alt !== null).map((p) => p.alt as number);
  if (alts.length < 2) return null;
  let gain = 0;
  let ref = alts[0];
  for (const v of alts) {
    if (v > ref + 2) {
      gain += v - ref;
      ref = v;
    } else if (v < ref - 2) ref = v;
  }
  return Math.round(gain * 10) / 10;
}

/** Fecha a etapa atual como volta (lap) e passa para a próxima. */
function closeStep(s: RunState, now: number, events: RunEvent[]) {
  const dur = stepElapsedS(s);
  const dist = stepElapsedM(s);
  const hr = hrStats(s, s.stepStartT, now);
  s.laps.push({
    index: s.laps.length + 1,
    start_time: new Date(s.stepStartT).toISOString(),
    duration_s: Math.max(1, Math.round(dur)),
    distance_m: Math.round(dist * 10) / 10,
    avg_speed_mps: dur > 0 && dist > 0 ? Math.round((dist / dur) * 1000) / 1000 : null,
    avg_hr: hr.avg,
    max_hr: hr.max,
    elevation_gain_m: elevationGain(s, s.stepStartT, now),
  });
  const from = s.stepIdx;
  s.stepIdx += 1;
  s.stepStartS = s.movingS;
  s.stepStartM = s.distM;
  s.stepStartT = now;
  s.offSince = null;
  s.offWarned = false;
  events.push(allDone(s) ? { type: 'finish' } : { type: 'step', from, to: s.stepIdx, tookS: dur });
}

/** Tempo passa: soma o tempo em movimento, troca de etapa e emite bipes/avisos. */
export function tick(s: RunState, now: number): RunEvent[] {
  const events: RunEvent[] = [];
  const dt = Math.max(0, (now - s.lastT) / 1000);
  s.lastT = now;
  if (!running(s)) return events;
  const before = s.movingS;
  s.movingS += Math.min(dt, 5);
  const st = currentStep(s);
  if (st?.duration.type === 'time') {
    const left = st.duration.seconds - stepElapsedS(s);
    const leftBefore = st.duration.seconds - (before - s.stepStartS);
    for (const n of [3, 2, 1]) if (leftBefore > n && left <= n && left > 0) events.push({ type: 'beep', n });
    if (left <= 0) closeStep(s, now, events);
  }
  // Aviso de alvo: fora por OFF_S seguidos, depois da carência do começo da etapa.
  const status = targetStatus(s, now);
  if (status === 'up' || status === 'down') {
    if (stepElapsedS(s) < GRACE_S) s.offSince = null;
    else if (s.offSince === null) s.offSince = now;
    else if (!s.offWarned && now - s.offSince >= OFF_S * 1000) {
      s.offWarned = true;
      events.push({ type: 'off', dir: status });
    }
  } else if (status === 'ok') {
    s.offSince = null;
    s.offWarned = false;
  }
  return events;
}

/** Nova posição do GPS. */
export function addFix(s: RunState, f: GeoFix): RunEvent[] {
  const events = tick(s, f.t);
  if (f.acc !== null && f.acc > MAX_ACC_M) return events;
  const prev = s.lastFix;
  if (prev && f.t <= prev.t) return events;
  const d = prev ? haversineM(prev, f) : 0;
  const dtS = prev ? (f.t - prev.t) / 1000 : 0;
  // Velocidade medida pelo GPS (parado o ruído do sinal não vira movimento); sem medida, a do deslocamento.
  const speed = f.speed !== null && f.speed >= 0 ? f.speed : dtS > 0 ? d / dtS : 0;
  if (prev && dtS > 0 && d / dtS > MAX_SPEED_MPS) return events;
  s.lastFix = f;

  // Pausa automática
  if (s.autoPause && s.status !== 'paused') {
    if (speed < STILL_MPS) {
      s.movingSince = null;
      s.stillSince ??= f.t;
      if (s.status === 'running' && f.t - s.stillSince >= STILL_S * 1000) {
        s.status = 'auto';
        s.pauses.push({ start: s.stillSince, end: s.stillSince });
        // O tempo parado antes de detectar a pausa não conta.
        s.movingS = Math.max(s.stepStartS, s.movingS - STILL_S);
        s.recent = [];
        events.push({ type: 'pause' });
      }
    } else {
      s.stillSince = null;
      if (s.status === 'auto' && speed >= MOVE_MPS) {
        s.movingSince ??= f.t;
        if (f.t - s.movingSince >= MOVE_S * 1000) {
          s.status = 'running';
          const p = s.pauses[s.pauses.length - 1];
          if (p) p.end = f.t;
          s.lastT = f.t;
          events.push({ type: 'resume' });
        }
      }
    }
  }

  if (!running(s)) return events;
  s.route.push({ t: f.t, lat: f.lat, lon: f.lon, alt: f.alt });
  if (prev && speed >= STILL_MPS) s.distM += d;
  s.recent.push([f.t, s.distM]);
  while (s.recent.length > 2 && f.t - s.recent[0][0] > 15000) s.recent.shift();

  // Etapa por distância
  const st = currentStep(s);
  if (st?.duration.type === 'distance' && stepElapsedM(s) >= st.duration.meters) closeStep(s, f.t, events);

  // Quilômetro
  if (s.distM >= s.nextKm) {
    const km = Math.round(s.nextKm / 1000);
    events.push({ type: 'km', km, paceS: s.movingS - s.kmStartS });
    s.kmStartS = s.movingS;
    s.nextKm += 1000;
  }
  return events;
}

export function addHr(s: RunState, t: number, v: number) {
  if (v < 30 || v > 240) return;
  s.hr.push({ t, v });
}

/** Botão Pular etapa / Próxima etapa. */
export function skipStep(s: RunState, now: number): RunEvent[] {
  const events = tick(s, now);
  if (!allDone(s)) closeStep(s, now, events);
  return events;
}

export function pause(s: RunState, now: number) {
  tick(s, now);
  if (s.status === 'paused') return;
  if (s.status === 'running') s.pauses.push({ start: now, end: now });
  s.status = 'paused';
  s.recent = [];
}

export function resume(s: RunState, now: number) {
  if (s.status === 'running') return;
  const p = s.pauses[s.pauses.length - 1];
  if (p) p.end = now;
  s.status = 'running';
  s.stillSince = null;
  s.movingSince = null;
  s.lastT = now;
}

/** Fecha a etapa em andamento (se teve algo) antes de salvar. */
export function finish(s: RunState, now: number) {
  tick(s, now);
  const p = s.pauses[s.pauses.length - 1];
  if (s.status !== 'running' && p) p.end = now;
  if (!allDone(s) && (stepElapsedS(s) >= 1 || stepElapsedM(s) >= 1)) closeStep(s, now, []);
}
