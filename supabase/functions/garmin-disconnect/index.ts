// Desconecta a Garmin: revoga o consentimento na Garmin (obrigatório pelos termos) e apaga os tokens.
// Com { delete_data: true } também apaga as atividades vindas da Garmin e os arquivos .FIT.
import { handler, json, requireUser } from '../_shared/supabase.ts';
import { accessTokenFor, deleteGarminData, garminFetch, removeConnection } from '../_shared/garmin.ts';

Deno.serve(handler(async (req) => {
  const user = await requireUser(req);
  const body = await req.json().catch(() => ({}));

  try {
    const token = await accessTokenFor(user.id);
    const res = await garminFetch(token, '/wellness-api/rest/user/registration', { method: 'DELETE' });
    if (!res.ok && res.status !== 404) console.warn('garmin deregistration', res.status, await res.text());
  } catch (e) {
    // Sem token válido: segue apagando localmente.
    console.warn('garmin-disconnect sem token', e);
  }
  await removeConnection(user.id);

  if (body?.delete_data === true) await deleteGarminData(user.id);

  return json({ ok: true });
}));
