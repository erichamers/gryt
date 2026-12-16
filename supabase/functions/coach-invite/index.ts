// Convite de treinador aberto sem o app instalado.
// POST { code }  (página gryt.com.br/c, sem login): guarda o código com o IP de quem abriu.
// POST { claim: true }  (app, logado, uma vez depois de instalar): devolve { code } do último convite aberto
// do mesmo IP nas últimas 2 horas (ou { code: null }) e apaga os convites desse IP.
// O aluno ainda vê o treinador e decide na tela Aceitar, então um IP compartilhado no máximo mostra um convite a mais.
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
    await requireUser(req);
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
    return json({ code: data?.[0]?.code ?? null });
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
