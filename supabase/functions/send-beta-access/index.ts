// Supabase Edge Function: send-beta-access
// Envia o e-mail de acesso ao beta (iOS ou Android) via Resend, um e-mail por destinatário.
// Protegida pelo header x-admin-key = secret BETA_ADMIN_KEY. Não é chamada pelo app.
// Templates: ios.html / android.html nesta pasta; depois de editar, regerar templates.ts.
//
// POST { "platform": "ios" | "android", "to": ["a@gmail.com", ...] }

import { ANDROID, IOS } from './templates.ts';

const TEMPLATES: Record<string, string> = { ios: IOS, android: ANDROID };

Deno.serve(async (req) => {
  const key = Deno.env.get('BETA_ADMIN_KEY');
  if (!key || req.headers.get('x-admin-key') !== key) return new Response('forbidden', { status: 403 });
  if (req.method !== 'POST') return new Response('method', { status: 405 });

  const body = await req.json().catch(() => null);
  const html = TEMPLATES[body?.platform];
  const to: unknown = body?.to;
  if (!html || !Array.isArray(to) || to.length === 0 || to.length > 50 || !to.every((e) => typeof e === 'string' && e.includes('@'))) {
    return new Response('bad request', { status: 400 });
  }

  const results = [];
  for (const email of to as string[]) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Gryt <contato@gryt.com.br>',
        reply_to: 'contato@gryt.com.br',
        to: [email],
        subject: 'O Gryt está liberado',
        html,
      }),
    });
    results.push({ to: email, status: res.status, body: await res.text() });
  }
  return Response.json(results);
});
