// Redirect do OAuth da Polar: troca o code pelo token, registra o usuário no AccessLink e volta para o app.
import { admin } from '../_shared/supabase.ts';
import { exchangeCode, polarConfig, polarFetch } from '../_shared/polar.ts';

const STATE_TTL_MS = 15 * 60_000;

function backToApp(status: 'ok' | 'error', reason?: string): Response {
  const url = new URL(polarConfig.appRedirect());
  url.searchParams.set('status', status);
  if (reason) url.searchParams.set('reason', reason);
  return Response.redirect(url.toString(), 302);
}

Deno.serve(async (req) => {
  const params = new URL(req.url).searchParams;
  const code = params.get('code');
  const state = params.get('state');

  if (params.get('error')) return backToApp('error', 'negado');
  if (!code || !state) return backToApp('error', 'parametros');

  const { data: pending } = await admin
    .from('polar_oauth_states')
    .delete()
    .eq('state', state)
    .select('user_id, created_at')
    .maybeSingle();
  if (!pending) return backToApp('error', 'state');
  if (Date.now() - new Date(pending.created_at).getTime() > STATE_TTL_MS) return backToApp('error', 'expirado');

  try {
    const t = await exchangeCode(code);
    const polarUserId = String(t.x_user_id);

    // Registro obrigatório no AccessLink. 409 = já registrado neste cliente (reconexão).
    const reg = await polarFetch(t.access_token, '/v3/users', {
      method: 'POST',
      body: JSON.stringify({ 'member-id': pending.user_id }),
    });
    if (!reg.ok && reg.status !== 409) throw new Error(`Polar register ${reg.status}: ${await reg.text()}`);

    const expiresAt = t.expires_in ? new Date(Date.now() + t.expires_in * 1000).toISOString() : null;
    const now = new Date().toISOString();

    // Se essa conta Polar estava ligada a outro usuário do Gryt, a conexão passa para o atual.
    const { data: old } = await admin
      .from('polar_connections')
      .select('user_id')
      .eq('polar_user_id', polarUserId)
      .neq('user_id', pending.user_id);
    for (const o of old ?? []) {
      await admin.from('polar_tokens').delete().eq('user_id', o.user_id);
      await admin.from('polar_connections').delete().eq('user_id', o.user_id);
    }

    const { error: tokErr } = await admin
      .from('polar_tokens')
      .upsert({ user_id: pending.user_id, access_token: t.access_token, expires_at: expiresAt, updated_at: now });
    if (tokErr) throw tokErr;
    const { error } = await admin.from('polar_connections').upsert({
      user_id: pending.user_id,
      polar_user_id: polarUserId,
      expires_at: expiresAt,
      updated_at: now,
    });
    if (error) throw error;

    return backToApp('ok');
  } catch (e) {
    console.error('polar-auth-callback', e);
    return backToApp('error', 'falha');
  }
});
