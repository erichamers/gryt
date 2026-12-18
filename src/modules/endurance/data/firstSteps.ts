import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../../core/supabase';
import { availableIntegrations, fetchIntegrationStatuses } from './integrations';
import { fetchAthleteProfile } from './athleteProfile';

// Primeiros passos de quem acabou de entrar: 1) agendar a primeira corrida; 2) completar o perfil
// (relógio ou app conectado e FC/pace). Aparecem na folha do fim do tour e no card do topo da Home
// até os dois estarem feitos; depois disso nunca mais voltam.

const DONE_KEY = 'gryt.firstSteps.done';

export type FirstSteps = {
  scheduled: boolean;
  /** Nome do primeiro relógio ou app conectado. */
  watch: string | null;
  profile: boolean;
  hasRun: boolean;
};

export const firstStepsDone = (s: FirstSteps) => s.scheduled && !!s.watch && s.profile;

/** null = os dois passos já foram feitos uma vez (o card não volta). */
export async function fetchFirstSteps(): Promise<FirstSteps | null> {
  if ((await AsyncStorage.getItem(DONE_KEY)) === '1') return null;
  const [planned, runs, statuses, ath] = await Promise.all([
    supabase.from('planned_workouts').select('id').limit(1),
    supabase.from('activities').select('id').limit(1),
    fetchIntegrationStatuses(),
    fetchAthleteProfile(),
  ]);
  if (planned.error) throw planned.error;
  if (runs.error) throw runs.error;
  const p = ath.profile;
  const s: FirstSteps = {
    scheduled: (planned.data ?? []).length > 0,
    watch: availableIntegrations().find((i) => statuses[i.key]?.connected)?.name ?? null,
    profile: p.maxHr != null || p.thresholdHr != null || p.thresholdPaceSPerKm != null,
    hasRun: (runs.data ?? []).length > 0,
  };
  if (firstStepsDone(s)) {
    AsyncStorage.setItem(DONE_KEY, '1').catch(() => {});
    return null;
  }
  return s;
}

/** Linha de baixo do "Conectar relógio ou app": o app de saúde do celular traz o histórico. */
export function watchSubtitle(): string {
  const keys = availableIntegrations().map((i) => i.key);
  if (keys.includes('applehealth')) return 'Apple Saúde traz o último ano de corridas';
  if (keys.includes('healthconnect')) return 'Samsung Health traz suas corridas anteriores';
  return availableIntegrations()
    .map((i) => i.name)
    .join(', ');
}

// Folhas dos primeiros passos (FirstStepsHost, montado na navegação) e pedido para o card do perfil
// do atleta pôr o cursor em FC máxima.
export type FirstStepsSheet = 'start' | 'schedule' | 'profile';
type Listener = (sheet: FirstStepsSheet) => void;
const sheetListeners = new Set<Listener>();
export function openFirstSteps(sheet: FirstStepsSheet = 'start') {
  sheetListeners.forEach((l) => l(sheet));
}
export function onOpenFirstSteps(fn: Listener) {
  sheetListeners.add(fn);
  return () => {
    sheetListeners.delete(fn);
  };
}

const focusListeners = new Set<() => void>();
let pendingFocus = false;
export function requestProfileFocus() {
  pendingFocus = focusListeners.size === 0;
  focusListeners.forEach((l) => l());
}
/** O card do perfil chama ao montar: se o pedido veio antes dele existir, atende agora. */
export function onProfileFocus(fn: () => void) {
  focusListeners.add(fn);
  if (pendingFocus) {
    pendingFocus = false;
    setTimeout(fn, 400);
  }
  return () => {
    focusListeners.delete(fn);
  };
}
