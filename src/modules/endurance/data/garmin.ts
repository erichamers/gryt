import * as WebBrowser from 'expo-web-browser';
import { supabase } from '../../../core/supabase';
import { registerPush } from '../../../core/push';
import type { ExportWorkout } from '../domain/garminExport';

// Conexão com a Garmin. O OAuth e os tokens ficam nas Edge Functions (supabase/functions/garmin-*);
// o app só abre a página de autorização e lê o status da conexão.
export type GarminConnection = {
  garminUserId: string;
  permissions: string[];
  connectedAt: string;
};

export async function fetchGarminConnection(): Promise<GarminConnection | null> {
  const { data, error } = await supabase
    .from('garmin_connections')
    .select('garmin_user_id, permissions, connected_at')
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { garminUserId: data.garmin_user_id, permissions: data.permissions, connectedAt: data.connected_at };
}

export type ConnectResult = 'connected' | 'cancelled' | 'denied' | 'failed';

export async function connectGarmin(): Promise<ConnectResult> {
  const { data, error } = await supabase.functions.invoke<{ url: string; redirect: string }>('garmin-auth-start', {
    method: 'POST',
  });
  if (error || !data?.url) throw error ?? new Error('Sem URL de autorização');

  const result = await WebBrowser.openAuthSessionAsync(data.url, data.redirect);
  if (result.type !== 'success') return 'cancelled';

  const params = queryParams(result.url);
  if (params.status === 'ok') {
    // Corrida que chegar pelo servidor avisa no celular: pede a permissão agora.
    await registerPush(true);
    return 'connected';
  }
  return params.reason === 'negado' ? 'denied' : 'failed';
}

// O URL do React Native não implementa searchParams por completo; parse manual.
function queryParams(url: string): Record<string, string> {
  const query = url.split('?')[1]?.split('#')[0] ?? '';
  const out: Record<string, string> = {};
  for (const pair of query.split('&')) {
    const [k, v = ''] = pair.split('=');
    if (k) out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
  }
  return out;
}

export async function disconnectGarmin(deleteData: boolean): Promise<void> {
  const { error } = await supabase.functions.invoke('garmin-disconnect', {
    method: 'POST',
    body: { delete_data: deleteData },
  });
  if (error) throw error;
}

// ---------- Envio de treinos ao relógio ----------

/** Pode enviar treinos: conectado e com a permissão de importar treinos na Garmin. */
export const canSendWorkouts = (c: GarminConnection | null) => !!c?.permissions.includes('WORKOUT_IMPORT');

/**
 * Envia o treino (alvos já resolvidos) para a Garmin. Com date, agenda no calendário da Garmin nesse dia.
 * Reenviar o mesmo id substitui a versão anterior. Erros vêm com a mensagem da função, quando houver.
 */
export async function sendWorkoutToGarmin(workout: ExportWorkout, date?: string, student?: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{ sent_at: string }>('garmin-push-workout', {
    method: 'POST',
    body: { workout, date, student },
  });
  if (error) {
    // FunctionsHttpError traz a resposta da função em error.context.
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(body?.error ?? 'Não foi possível enviar o treino ao relógio.');
  }
  return data?.sent_at ?? new Date().toISOString();
}

/** Apaga da Garmin o que foi enviado com este id (sem efeito se nada foi enviado). */
export async function removeWorkoutFromGarmin(grytWorkoutId: string, student?: string): Promise<void> {
  const { error } = await supabase.functions.invoke('garmin-push-workout', {
    method: 'POST',
    body: { remove: grytWorkoutId, student },
  });
  if (error) throw error;
}
