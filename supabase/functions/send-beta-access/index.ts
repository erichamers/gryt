// Supabase Edge Function: send-beta-access
// Envia e-mails aos usuários via Resend, um por destinatário: acesso ao beta (ios/android) e novidades de versão.
// Protegida pelo header x-admin-key = secret BETA_ADMIN_KEY. Não é chamada pelo app.
// Templates: .html nesta pasta; depois de editar, regerar templates.ts.
//
// POST { "platform": "ios" | "android" | "novidades-1.5.0-ios" | "novidades-1.5.0-android" | "novidades-1.7.0-ios" | "novidades-1.7.0-android" | "android-gmail", "to": ["a@gmail.com", ...] }

import { ANDROID, ANDROID_GMAIL, IOS, NOVIDADES_150_ANDROID, NOVIDADES_150_IOS, NOVIDADES_170_ANDROID, NOVIDADES_170_IOS } from './templates.ts';

const BETA = 'O Gryt está liberado';
const NOVIDADES_150 = 'Gryt 1.5.0: o que mudou';
const NOVIDADES_170 = 'Gryt 1.7.0: o que mudou';
const TEMPLATES: Record<string, { html: string; subject: string }> = {
  ios: { html: IOS, subject: BETA },
  'android-gmail': { html: ANDROID_GMAIL, subject: 'Gryt no Android: falta o seu Gmail' },
  android: { html: ANDROID, subject: BETA },
  'novidades-1.5.0-ios': { html: NOVIDADES_150_IOS, subject: NOVIDADES_150 },
  'novidades-1.5.0-android': { html: NOVIDADES_150_ANDROID, subject: NOVIDADES_150 },
  'novidades-1.7.0-ios': { html: NOVIDADES_170_IOS, subject: NOVIDADES_170 },
  'novidades-1.7.0-android': { html: NOVIDADES_170_ANDROID, subject: NOVIDADES_170 },
};

Deno.serve(async (req) => {
  const key = Deno.env.get('BETA_ADMIN_KEY');
  if (!key || req.headers.get('x-admin-key') !== key) return new Response('forbidden', { status: 403 });
  if (req.method !== 'POST') return new Response('method', { status: 405 });

  const body = await req.json().catch(() => null);
  const tpl = TEMPLATES[body?.platform];
  const to: unknown = body?.to;
  if (!tpl || !Array.isArray(to) || to.length === 0 || to.length > 50 || !to.every((e) => typeof e === 'string' && e.includes('@'))) {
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
        subject: tpl.subject,
        html: tpl.html,
      }),
    });
    results.push({ to: email, status: res.status, body: await res.text() });
  }
  return Response.json(results);
});
