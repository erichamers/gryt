import { Platform } from 'react-native';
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
    for (const p of upcoming) {
      try {
        const w = toAppleWorkout(toExport({ ...p.workout, id: p.id }, ctx), p.day);
        await mod.schedule(JSON.stringify(w));
      } catch (e) {
        // Treino com alvo em % sem limiar no Perfil: a Garmin já avisa o usuário; aqui só pula.
        if (!(e instanceof MissingProfileError)) throw e;
      }
    }
    if (__DEV__) console.log('WorkoutKit agendados', await mod.scheduledIds());
  } catch (e) {
    console.warn('syncPlannedToAppleWatch falhou', e);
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
