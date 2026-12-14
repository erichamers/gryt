// Fim do descanso (musculação, iPhone): manda push às Live Activities com descanso vencido.
// Chamada pelo cron 'rest-alerts' (1 s) só quando há alerta vencido. Ver migrations/20261214210000_rest_alerts.sql.
// Secrets: REST_ALERT_SECRET, APNS_KEY_P8 (conteúdo do .p8), APNS_KEY_ID, APNS_TEAM_ID.
import { admin } from '../_shared/supabase.ts';

const TOPIC = 'com.erichamers.gryt.push-type.liveactivity';

function b64url(data: ArrayBuffer | Uint8Array | string): string {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

let jwt: { token: string; at: number } | null = null;

// JWT do APNs (ES256), válido por até 1 h; renovado a cada 40 min.
async function apnsJwt(): Promise<string> {
  if (jwt && Date.now() - jwt.at < 40 * 60 * 1000) return jwt.token;
  const pem = Deno.env.get('APNS_KEY_P8')!.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const iat = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'ES256', kid: Deno.env.get('APNS_KEY_ID') }));
  const body = b64url(JSON.stringify({ iss: Deno.env.get('APNS_TEAM_ID'), iat }));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(`${head}.${body}`));
  const token = `${head}.${body}.${b64url(sig)}`;
  jwt = { token, at: Date.now() };
  return token;
}

Deno.serve(async (req) => {
  if (req.headers.get('x-rest-secret') !== Deno.env.get('REST_ALERT_SECRET')) return new Response('forbidden', { status: 403 });

  // Pega os vencidos e marca como enviados (um envio por descanso).
  const { data: due, error } = await admin
    .from('rest_alerts')
    .update({ sent_at: new Date().toISOString() })
    .is('sent_at', null)
    .lte('fire_at', new Date(Date.now() + 500).toISOString())
    .select('token, state, sandbox, fire_at');
  if (error) {
    console.error('rest-alert select', error);
    return new Response('error', { status: 500 });
  }
  if (!due?.length) return new Response('ok');

  const auth = await apnsJwt();
  await Promise.all(
    due.map(async (a) => {
      const now = Math.floor(Date.now() / 1000);
      const payload = {
        aps: {
          timestamp: now,
          event: 'update',
          'content-state': a.state,
          // Um toque só (som e vibração padrão). O texto aparece só no Apple Watch/acessibilidade.
          alert: { title: 'Descanso acabou', body: a.state?.exercise ?? '', sound: 'default' },
        },
      };
      const host = a.sandbox ? 'api.sandbox.push.apple.com' : 'api.push.apple.com';
      const res = await fetch(`https://${host}/3/device/${a.token}`, {
        method: 'POST',
        headers: {
          authorization: `bearer ${auth}`,
          'apns-push-type': 'liveactivity',
          'apns-topic': TOPIC,
          'apns-priority': '10',
          'apns-expiration': String(now + 60),
          'content-type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const text = await res.text();
        console.error('apns', res.status, text);
        if (res.status === 410 || /BadDeviceToken|ExpiredToken/.test(text)) {
          await admin.from('rest_alerts').delete().eq('token', a.token);
        }
      }
    }),
  );
  return new Response('ok');
});
