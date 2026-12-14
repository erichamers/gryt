// Recebe os avisos da Polar (webhook do AccessLink, evento EXERCISE).
// Responde 200 na hora e baixa o exercício (resumo + .FIT) em segundo plano.
// O PING de criação do webhook chega antes de termos a chave de assinatura, então só responde 200.
import { admin } from '../_shared/supabase.ts';
import { notifyActivity } from '../_shared/push.ts';
import {
  accessTokenFor,
  fitColumns,
  getSetting,
  polarFetch,
  summaryColumns,
  userIdForPolarUser,
  validSignature,
} from '../_shared/polar.ts';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

// deno-lint-ignore no-explicit-any
type Any = Record<string, any>;

let signingKey: string | null = null;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('ok');
  const raw = await req.text();
  let body: Any | null = null;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response('bad request', { status: 400 });
  }
  if (body?.event === 'PING') return new Response('ok');

  signingKey ??= await getSetting('webhook_signature_key');
  if (!signingKey || !(await validSignature(raw, req.headers.get('Polar-Webhook-Signature'), signingKey))) {
    // A chave pode ter sido trocada (webhook recriado): relê uma vez.
    signingKey = await getSetting('webhook_signature_key');
    if (!signingKey || !(await validSignature(raw, req.headers.get('Polar-Webhook-Signature'), signingKey))) {
      return new Response('forbidden', { status: 403 });
    }
  }

  if (body?.event === 'EXERCISE') {
    EdgeRuntime.waitUntil(saveExercise(body).catch((e) => console.error('polar-webhook', body?.entity_id, e)));
  }
  return new Response('ok');
});

async function saveExercise(ev: Any) {
  const userId = await userIdForPolarUser(String(ev.user_id));
  if (!userId) {
    console.warn('polar-webhook: usuário Polar desconhecido', ev.user_id);
    return;
  }
  const id = String(ev.entity_id);
  const url = typeof ev.url === 'string' ? ev.url : `https://www.polaraccesslink.com/v3/exercises/${id}`;
  const host = new URL(url).hostname;
  if (!host.endsWith('polaraccesslink.com')) throw new Error(`url fora da Polar: ${host}`);

  const token = await accessTokenFor(userId);
  const res = await polarFetch(token, url);
  if (!res.ok) throw new Error(`exercício ${res.status}: ${await res.text()}`);
  const ex = (await res.json()) as Any;
  const cols: Any = summaryColumns(ex);

  // .FIT: laps, trajeto, elevação, e a tela de dados avançados do app.
  try {
    const fit = await polarFetch(token, `${url}/fit`, { headers: { Accept: '*/*' } });
    if (fit.ok) {
      const bytes = new Uint8Array(await fit.arrayBuffer());
      Object.assign(cols, fitColumns(bytes));
      const path = `${userId}/polar-${id}.fit`;
      const { error } = await admin.storage
        .from('activity-files')
        .upload(path, bytes, { contentType: 'application/octet-stream', upsert: true });
      if (error) throw error;
      cols.fit_path = path;
    } else if (fit.status !== 204 && fit.status !== 404) {
      console.warn('polar fit', id, fit.status);
    }
  } catch (e) {
    console.error('polar fit', id, e);
  }

  const { error } = await admin.from('activities').upsert(
    { user_id: userId, source: 'polar', source_id: id, ...cols, updated_at: new Date().toISOString() },
    { onConflict: 'source,source_id' },
  );
  if (error) throw error;
  await notifyActivity('polar', id);
}
