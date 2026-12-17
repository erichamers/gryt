import { Platform } from 'react-native';
import { track } from '../../../core/analytics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { todayKey, type DayKey } from '../domain/calendar';
import { toAppleWorkout } from '../domain/appleWorkout';
import { MissingProfileError, toExport } from '../domain/garminExport';
import type { Workout } from '../domain/workout';
import { fetchAthleteProfile } from './athleteProfile';
import type { GrytWorkoutKit } from '../../../../modules/gryt-workoutkit';

// Treinos agendados vão sozinhos para o app Treino do Apple Watch (WorkoutKit), como na Garmin.
// Agendar ou editar envia de novo (substitui); excluir tira. Dias passados não vão.
// O módulo nativo é opcional: sem ele (build antiga, Android, iOS < 17) nada acontece.

let wkCache: GrytWorkoutKit | null | undefined;
function wk(): GrytWorkoutKit | null {
  if (wkCache !== undefined) return wkCache;
  wkCache = null;
  if (Platform.OS !== 'ios') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('../../../../modules/gryt-workoutkit').default as GrytWorkoutKit | null;
    if (mod?.isSupported()) wkCache = mod;
  } catch (e) {
    console.warn('WorkoutKit indisponível', e);
  }
  return wkCache;
}

/** O WorkoutKit guarda no máximo 15 treinos agendados por app. */
const MAX_SCHEDULED = 15;

export function isWorkoutKitAvailable(): boolean {
  return wk() !== null;
}

export async function canSendToAppleWatch(): Promise<boolean> {
  const mod = wk();
  return mod ? (await mod.authorizationState()) === 'authorized' : false;
}

/** Pede a permissão para agendar treinos no relógio (uma vez). */
export async function requestAppleWatchWorkouts(): Promise<boolean> {
  const mod = wk();
  if (!mod) return false;
  const state = await mod.authorizationState();
  if (state === 'authorized') return true;
  if (state !== 'notDetermined') return false;
  return (await mod.requestAuthorization()) === 'authorized';
}

export async function syncPlannedToAppleWatch(items: { id: string; day: DayKey; workout: Workout }[]): Promise<void> {
  const mod = wk();
  if (!mod) return;
  const today = todayKey();
  const upcoming = items
    .filter((p) => p.day >= today)
    .sort((a, b) => a.day.localeCompare(b.day))
    .slice(0, MAX_SCHEDULED);
  if (!upcoming.length) return;
  try {
    if ((await mod.authorizationState()) !== 'authorized') return;
    const ctx = await fetchAthleteProfile();
    let sent = 0;
    let missingProfile = 0;
    for (const p of upcoming) {
      try {
        const w = toAppleWorkout(toExport({ ...p.workout, id: p.id }, ctx), p.day);
        await mod.schedule(JSON.stringify(w));
        sent++;
      } catch (e) {
        // Treino com alvo em % sem limiar no Perfil: a Garmin já avisa o usuário; aqui só pula.
        if (!(e instanceof MissingProfileError)) throw e;
        missingProfile++;
      }
    }
    track('watch_send', { target: 'apple', sent, missingProfile });
    if (__DEV__) console.log('WorkoutKit agendados', await mod.scheduledIds());
  } catch (e) {
    console.warn('syncPlannedToAppleWatch falhou', e);
    track('watch_send', { target: 'apple', error: true });
  }
}

export async function removePlannedFromAppleWatch(id: string): Promise<void> {
  try {
    await wk()?.remove(id);
  } catch (e) {
    console.warn('removePlannedFromAppleWatch falhou', e);
  }
}

export async function removeAllFromAppleWatch(): Promise<void> {
  try {
    await wk()?.removeAll();
  } catch (e) {
    console.warn('removeAllFromAppleWatch falhou', e);
  }
}

const COACH_SYNC_KEY = 'gryt:applewatch-coach-synced';

/**
 * Treinos que o treinador agendou (ou mudou) desde a última vez vão para o Apple Watch quando o aluno abre o app:
 * o envio ao relógio só acontece no iPhone do aluno.
 */
export async function syncCoachPlannedToAppleWatch(
  items: { id: string; day: DayKey; workout: Workout; coachId: string | null }[],
): Promise<void> {
  if (!wk()) return;
  const today = todayKey();
  const coach = items.filter((p) => p.coachId && p.day >= today);
  if (!coach.length) return;
  try {
    if ((await wk()!.authorizationState()) !== 'authorized') return;
    const raw = await AsyncStorage.getItem(COACH_SYNC_KEY);
    const synced: Record<string, string> = raw ? JSON.parse(raw) : {};
    const pending = coach.filter((p) => synced[p.id] !== p.workout.updatedAt);
    if (!pending.length) return;
    await syncPlannedToAppleWatch(pending);
    for (const p of pending) synced[p.id] = p.workout.updatedAt ?? '';
    // Só guarda os que ainda vêm pela frente.
    const keep: Record<string, string> = {};
    for (const p of coach) if (synced[p.id] !== undefined) keep[p.id] = synced[p.id];
    await AsyncStorage.setItem(COACH_SYNC_KEY, JSON.stringify(keep));
  } catch (e) {
    console.warn('syncCoachPlannedToAppleWatch falhou', e);
  }
}
