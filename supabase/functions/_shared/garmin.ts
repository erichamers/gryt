// Cliente da API da Garmin (Connect Developer Program, nível Starter).
// Endpoints conforme o guia OAuth2 PKCE da Garmin. Conferir o resto contra as specs do portal
// (Activity API e Training API V2) quando o acesso for aprovado.
import { admin, HttpError } from './supabase.ts';

export const GARMIN = {
  authorizeUrl: 'https://connect.garmin.com/oauth2Confirm',
  tokenUrl: 'https://connectapi.garmin.com/di-oauth2-service/oauth/token',
  apiBase: 'https://apis.garmin.com',
};

function env(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`Variável de ambiente ausente: ${name}`);
  return v;
}

export const config = {
  clientId: () => env('GARMIN_CLIENT_ID'),
  clientSecret: () => env('GARMIN_CLIENT_SECRET'),
  /** URL pública da função garmin-auth-callback, igual à cadastrada no portal da Garmin. */
  redirectUri: () => env('GARMIN_REDIRECT_URI'),
  /** Deep link de volta ao app, ex.: com.erichamers.gryt://garmin */
  appRedirect: () => Deno.env.get('APP_GARMIN_REDIRECT') ?? 'com.erichamers.gryt://garmin',
  /** Segredo na URL do webhook (?token=...), para rejeitar chamadas que não vêm da Garmin. */
  webhookToken: () => env('GARMIN_WEBHOOK_TOKEN'),
};

// ---------- PKCE ----------

function base64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function randomToken(bytes = 48): string {
  return base64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function codeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

// ---------- Tokens ----------

type TokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  refresh_token_expires_in?: number;
};

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(GARMIN.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.clientId(),
      client_secret: config.clientSecret(),
      ...params,
    }),
  });
  if (!res.ok) throw new Error(`Garmin token ${res.status}: ${await res.text()}`);
  return await res.json();
}

export function exchangeCode(code: string, verifier: string) {
  return tokenRequest({
    grant_type: 'authorization_code',
    code,
    code_verifier: verifier,
    redirect_uri: config.redirectUri(),
  });
}

// A Garmin recomenda renovar pelo menos 600 s antes de expirar.
const EXPIRY_SKEW_MS = 600_000;

export async function saveTokens(userId: string, t: TokenResponse) {
  const now = Date.now();
  const { error } = await admin.from('garmin_tokens').upsert({
    user_id: userId,
    access_token: t.access_token,
    refresh_token: t.refresh_token,
    access_expires_at: new Date(now + t.expires_in * 1000).toISOString(),
    refresh_expires_at: t.refresh_token_expires_in
      ? new Date(now + t.refresh_token_expires_in * 1000).toISOString()
      : null,
    updated_at: new Date(now).toISOString(),
  });
  if (error) throw error;
}

/** Access token válido do usuário, renovando se estiver perto de expirar. */
export async function accessTokenFor(userId: string): Promise<string> {
  const { data, error } = await admin
    .from('garmin_tokens')
    .select('access_token, refresh_token, access_expires_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(409, 'Garmin não conectada');

  if (new Date(data.access_expires_at).getTime() - EXPIRY_SKEW_MS > Date.now()) {
    return data.access_token;
  }
  const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: data.refresh_token });
  await saveTokens(userId, t);
  return t.access_token;
}

/** Chamada autenticada à API da Garmin. */
export async function garminFetch(
  accessToken: string,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const url = path.startsWith('http') ? path : `${GARMIN.apiBase}${path}`;
  return await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });
}

export async function garminJson<T>(accessToken: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await garminFetch(accessToken, path, init);
  if (!res.ok) throw new Error(`Garmin ${init.method ?? 'GET'} ${path} ${res.status}: ${await res.text()}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

/** Normaliza a lista de permissões da Garmin (array puro ou objeto com `permissions`) para text[]. */
export function toPermissionList(raw: unknown): string[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { permissions?: unknown }).permissions)
      ? (raw as { permissions: unknown[] }).permissions
      : [];
  return list.filter((p): p is string => typeof p === 'string');
}

/** Busca o usuário do Gryt dono de um userId da Garmin (usado pelo webhook). */
export async function userIdForGarminUser(garminUserId: string): Promise<string | null> {
  const { data } = await admin
    .from('garmin_connections')
    .select('user_id')
    .eq('garmin_user_id', garminUserId)
    .maybeSingle();
  return data?.user_id ?? null;
}

/** Apaga a conexão local (tokens + status). Atividades são apagadas à parte, se pedido. */
export async function removeConnection(userId: string) {
  await admin.from('garmin_tokens').delete().eq('user_id', userId);
  await admin.from('garmin_connections').delete().eq('user_id', userId);
}

/** Apaga as atividades vindas da Garmin e os arquivos .FIT do usuário. */
export async function deleteGarminData(userId: string) {
  const { data: rows } = await admin
    .from('activities')
    .select('fit_path')
    .eq('user_id', userId)
    .eq('source', 'garmin');
  const paths = (rows ?? []).map((r) => r.fit_path).filter(Boolean) as string[];
  for (let i = 0; i < paths.length; i += 100) {
    await admin.storage.from('activity-files').remove(paths.slice(i, i + 100));
  }
  await admin.from('activities').delete().eq('user_id', userId).eq('source', 'garmin');
}
