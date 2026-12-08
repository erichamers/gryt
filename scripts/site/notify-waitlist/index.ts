// Supabase Edge Function: notify-waitlist
// Chamada por um Database Webhook (INSERT em public.waitlist).
// Envia um e-mail de aviso para contato@gryt.com.br via Resend.
// Secret necessário: RESEND_API_KEY (Edge Functions > Secrets).

const PHONE: Record<string, string> = { iphone: 'iPhone', android: 'Android' };

const WATCH: Record<string, string> = {
  garmin: 'Garmin', apple: 'Apple Watch', coros: 'Coros', polar: 'Polar',
  samsung: 'Samsung', outro: 'Outro', nenhum: 'Não usa relógio',
};

Deno.serve(async (req) => {
  const payload = await req.json().catch(() => null);
  const r = payload?.record;
  if (!r?.email) return new Response('ignorado', { status: 200 });

  // Total de inscritos (o webhook roda depois do insert, então já conta este).
  let total = '';
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const c = await fetch(`${url}/rest/v1/waitlist?select=id`, {
      method: 'HEAD',
      headers: { apikey: key, Authorization: `Bearer ${key}`, Prefer: 'count=exact' },
    });
    total = c.headers.get('content-range')?.split('/')[1] ?? '';
  } catch (_) { /* sem total, segue */ }

  const quando = new Date(r.created_at ?? Date.now()).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const linhas = [
    `E-mail: ${r.email}`,
    `Relógio: ${WATCH[r.watch] ?? '—'}`,
    `Celular: ${PHONE[r.phone] ?? '—'}`,
    `Origem: ${r.source ?? '—'}`,
    `Quando: ${quando}`,
    ...(total ? [`Total na lista: ${total}`] : []),
    '',
    'Ver lista: https://gryt.com.br/admin.html',
  ];

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'Gryt <avisos@gryt.com.br>',
      to: ['contato@gryt.com.br'],
      subject: `Novo cadastro no beta: ${r.email}`,
      text: linhas.join('\n'),
    }),
  });

  const body = await res.text();
  if (!res.ok) console.error('Resend falhou', res.status, body);
  return new Response(body, { status: res.ok ? 200 : 500 });
});
