// Administração do cliente AccessLink, chamada só com a service role key.
// { action: 'create-webhook' } cria (ou recria) o webhook de EXERCISE apontando para polar-webhook
// e guarda a chave de assinatura em polar_settings (a Polar só mostra a chave na criação).
// { action: 'status' } mostra o webhook atual.
import { handler, HttpError, json } from '../_shared/supabase.ts';
import { clientAuth, POLAR, polarConfig, setSetting } from '../_shared/polar.ts';

async function partner(path: string, init: RequestInit = {}) {
  const res = await fetch(`${POLAR.apiBase}${path}`, {
    ...init,
    headers: { Authorization: clientAuth(), Accept: 'application/json', 'Content-Type': 'application/json' },
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

Deno.serve(handler(async (req) => {
  const key = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!key || key !== Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) throw new HttpError(403, 'forbidden');
  const { action } = await req.json().catch(() => ({}));

  if (action === 'status') return json(await partner('/v3/webhooks'));

  if (action === 'create-webhook') {
    // Só um webhook por cliente: apaga o anterior, se houver.
    const current = await partner('/v3/webhooks');
    for (const w of current.body?.data ?? []) await partner(`/v3/webhooks/${w.id}`, { method: 'DELETE' });

    const created = await partner('/v3/webhooks', {
      method: 'POST',
      body: JSON.stringify({ events: ['EXERCISE'], url: polarConfig.webhookUrl() }),
    });
    const secret = created.body?.data?.signature_secret_key;
    if (!secret) return json({ error: 'sem chave', created }, 502);
    await setSetting('webhook_signature_key', secret);
    return json({ ok: true, id: created.body.data.id, url: polarConfig.webhookUrl() });
  }

  throw new HttpError(400, 'ação desconhecida');
}));
