// Pede à Garmin o histórico de atividades (Backfill). A Garmin responde 202 e reenvia os dados
// por push para a garmin-webhook. Chamada manual, protegida pelo mesmo token do webhook:
//   POST /functions/v1/garmin-backfill?token=<GARMIN_WEBHOOK_TOKEN>&days=90
// Pede activities e activityDetails em janelas de 30 dias para todas as contas conectadas.
import { admin } from '../_shared/supabase.ts';
import { accessTokenFor, config, garminFetch } from '../_shared/garmin.ts';

const WINDOW_S = 30 * 86_400;
const TYPES = ['activities', 'activityDetails'];

Deno.serve(async (req) => {
  const params = new URL(req.url).searchParams;
  if (params.get('token') !== config.webhookToken()) return new Response('forbidden', { status: 403 });
  const days = Math.min(Math.max(Number(params.get('days') ?? 90) || 90, 1), 365);

  const { data: conns, error } = await admin.from('garmin_connections').select('user_id');
  if (error) return new Response(error.message, { status: 500 });

  const end = Math.floor(Date.now() / 1000);
  const start = end - days * 86_400;
  const results: unknown[] = [];

  for (const { user_id } of conns ?? []) {
    const token = await accessTokenFor(user_id);
    for (const type of TYPES) {
      for (let from = start; from < end; from += WINDOW_S) {
        const to = Math.min(from + WINDOW_S, end);
        const res = await garminFetch(
          token,
          `/wellness-api/rest/backfill/${type}?summaryStartTimeInSeconds=${from}&summaryEndTimeInSeconds=${to}`,
        );
        const body = await res.text();
        results.push({
          user: user_id.slice(0, 8),
          type,
          from: new Date(from * 1000).toISOString().slice(0, 10),
          to: new Date(to * 1000).toISOString().slice(0, 10),
          status: res.status,
          body: body.slice(0, 300),
        });
      }
    }
  }
  console.log('garmin-backfill', JSON.stringify(results));
  return new Response(JSON.stringify(results, null, 2), { headers: { 'Content-Type': 'application/json' } });
});
