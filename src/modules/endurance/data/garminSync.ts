import { Alert } from 'react-native';
import { track } from '../../../core/analytics';
import { todayKey, type DayKey } from '../domain/calendar';
import { MissingProfileError, toExport } from '../domain/garminExport';
import type { Workout } from '../domain/workout';
import { fetchAthleteProfile } from './athleteProfile';
import { canSendWorkouts, fetchGarminConnection, removeWorkoutFromGarmin, sendWorkoutToGarmin } from './garmin';

// Treinos agendados vão sozinhos para o calendário da Garmin (o relógio baixa na sincronização).
// Agendar ou editar envia de novo (substitui); excluir apaga lá. Dias passados não são enviados.
// Roda em segundo plano: quem chama não espera, e só avisamos quando há algo que o usuário pode resolver.

export async function syncPlannedToGarmin(items: { id: string; day: DayKey; workout: Workout }[]): Promise<void> {
  const today = todayKey();
  const upcoming = items.filter((p) => p.day >= today);
  if (!upcoming.length) return;
  try {
    if (!canSendWorkouts(await fetchGarminConnection())) return;
    const ctx = await fetchAthleteProfile();
    for (const p of upcoming) {
      await sendWorkoutToGarmin(toExport({ ...p.workout, id: p.id }, ctx), p.day);
    }
    track('watch_send', { target: 'garmin', sent: upcoming.length });
  } catch (e) {
    console.warn('syncPlannedToGarmin falhou', e);
    track('watch_send', { target: 'garmin', error: true, missingProfile: e instanceof MissingProfileError });
    const message = e instanceof Error && e.message ? e.message : undefined;
    Alert.alert(
      e instanceof MissingProfileError ? 'Treino não enviado ao relógio' : 'Não foi possível enviar ao relógio',
      message,
    );
  }
}

export async function removePlannedFromGarmin(id: string): Promise<void> {
  try {
    await removeWorkoutFromGarmin(id);
  } catch (e) {
    console.warn('removePlannedFromGarmin falhou', e);
  }
}
