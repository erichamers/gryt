// Notificação no celular quando uma corrida chega pelo servidor (Garmin, Polar).
// Envia pelo Expo Push (que repassa para APNs e FCM) aos aparelhos do dono da corrida.
import { admin } from './supabase.ts';

// deno-lint-ignore no-explicit-any
type Any = Record<string, any>;

const RECENT_MS = 48 * 3600 * 1000; // corrida antiga (reenvio, histórico) não notifica

/** Avisa uma vez por corrida. Chamar depois de gravar a linha em activities. */
export async function notifyActivity(source: string, sourceId: string) {
  try {
    const { data: a, error } = await admin
      .from('activities')
      .update({ notified_at: new Date().toISOString() })
      .eq('source', source)
      .eq('source_id', sourceId)
      .is('notified_at', null)
      .is('deleted_at', null)
      .gte('start_time', new Date(Date.now() - RECENT_MS).toISOString())
      .select('id, user_id, sport, distance_m')
      .maybeSingle();
    if (error) throw error;
    if (!a) return;
    const kind = /RUN/i.test(a.sport ?? '') ? 'corrida' : /STRENGTH/i.test(a.sport ?? '') ? 'musculação' : null;
    if (!kind) return;

    const { data: tokens } = await admin.from('push_tokens').select('token').eq('user_id', a.user_id);
    if (!tokens?.length) return;

    const title = 'Gryt';
    const body = `Novo treino de ${kind} registrado.`;
    const messages = tokens.map((t) => ({
      to: t.token,
      title,
      body,
      sound: 'default',
      channelId: 'runs',
      data: { activityId: a.id },
    }));
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(messages),
    });
    const out = (await res.json().catch(() => null)) as Any | null;
    // Aparelho que desinstalou o app ou tirou a permissão: apaga o token.
    const dead = (out?.data ?? [])
      .map((r: Any, i: number) => (r?.details?.error === 'DeviceNotRegistered' ? tokens[i].token : null))
      .filter(Boolean);
    if (dead.length) await admin.from('push_tokens').delete().in('token', dead);
    if (!res.ok) console.error('push', res.status, JSON.stringify(out));
  } catch (e) {
    console.error('notifyActivity', source, sourceId, e);
  }
}
