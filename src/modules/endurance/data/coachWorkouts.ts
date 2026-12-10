import { todayKey } from '../domain/calendar';
import { syncCoachPlannedToAppleWatch } from './appleWatchWorkouts';
import { fetchPlannedBetween } from './workouts';

// Treinos do treinador nos próximos 30 dias: vão para o Apple Watch quando o aluno abre o app.
// (A Garmin recebe direto do servidor quando o treinador agenda.)
export async function syncCoachWorkouts(): Promise<void> {
  try {
    const from = todayKey();
    const d = new Date();
    d.setDate(d.getDate() + 30);
    const to = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    await syncCoachPlannedToAppleWatch(await fetchPlannedBetween(from, to));
  } catch (e) {
    console.warn('syncCoachWorkouts falhou', e);
  }
}
