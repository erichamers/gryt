// Reportar problema (Perfil > Reportar problema).
// Corpo: { message: string, images?: { data: base64, mediaType }[], meta?: { appVersion, updateId, platform, osVersion, model } }
// Salva o relato em bug_reports e manda um e-mail para contato@gryt.com.br (Resend), com os prints anexados
// e Reply-To no e-mail do usuário. Os prints não são guardados no banco.
// Secret necessário: RESEND_API_KEY (o mesmo da notify-waitlist).
import { admin, handler, HttpError, json, requireUser } from '../_shared/supabase.ts';

const MAX_MESSAGE = 4000;
const MAX_IMAGES = 3;
const MAX_IMAGE_B64 = 7_000_000; // ~5 MB por print
const DAILY_LIMIT = 20;

type Meta = { appVersion?: string; updateId?: string | null; platform?: string; osVersion?: string; model?: string | null };

function str(v: unknown, max = 100): string | null {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;
}

function extension(data: string, declared: string): string {
  if (data.startsWith('iVBOR')) return 'png';
  if (data.startsWith('/9j/')) return 'jpg';
  if (declared.includes('heic')) return 'heic';
  if (declared.includes('webp')) return 'webp';
  return 'jpg';
}

Deno.serve(handler(async (req) => {
  const user = await requireUser(req);
  const body = await req.json().catch(() => null);

  const message = str(body?.message, MAX_MESSAGE);
  if (!message) throw new HttpError(400, 'Mensagem vazia');

  const images = (Array.isArray(body?.images) ? body.images : [])
    .filter((i: { data?: unknown }) => typeof i?.data === 'string' && i.data.length > 0 && i.data.length <= MAX_IMAGE_B64)
    .slice(0, MAX_IMAGES) as { data: string; mediaType?: string }[];

  const meta: Meta = body?.meta ?? {};
  const row = {
    user_id: user.id,
    message,
    images: images.length,
    app_version: str(meta.appVersion),
    update_id: str(meta.updateId),
    platform: str(meta.platform),
    os_version: str(meta.osVersion),
    model: str(meta.model),
  };

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin
    .from('bug_reports')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .gte('created_at', since);
  if ((count ?? 0) >= DAILY_LIMIT) throw new HttpError(429, 'Limite diário atingido');

  const { data: saved, error } = await admin.from('bug_reports').insert(row).select('id, created_at').single();
  if (error) throw error;

  const metaData = user.user_metadata ?? {};
  const name = metaData.full_name ?? metaData.name ?? null;
  const quando = new Date(saved.created_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const aparelho = [row.model, row.platform && `${row.platform} ${row.os_version ?? ''}`.trim()].filter(Boolean).join(' · ');
  const text = [
    message,
    '',
    '---',
    `De: ${name ? `${name} <${user.email ?? '—'}>` : (user.email ?? '—')}`,
    `App: v${row.app_version ?? '—'}${row.update_id ? ` · update ${row.update_id.slice(0, 8)}` : ''}`,
    `Aparelho: ${aparelho || '—'}`,
    `Quando: ${quando}`,
    `Prints: ${images.length}`,
    `Relato #${saved.id} · usuário ${user.id}`,
  ].join('\n');

  const firstLine = message.split('\n')[0];
  const subject = `Problema: ${firstLine.length > 60 ? `${firstLine.slice(0, 57)}...` : firstLine}`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'Gryt <avisos@gryt.com.br>',
      to: ['contato@gryt.com.br'],
      ...(user.email ? { reply_to: user.email } : {}),
      subject,
      text,
      attachments: images.map((img, i) => ({
        filename: `print-${i + 1}.${extension(img.data, img.mediaType ?? '')}`,
        content: img.data,
      })),
    }),
  });
  // O relato já está salvo; falha no e-mail só vai para o log.
  if (!res.ok) console.error('Resend falhou', res.status, await res.text());

  return json({ id: saved.id });
}));
