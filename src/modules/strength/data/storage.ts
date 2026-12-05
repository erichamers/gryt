import { syncToSupabase } from '../lib/sync';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { WorkoutSession, WorkoutExercise, UserRoutine } from '../types';
import { ROUTINES } from './routines';

const SESSIONS_KEY = 'gryt_sessions';
const ACTIVE_WORKOUT_KEY = 'gryt_active_workout';
const USER_ROUTINES_KEY = 'gryt_user_routines';
const SEED_KEY = 'gryt_seeded_v1';

export async function saveSession(session: WorkoutSession): Promise<void> {
  try {
    const existing = await getSessions();
    const updated = [session, ...existing];
    await AsyncStorage.setItem(SESSIONS_KEY, JSON.stringify(updated));
    syncToSupabase().catch(console.error);
  } catch (e) {
    console.error('Erro ao salvar sessão:', e);
  }
}

export async function getSessions(): Promise<WorkoutSession[]> {
  try {
    const data = await AsyncStorage.getItem(SESSIONS_KEY);
    return data ? JSON.parse(data) : [];
  } catch (e) {
    console.error('Erro ao buscar sessões:', e);
    return [];
  }
}

export async function getLastSession(
  routineId: string
): Promise<WorkoutSession | null> {
  try {
    const sessions = await getSessions();
    return sessions.find((s) => s.routineId === routineId) ?? null;
  } catch (e) {
    return null;
  }
}

export async function deleteSession(sessionId: string): Promise<void> {
  try {
    const sessions = await getSessions();
    const updated = sessions.filter((s) => s.id !== sessionId);
    await AsyncStorage.setItem(SESSIONS_KEY, JSON.stringify(updated));
    const { supabase } = await import('../../../core/supabase');
    await supabase.from('sessions').delete().eq('id', sessionId);
  } catch (e) {
    console.error('Erro ao deletar sessão:', e);
  }
}

export async function updateSession(session: WorkoutSession): Promise<void> {
  try {
    const sessions = await getSessions();
    const updated = sessions.map((s) => (s.id === session.id ? session : s));
    await AsyncStorage.setItem(SESSIONS_KEY, JSON.stringify(updated));
    syncToSupabase().catch(console.error);
  } catch (e) {
    console.error('Erro ao atualizar sessão:', e);
  }
}

export type ActiveWorkout = {
  routineId: string;
  startTime: number;
  exercises: WorkoutExercise[];
};

export async function saveActiveWorkout(workout: ActiveWorkout): Promise<void> {
  try {
    await AsyncStorage.setItem(ACTIVE_WORKOUT_KEY, JSON.stringify(workout));
  } catch (e) {
    console.error('Erro ao salvar treino ativo:', e);
  }
}

export async function getActiveWorkout(): Promise<ActiveWorkout | null> {
  try {
    const data = await AsyncStorage.getItem(ACTIVE_WORKOUT_KEY);
    return data ? JSON.parse(data) : null;
  } catch (e) {
    return null;
  }
}

export async function clearActiveWorkout(): Promise<void> {
  try {
    await AsyncStorage.removeItem(ACTIVE_WORKOUT_KEY);
  } catch (e) {
    console.error('Erro ao limpar treino ativo:', e);
  }
}

export async function getUserRoutines(): Promise<UserRoutine[]> {
  try {
    const data = await AsyncStorage.getItem(USER_ROUTINES_KEY);
    return data ? JSON.parse(data) : [];
  } catch (e) {
    console.error('Erro ao buscar rotinas:', e);
    return [];
  }
}

export async function saveUserRoutine(routine: UserRoutine): Promise<void> {
  try {
    const existing = await getUserRoutines();
    const updated = [routine, ...existing];
    await AsyncStorage.setItem(USER_ROUTINES_KEY, JSON.stringify(updated));
    syncToSupabase().catch(console.error);
  } catch (e) {
    console.error('Erro ao salvar rotina:', e);
  }
}

export async function updateUserRoutine(routine: UserRoutine): Promise<void> {
  try {
    const existing = await getUserRoutines();
    const updated = existing.map((r) => (r.id === routine.id ? routine : r));
    await AsyncStorage.setItem(USER_ROUTINES_KEY, JSON.stringify(updated));
    syncToSupabase().catch(console.error);
  } catch (e) {
    console.error('Erro ao atualizar rotina:', e);
  }
}

export async function deleteUserRoutine(routineId: string): Promise<void> {
  try {
    const existing = await getUserRoutines();
    const updated = existing.filter((r) => r.id !== routineId);
    await AsyncStorage.setItem(USER_ROUTINES_KEY, JSON.stringify(updated));
    const { supabase } = await import('../../../core/supabase');
    await supabase.from('routines').delete().eq('id', routineId);
  } catch (e) {
    console.error('Erro ao deletar rotina:', e);
  }
}

// ── PMC (Performance Management Chart) ──────────────────────────────────────
// Baseado no modelo EWMA (exponentially weighted moving average) de Andrew Coggan.
// Carga diária = sRPE × duração em minutos (substitui TSS).
// ATL (fadiga): constante de tempo 7 dias
// CTL (fitness): constante de tempo 42 dias
// TSB (forma): CTL - ATL
// Quanto maior o TSB, mais descansado. Quanto menor (mais negativo), mais fatigado.

export type PMCMetrics = {
  atl: number;   // Acute Training Load — fadiga (7 dias)
  ctl: number;   // Chronic Training Load — fitness (42 dias)
  tsb: number;   // Training Stress Balance — forma (CTL - ATL)
  hasData: boolean;
  daysOfData: number;
};

const ATL_DECAY = Math.exp(-1 / 7);   // e^(-1/7)
const CTL_DECAY = Math.exp(-1 / 42);  // e^(-1/42)
const ATL_GAIN  = 1 - ATL_DECAY;
const CTL_GAIN  = 1 - CTL_DECAY;

export async function getPMCMetrics(): Promise<PMCMetrics> {
  const sessions = await getSessions();

  if (sessions.length === 0) {
    return { atl: 0, ctl: 0, tsb: 0, hasData: false, daysOfData: 0 };
  }

  // Ordena do mais antigo pro mais recente
  const sorted = [...sessions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  // Cria um mapa de carga por dia (YYYY-MM-DD)
  const loadByDay = new Map<string, number>();
  for (const s of sorted) {
    const day = new Date(s.date).toISOString().slice(0, 10);
    const load = (s.rpe ?? 5) * (s.durationSeconds / 60);
    loadByDay.set(day, (loadByDay.get(day) ?? 0) + load);
  }

  // Itera dia a dia desde o primeiro treino até hoje aplicando EWMA
  const firstDay = new Date(sorted[0].date.slice(0, 10) + 'T00:00:00.000Z');
  const todayStr = new Date().toISOString().slice(0, 10);
  const today = new Date(todayStr + 'T00:00:00.000Z');

  let atl = 0;
  let ctl = 0;
  let daysOfData = 0;

  const current = new Date(firstDay);
  while (current <= today) {
    const key = current.toISOString().slice(0, 10);
    const load = loadByDay.get(key) ?? 0;
    if (load > 0) daysOfData++;

    atl = atl * ATL_DECAY + load * ATL_GAIN;
    ctl = ctl * CTL_DECAY + load * CTL_GAIN;

    current.setDate(current.getDate() + 1);
  }

  return {
    atl: Math.round(atl * 10) / 10,
    ctl: Math.round(ctl * 10) / 10,
    tsb: Math.round((ctl - atl) * 10) / 10,
    hasData: daysOfData > 0,
    daysOfData,
  };
}

// Diagnósticos em linguagem natural baseados no TSB e CTL
export type PMCDiagnosis = {
  fatigueStatus: string;       // estado de fadiga
  fatigueColor: string;
  trainingStatus: string;      // evolução do treinamento
  trainingColor: string;
  hasEnoughData: boolean;
};

export function getPMCDiagnosis(metrics: PMCMetrics): PMCDiagnosis {
  if (!metrics.hasData) {
    return {
      fatigueStatus: '—',
      fatigueColor: '#555555',
      trainingStatus: '—',
      trainingColor: '#555555',
      hasEnoughData: metrics.hasData,
    };
  }

  // Fadiga baseada no TSB
  let fatigueStatus: string;
  let fatigueColor: string;
  const tsb = metrics.tsb;

  if (tsb > 10) {
    fatigueStatus = 'Descansado';
    fatigueColor = '#3DFF5C';
  } else if (tsb >= -10) {
    fatigueStatus = 'Equilibrado';
    fatigueColor = '#3DFF5C';
  } else if (tsb >= -25) {
    fatigueStatus = 'Cansado';
    fatigueColor = '#FFB800';
  } else {
    fatigueStatus = 'Muito fatigado';
    fatigueColor = '#FF3B3B';
  }

  // Evolução baseada no CTL — como proxy, usamos se ATL > CTL (carregando) ou ATL < CTL (recuperando)
  let trainingStatus: string;
  let trainingColor: string;

  if (metrics.ctl < 5) {
    trainingStatus = 'Iniciando';
    trainingColor = '#555555';
  } else if (metrics.atl > metrics.ctl * 1.1) {
    trainingStatus = 'Progredindo';
    trainingColor = '#3DFF5C';
  } else if (metrics.atl < metrics.ctl * 0.7) {
    trainingStatus = 'Destreinando';
    trainingColor = '#FF3B3B';
  } else {
    trainingStatus = 'Mantendo';
    trainingColor = '#FFB800';
  }

  return {
    fatigueStatus,
    fatigueColor,
    trainingStatus,
    trainingColor,
    hasEnoughData: true,
  };
}

// Mantém getWorkloadMetrics por compatibilidade (pode remover depois)
export type WorkloadMetrics = {
  acuteLoad: number;
  chronicLoad: number;
  ratio: number;
};

export async function getWorkloadMetrics(): Promise<WorkloadMetrics> {
  const pmc = await getPMCMetrics();
  return {
    acuteLoad: Math.round(pmc.atl),
    chronicLoad: Math.round(pmc.ctl),
    ratio: pmc.ctl > 0 ? Math.round((pmc.atl / pmc.ctl) * 100) / 100 : 0,
  };
}