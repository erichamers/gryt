import * as WebBrowser from 'expo-web-browser';
import { supabase } from '../../../core/supabase';

// Conexão com a Polar (AccessLink). O OAuth e o token ficam nas Edge Functions (supabase/functions/polar-*);
// o app só abre a página de autorização da Polar Flow e lê o status da conexão.
export type PolarConnection = { polarUserId: string; connectedAt: string; expiresAt: string | null };

export async function fetchPolarConnection(): Promise<PolarConnection | null> {
  const { data, error } = await supabase
    .from('polar_connections')
    .select('polar_user_id, connected_at, expires_at')
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { polarUserId: data.polar_user_id, connectedAt: data.connected_at, expiresAt: data.expires_at };
}

export type ConnectResult = 'connected' | 'cancelled' | 'denied' | 'failed';

export async function connectPolar(): Promise<ConnectResult> {
  const { data, error } = await supabase.functions.invoke<{ url: string; redirect: string }>('polar-auth-start', {
    method: 'POST',
  });
  if (error || !data?.url) throw error ?? new Error('Sem URL de autorização');

  const result = await WebBrowser.openAuthSessionAsync(data.url, data.redirect);
  if (result.type !== 'success') return 'cancelled';

  const query = result.url.split('?')[1]?.split('#')[0] ?? '';
  const params: Record<string, string> = {};
  for (const pair of query.split('&')) {
    const [k, v = ''] = pair.split('=');
    if (k) params[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
  }
  if (params.status === 'ok') return 'connected';
  return params.reason === 'negado' ? 'denied' : 'failed';
}

export async function disconnectPolar(deleteData: boolean): Promise<void> {
  const { error } = await supabase.functions.invoke('polar-disconnect', {
    method: 'POST',
    body: { delete_data: deleteData },
  });
  if (error) throw error;
}
