// Começa a conexão com a Polar: gera o state e devolve a URL de autorização da Polar Flow.
// O app abre essa URL com WebBrowser.openAuthSessionAsync e espera o deep link de volta.
import { admin, handler, json, requireUser } from '../_shared/supabase.ts';
import { POLAR, polarConfig, randomToken } from '../_shared/polar.ts';

Deno.serve(handler(async (req) => {
  const user = await requireUser(req);
  const state = randomToken(24);

  await admin.from('polar_oauth_states').delete().eq('user_id', user.id);
  const { error } = await admin.from('polar_oauth_states').insert({ state, user_id: user.id });
  if (error) throw error;

  const url = new URL(POLAR.authorizeUrl);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: polarConfig.clientId(),
    redirect_uri: polarConfig.redirectUri(),
    scope: 'accesslink.read_all',
    state,
  }).toString();

  return json({ url: url.toString(), redirect: polarConfig.appRedirect() });
}));
