// Recebe o push da Garmin (nível Starter é só push).
// Configurar no portal da Garmin, para cada tipo abaixo, a URL:
//   https://<projeto>.supabase.co/functions/v1/garmin-webhook/<GARMIN_WEBHOOK_TOKEN>
// (token no caminho: a Garmin não repassa query string)
// Tipos tratados: activities, activityDetails, activityFiles, deregistrations, userPermissionsChange.
// A Garmin espera resposta rápida, então respondemos 200 na hora e processamos em segundo plano.
import { admin } from '../_shared/supabase.ts';
import { accessTokenFor, config, garminFetch, removeConnection, toPermissionList, userIdForGarminUser } from '../_shared/garmin.ts';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

// deno-lint-ignore no-explicit-any
type Any = Record<string, any>;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('ok');
  // Token no caminho (/garmin-webhook/<token>), porque a Garmin descarta a query string da URL cadastrada.
  // A forma antiga (?token=) continua aceita.
  const url = new URL(req.url);
  const token = url.searchParams.get('token') ?? url.pathname.split('/').filter(Boolean).pop();
  if (token !== config.webhookToken()) {
    return new Response('forbidden', { status: 403 });
  }
  const body = (await req.json().catch(() => null)) as Any | null;
  if (!body) return new Response('bad request', { status: 400 });

  EdgeRuntime.waitUntil(processPush(body).catch((e) => console.error('garmin-webhook', e)));
  return new Response('ok');
});

async function processPush(body: Any) {
  for (const item of body.activities ?? []) await withUser(item, (uid) => saveSummary(uid, item));
  for (const item of body.activityDetails ?? []) await withUser(item, (uid) => saveDetails(uid, item));
  for (const item of body.activityFiles ?? []) await withUser(item, (uid) => saveFile(uid, item));
  for (const item of body.deregistrations ?? []) await withUser(item, (uid) => removeConnection(uid));
  for (const item of body.userPermissionsChange ?? []) {
    await withUser(item, async (uid) => {
      await admin
        .from('garmin_connections')
        .update({ permissions: toPermissionList(item.permissions), updated_at: new Date().toISOString() })
        .eq('user_id', uid);
    });
  }
}

async function withUser(item: Any, fn: (userId: string) => Promise<unknown>) {
  const uid = item.userId ? await userIdForGarminUser(String(item.userId)) : null;
  if (!uid) {
    console.warn('garmin-webhook: usuário Garmin desconhecido', item.userId);
    return;
  }
  try {
    await fn(uid);
  } catch (e) {
    console.error('garmin-webhook item', item.summaryId, e);
  }
}

const sourceId = (item: Any) => String(item.activityId ?? item.summaryId);

function summaryColumns(s: Any) {
  return {
    sport: String(s.activityType ?? 'unknown').toLowerCase(),
    name: s.activityName ?? null,
    start_time: new Date(s.startTimeInSeconds * 1000).toISOString(),
    utc_offset_s: s.startTimeOffsetInSeconds ?? null,
    duration_s: s.durationInSeconds ?? null,
    moving_duration_s: s.movingDurationInSeconds ?? null,
    distance_m: s.distanceInMeters ?? null,
    avg_speed_mps: s.averageSpeedInMetersPerSecond ?? null,
    max_speed_mps: s.maxSpeedInMetersPerSecond ?? null,
    avg_hr: s.averageHeartRateInBeatsPerMinute ?? null,
    max_hr: s.maxHeartRateInBeatsPerMinute ?? null,
    elevation_gain_m: s.totalElevationGainInMeters ?? null,
    elevation_loss_m: s.totalElevationLossInMeters ?? null,
    calories: s.activeKilocalories ?? null,
    avg_cadence_spm: s.averageRunCadenceInStepsPerMinute ?? null,
    device_name: s.deviceName ?? null,
    raw_summary: s,
  };
}

/** Atividade que o usuário excluiu no Gryt: não grava de novo. */
async function isDeleted(id: string): Promise<boolean> {
  const { data } = await admin
    .from('activity_tombstones')
    .select('source_id')
    .eq('source', 'garmin')
    .eq('source_id', id)
    .maybeSingle();
  return !!data;
}

async function upsertActivity(userId: string, id: string, cols: Any) {
  if (await isDeleted(id)) return;
  const { error } = await admin.from('activities').upsert(
    { user_id: userId, source: 'garmin', source_id: id, ...cols, updated_at: new Date().toISOString() },
    { onConflict: 'source,source_id' },
  );
  if (error) throw error;
}

function saveSummary(userId: string, item: Any) {
  return upsertActivity(userId, sourceId(item), summaryColumns(item));
}

async function saveDetails(userId: string, item: Any) {
  const summary = item.summary ?? {};
  await upsertActivity(userId, sourceId(item), {
    ...summaryColumns({ ...summary, activityId: item.activityId }),
    laps: computeLaps(item.laps ?? [], item.samples ?? []),
    route: computeRoute(item.samples ?? []),
  });
}

/** Trajeto GPS simplificado ([[lat, lon], ...], até ~600 pontos), ou null sem GPS. */
function computeRoute(samples: Any[]) {
  const pts: [number, number][] = [];
  for (const s of samples) {
    const lat = s.latitudeInDegree, lon = s.longitudeInDegree;
    if (typeof lat === 'number' && typeof lon === 'number' && (lat !== 0 || lon !== 0)) {
      pts.push([Math.round(lat * 1e6) / 1e6, Math.round(lon * 1e6) / 1e6]);
    }
  }
  if (pts.length < 2) return null;
  const MAX = 600;
  if (pts.length <= MAX) return pts;
  const step = (pts.length - 1) / (MAX - 1);
  return Array.from({ length: MAX }, (_, i) => pts[Math.round(i * step)]);
}

/** Métricas por lap a partir das amostras (a Garmin manda só o início de cada lap). */
function computeLaps(laps: Any[], samples: Any[]) {
  if (!laps.length || !samples.length) return null;
  const starts = laps.map((l) => l.startTimeInSeconds as number).sort((a, b) => a - b);
  return starts.map((start, i) => {
    const end = starts[i + 1] ?? Infinity;
    const ss = samples.filter((s) => s.startTimeInSeconds >= start && s.startTimeInSeconds < end);
    if (!ss.length) return { index: i + 1, start_time: new Date(start * 1000).toISOString() };
    const first = ss[0], last = ss[ss.length - 1];
    const hrs = ss.map((s) => s.heartRate).filter((v) => typeof v === 'number' && v > 0);
    let gain = 0;
    for (let k = 1; k < ss.length; k++) {
      const a = ss[k - 1].elevationInMeters, b = ss[k].elevationInMeters;
      if (typeof a === 'number' && typeof b === 'number' && b > a) gain += b - a;
    }
    const distance =
      typeof last.totalDistanceInMeters === 'number' && typeof first.totalDistanceInMeters === 'number'
        ? last.totalDistanceInMeters - first.totalDistanceInMeters
        : null;
    const duration =
      typeof last.timerDurationInSeconds === 'number' && typeof first.timerDurationInSeconds === 'number'
        ? last.timerDurationInSeconds - first.timerDurationInSeconds
        : last.startTimeInSeconds - first.startTimeInSeconds;
    return {
      index: i + 1,
      start_time: new Date(start * 1000).toISOString(),
      duration_s: duration,
      distance_m: distance,
      avg_speed_mps: distance && duration ? Math.round((distance / duration) * 1000) / 1000 : null,
      avg_hr: hrs.length ? Math.round(hrs.reduce((x, y) => x + y, 0) / hrs.length) : null,
      max_hr: hrs.length ? Math.max(...hrs) : null,
      elevation_gain_m: Math.round(gain * 10) / 10,
    };
  });
}

async function saveFile(userId: string, item: Any) {
  if (String(item.fileType ?? 'FIT').toUpperCase() !== 'FIT' || !item.callbackURL) return;
  const host = new URL(item.callbackURL).hostname;
  if (!host.endsWith('.garmin.com')) throw new Error(`callbackURL fora da Garmin: ${host}`);

  if (await isDeleted(sourceId(item))) return;

  // O arquivo só pode ser baixado uma vez e por tempo limitado.
  const token = await accessTokenFor(userId);
  const res = await garminFetch(token, item.callbackURL);
  if (!res.ok) throw new Error(`download FIT ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());

  const id = sourceId(item);
  const path = `${userId}/garmin-${id}.fit`;
  const { error } = await admin.storage
    .from('activity-files')
    .upload(path, bytes, { contentType: 'application/octet-stream', upsert: true });
  if (error) throw error;

  // Só grava o caminho; se o resumo ainda não chegou, cria a linha com o mínimo.
  const { data: updated, error: upErr } = await admin
    .from('activities')
    .update({ fit_path: path, updated_at: new Date().toISOString() })
    .eq('source', 'garmin')
    .eq('source_id', id)
    .select('id');
  if (upErr) throw upErr;
  if (!updated?.length) {
    await upsertActivity(userId, id, {
      sport: String(item.activityType ?? 'unknown').toLowerCase(),
      name: item.activityName ?? null,
      start_time: new Date(item.startTimeInSeconds * 1000).toISOString(),
      fit_path: path,
    });
  }
}
