// Redirect do OAuth da Garmin: troca o code por tokens, salva a conexão e volta para o app.
import { admin } from '../_shared/supabase.ts';
import { config, exchangeCode, garminJson, saveTokens, toPermissionList } from '../_shared/garmin.ts';

const STATE_TTL_MS = 15 * 60_000;

function backToApp(status: 'ok' | 'error', reason?: string): Response {
  const url = new URL(config.appRedirect());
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
    .from('garmin_oauth_states')
    .delete()
    .eq('state', state)
    .select('user_id, code_verifier, created_at')
    .maybeSingle();
  if (!pending) return backToApp('error', 'state');
  if (Date.now() - new Date(pending.created_at).getTime() > STATE_TTL_MS) {
    return backToApp('error', 'expirado');
  }

  try {
    const tokens = await exchangeCode(code, pending.code_verifier);
    const { userId: garminUserId } = await garminJson<{ userId: string }>(
      tokens.access_token,
      '/wellness-api/rest/user/id',
    );
    const rawPermissions = await garminJson<unknown>(tokens.access_token, '/wellness-api/rest/user/permissions');
    console.log('garmin-auth-callback permissions', JSON.stringify(rawPermissions));
    const permissions = toPermissionList(rawPermissions);

    // Se essa conta Garmin estava ligada a outro usuário do Gryt, a conexão passa para o atual.
    await admin.from('garmin_connections').delete().eq('garmin_user_id', garminUserId).neq('user_id', pending.user_id);

    await saveTokens(pending.user_id, tokens);
    const { error } = await admin.from('garmin_connections').upsert({
      user_id: pending.user_id,
      garmin_user_id: garminUserId,
      permissions,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;

    return backToApp('ok');
  } catch (e) {
    console.error('garmin-auth-callback', e);
    return backToApp('error', 'falha');
  }
});
