// Convite de treinador aberto sem o app instalado.
// POST { code }  (página gryt.com.br/c, sem login): guarda o código com o IP de quem abriu.
// POST { claim: true }  (app, logado, uma vez depois de instalar): devolve { code } do último convite aberto
// do mesmo IP nas últimas 2 horas (ou { code: null }) e apaga os convites desse IP.
// O aluno ainda vê o treinador e decide na tela Aceitar, então um IP compartilhado no máximo mostra um convite a mais.
// POST { origin, os }  (página gryt.com.br/app?o=<canal>, sem login): guarda o canal com o IP por até 2 horas.
// No claim, a conta também fica ligada ao último canal do mesmo IP (user_origins, só na primeira vez).
import { admin, handler, HttpError, json, requireUser } from '../_shared/supabase.ts';

const WINDOW_MS = 2 * 60 * 60 * 1000;

function clientIp(req: Request): string | null {
  const ip = (req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0] ?? '').trim();
  return ip || null;
}

Deno.serve(handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'method');
  const body = await req.json().catch(() => null);
  const ip = clientIp(req);
  if (!ip) return json({ code: null });

  if (body?.claim) {
    const user = await requireUser(req);
    const since = new Date(Date.now() - WINDOW_MS).toISOString();
    const { data, error } = await admin
      .from('coach_invite_clicks')
      .select('code')
      .eq('ip', ip)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error) throw error;
    await admin.from('coach_invite_clicks').delete().eq('ip', ip);
    await claimOrigin(user.id, ip, since).catch((e) => console.error('origem', e));
    return json({ code: data?.[0]?.code ?? null });
  }

  if (typeof body?.origin === 'string') {
    const origin = body.origin.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
    if (!origin) throw new HttpError(400, 'origin');
    const os = ['ios', 'android', 'desk'].includes(body?.os) ? body.os : null;
    await admin.from('link_origin_clicks').delete().lt('created_at', new Date(Date.now() - WINDOW_MS).toISOString());
    const { error } = await admin.from('link_origin_clicks').insert({ ip, origin, os });
    if (error) throw error;
    return json({ ok: true });
  }

  const code = typeof body?.code === 'string' ? body.code.toUpperCase() : '';
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new HttpError(400, 'code');
  const { data: inv } = await admin.from('coach_invites').select('code').eq('code', code).maybeSingle();
  if (!inv) return json({ ok: false });
  // Limpa os antigos de vez em quando (tabela pequena).
  await admin.from('coach_invite_clicks').delete().lt('created_at', new Date(Date.now() - WINDOW_MS).toISOString());
  const { error } = await admin.from('coach_invite_clicks').insert({ ip, code });
  if (error) throw error;
  return json({ ok: true });
}));

/** Liga a conta ao último clique em gryt.com.br/app do mesmo IP nas últimas 2 horas (só se ainda não tem origem). */
async function claimOrigin(userId: string, ip: string, since: string) {
  const { data } = await admin
    .from('link_origin_clicks')
    .select('origin, created_at')
    .eq('ip', ip)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(1);
  const click = data?.[0];
  if (click) {
    const { error } = await admin
      .from('user_origins')
      .upsert({ user_id: userId, origin: click.origin, clicked_at: click.created_at }, { onConflict: 'user_id', ignoreDuplicates: true });
    if (error) throw error;
  }
  await admin.from('link_origin_clicks').delete().eq('ip', ip);
}
