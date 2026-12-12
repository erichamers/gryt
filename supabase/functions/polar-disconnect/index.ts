// Desconecta a Polar: apaga o registro do usuário no AccessLink (revoga o acesso, exigido pelo contrato)
// e apaga o token. Com { delete_data: true } também apaga as atividades vindas da Polar e os .FIT.
import { admin, handler, json, requireUser } from '../_shared/supabase.ts';
import { deletePolarData, polarFetch, removeConnection } from '../_shared/polar.ts';

Deno.serve(handler(async (req) => {
  const user = await requireUser(req);
  const body = await req.json().catch(() => ({}));

  const { data: conn } = await admin
    .from('polar_connections')
    .select('polar_user_id')
    .eq('user_id', user.id)
    .maybeSingle();
  const { data: tok } = await admin.from('polar_tokens').select('access_token').eq('user_id', user.id).maybeSingle();
  if (conn && tok) {
    try {
      const res = await polarFetch(tok.access_token, `/v3/users/${conn.polar_user_id}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 404) console.warn('polar deregistration', res.status, await res.text());
    } catch (e) {
      console.warn('polar-disconnect', e);
    }
  }
  await removeConnection(user.id);
  if (body?.delete_data === true) await deletePolarData(user.id);

  return json({ ok: true });
}));
