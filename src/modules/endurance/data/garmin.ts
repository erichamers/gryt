import * as WebBrowser from 'expo-web-browser';
import { supabase } from '../../../core/supabase';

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
  if (params.status === 'ok') return 'connected';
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
