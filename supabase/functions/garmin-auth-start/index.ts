// Começa a conexão com a Garmin: gera state + PKCE e devolve a URL de autorização.
// O app abre essa URL com WebBrowser.openAuthSessionAsync e espera o deep link de volta.
import { admin, handler, json, requireUser } from '../_shared/supabase.ts';
import { codeChallenge, config, GARMIN, randomToken } from '../_shared/garmin.ts';

Deno.serve(handler(async (req) => {
  const user = await requireUser(req);

  const state = randomToken(24);
  const verifier = randomToken(48);

  // Um fluxo em aberto por usuário; também limpa states velhos.
  await admin.from('garmin_oauth_states').delete().eq('user_id', user.id);
  const { error } = await admin
    .from('garmin_oauth_states')
    .insert({ state, user_id: user.id, code_verifier: verifier });
  if (error) throw error;

  const url = new URL(GARMIN.authorizeUrl);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: config.clientId(),
    code_challenge: await codeChallenge(verifier),
    code_challenge_method: 'S256',
    redirect_uri: config.redirectUri(),
    state,
  }).toString();

  return json({ url: url.toString(), redirect: config.appRedirect() });
}));
