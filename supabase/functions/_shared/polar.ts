// Cliente do Polar AccessLink v3 (https://www.polar.com/accesslink-api/).
// OAuth2 com code (sem PKCE), token sem refresh (~1 ano), usuário precisa ser registrado em /v3/users.
// Webhook único por cliente, criado pela função polar-admin; a chave de assinatura fica em polar_settings.
import { admin, HttpError } from './supabase.ts';
import { decodeFit, FIT_EPOCH_OFFSET_S, type FitFields } from './fit.ts';

export const POLAR = {
  authorizeUrl: 'https://flow.polar.com/oauth2/authorization',
  tokenUrl: 'https://polarremote.com/v2/oauth2/token',
  apiBase: 'https://www.polaraccesslink.com',
};

function env(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`Variável de ambiente ausente: ${name}`);
  return v;
}

export const polarConfig = {
  clientId: () => env('POLAR_CLIENT_ID'),
  clientSecret: () => env('POLAR_CLIENT_SECRET'),
  /** URL pública da função polar-auth-callback, igual à cadastrada no admin da Polar. */
  redirectUri: () =>
    Deno.env.get('POLAR_REDIRECT_URI') ?? `${Deno.env.get('SUPABASE_URL')}/functions/v1/polar-auth-callback`,
  webhookUrl: () => `${Deno.env.get('SUPABASE_URL')}/functions/v1/polar-webhook`,
  appRedirect: () => Deno.env.get('APP_POLAR_REDIRECT') ?? 'com.erichamers.gryt://polar',
};

/** Basic auth com as credenciais do cliente (token e endpoints de parceiro, como /v3/webhooks). */
export function clientAuth(): string {
  return `Basic ${btoa(`${polarConfig.clientId()}:${polarConfig.clientSecret()}`)}`;
}

export function randomToken(bytes = 24): string {
  let s = '';
  for (const b of crypto.getRandomValues(new Uint8Array(bytes))) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

type TokenResponse = { access_token: string; token_type: string; expires_in?: number; x_user_id: number };

export async function exchangeCode(code: string): Promise<TokenResponse> {
  const res = await fetch(POLAR.tokenUrl, {
    method: 'POST',
    headers: {
      Authorization: clientAuth(),
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json;charset=UTF-8',
    },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: polarConfig.redirectUri() }),
  });
  if (!res.ok) throw new Error(`Polar token ${res.status}: ${await res.text()}`);
  return await res.json();
}

/** Chamada à API com o token do usuário. */
export async function polarFetch(token: string, path: string, init: RequestInit = {}): Promise<Response> {
  const url = path.startsWith('http') ? path : `${POLAR.apiBase}${path}`;
  return await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });
}

export async function accessTokenFor(userId: string): Promise<string> {
  const { data, error } = await admin.from('polar_tokens').select('access_token').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(409, 'Polar não conectada');
  return data.access_token;
}

export async function userIdForPolarUser(polarUserId: string): Promise<string | null> {
  const { data } = await admin
    .from('polar_connections')
    .select('user_id')
    .eq('polar_user_id', polarUserId)
    .maybeSingle();
  return data?.user_id ?? null;
}

export async function removeConnection(userId: string) {
  await admin.from('polar_tokens').delete().eq('user_id', userId);
  await admin.from('polar_connections').delete().eq('user_id', userId);
}

/** Apaga as atividades vindas da Polar e os arquivos .FIT do usuário. */
export async function deletePolarData(userId: string) {
  const { data: rows } = await admin
    .from('activities')
    .select('fit_path')
    .eq('user_id', userId)
    .eq('source', 'polar');
  const paths = (rows ?? []).map((r) => r.fit_path).filter(Boolean) as string[];
  for (let i = 0; i < paths.length; i += 100) {
    await admin.storage.from('activity-files').remove(paths.slice(i, i + 100));
  }
  await admin.from('activities').delete().eq('user_id', userId).eq('source', 'polar');
}

// ---------- Webhook ----------

export async function getSetting(key: string): Promise<string | null> {
  const { data } = await admin.from('polar_settings').select('value').eq('key', key).maybeSingle();
  return data?.value ?? null;
}

export async function setSetting(key: string, value: string) {
  const { error } = await admin
    .from('polar_settings')
    .upsert({ key, value, updated_at: new Date().toISOString() });
  if (error) throw error;
}

/** Confere a assinatura (HMAC-SHA256 em hex do corpo cru) do header Polar-Webhook-Signature. */
export async function validSignature(body: string, signature: string | null, secret: string): Promise<boolean> {
  if (!signature) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)));
  const hex = Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
  const sig = signature.trim().toLowerCase();
  if (sig.length !== hex.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

// ---------- Exercício -> linha de activities ----------

// deno-lint-ignore no-explicit-any
type Any = Record<string, any>;

/** "PT1H2M3.5S" -> segundos. */
export function isoDurationS(d: unknown): number | null {
  if (typeof d !== 'string') return null;
  const m = d.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?$/);
  if (!m) return null;
  const [, days, h, min, s] = m;
  return Math.round(Number(days ?? 0) * 86400 + Number(h ?? 0) * 3600 + Number(min ?? 0) * 60 + Number(s ?? 0));
}

/** start_time vem no horário local, sem fuso; start_time_utc_offset é em minutos. */
function startUtc(ex: Any): { iso: string; offsetS: number | null } {
  const offsetMin = typeof ex.start_time_utc_offset === 'number' ? ex.start_time_utc_offset : null;
  const localAsUtc = Date.parse(`${String(ex.start_time).replace(/Z$/, '')}Z`);
  const ms = localAsUtc - (offsetMin ?? 0) * 60_000;
  return { iso: new Date(ms).toISOString(), offsetS: offsetMin === null ? null : offsetMin * 60 };
}

export function summaryColumns(ex: Any) {
  const start = startUtc(ex);
  const duration = isoDurationS(ex.duration);
  const distance = typeof ex.distance === 'number' ? ex.distance : null;
  const device = typeof ex.device === 'string' && ex.device ? ex.device : null;
  return {
    sport: String(ex.detailed_sport_info ?? ex.sport ?? 'unknown').toLowerCase(),
    name: null,
    start_time: start.iso,
    utc_offset_s: start.offsetS,
    duration_s: duration,
    distance_m: distance,
    avg_speed_mps: distance && duration ? Math.round((distance / duration) * 1000) / 1000 : null,
    avg_hr: ex.heart_rate?.average ?? null,
    max_hr: ex.heart_rate?.maximum ?? null,
    calories: ex.calories ?? null,
    // A Polar pede crédito como fonte dos dados: o nome do relógio sempre começa com "Polar".
    device_name: device ? (/^polar/i.test(device) ? device : `Polar ${device}`) : 'Polar',
    raw_summary: ex,
  };
}

const SESSION = 18;
const LAP = 19;
const RECORD = 20;

function f(m: FitFields | undefined, num: number, scale = 1, offset = 0): number | null {
  const v = m?.[num];
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return v / scale + offset;
}
const firstOf = (...vs: (number | null)[]) => vs.find((v) => v !== null) ?? null;
const round = (v: number | null, k = 1) => (v === null ? null : Math.round(v * k) / k);

/** Colunas extras a partir do .FIT: elevação, cadência, velocidades, laps e trajeto. */
export function fitColumns(bytes: Uint8Array): Any {
  const msgs = decodeFit(bytes, [SESSION, LAP, RECORD]);
  const s = msgs[SESSION][0];
  const cad = f(s, 18);
  const out: Any = {
    moving_duration_s: round(f(s, 59, 1000)),
    max_speed_mps: round(firstOf(f(s, 125, 1000), f(s, 15, 1000)), 1000),
    elevation_gain_m: f(s, 22),
    elevation_loss_m: f(s, 23),
    avg_cadence_spm: cad === null ? null : round((cad + (f(s, 92, 128) ?? 0)) * 2, 10),
  };
  for (const k of Object.keys(out)) if (out[k] === null) delete out[k];

  const laps = msgs[LAP].map((l, i) => {
    const start = f(l, 2);
    const duration = f(l, 8, 1000);
    const distance = f(l, 9, 100);
    return {
      index: i + 1,
      start_time: start === null ? null : new Date((start + FIT_EPOCH_OFFSET_S) * 1000).toISOString(),
      duration_s: round(duration, 10),
      distance_m: round(distance, 10),
      avg_speed_mps: round(
        firstOf(f(l, 110, 1000), f(l, 13, 1000), distance && duration ? distance / duration : null),
        1000,
      ),
      avg_hr: f(l, 15),
      max_hr: f(l, 16),
      elevation_gain_m: f(l, 21),
    };
  });
  if (laps.length) out.laps = laps;

  const pts: [number, number][] = [];
  const SEMI = 180 / 2 ** 31;
  for (const r of msgs[RECORD]) {
    const lat = f(r, 0), lon = f(r, 1);
    if (lat !== null && lon !== null && (lat !== 0 || lon !== 0)) {
      pts.push([Math.round(lat * SEMI * 1e6) / 1e6, Math.round(lon * SEMI * 1e6) / 1e6]);
    }
  }
  if (pts.length >= 2) {
    const MAX = 600;
    out.route =
      pts.length <= MAX ? pts : Array.from({ length: MAX }, (_, i) => pts[Math.round((i * (pts.length - 1)) / (MAX - 1))]);
  }
  return out;
}
