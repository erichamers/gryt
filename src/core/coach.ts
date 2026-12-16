import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

// Vínculo treinador–aluno (tabelas coach_*, funções no banco em supabase/migrations/*_coach.sql).
// Fica na base comum porque corrida e força também precisam: o selo "TREINADOR · NOME" nos cards
// e as telas do treinador abertas para um aluno.

/** Aluno aberto pelo treinador. Telas e dados de corrida e força recebem isto para agir no calendário dele. */
export type StudentRef = {
  id: string;
  /** Apelido dado pelo treinador ou, sem apelido, o nome da conta. */
  name: string;
  avatarUrl?: string | null;
  /** Nome da conta do aluno (placeholder do apelido). */
  accountName?: string;
  nickname?: string | null;
};

export type Person = {
  id: string;
  name: string;
  avatarUrl: string | null;
  since: string;
  /** Só na lista de alunos: nome da conta e apelido dado pelo treinador. */
  accountName?: string;
  nickname?: string | null;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toPerson = (id: string, r: any): Person => ({
  id,
  name: r.name ?? '',
  avatarUrl: r.avatar_url ?? null,
  since: r.since ?? '',
  accountName: r.account_name ?? undefined,
  nickname: r.nickname ?? null,
});

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';

// ---------- Aluno ----------

let coachCache: Promise<Person | null> | null = null;

/** Treinador do usuário (null sem treinador). Guardado até entrar ou sair de um treinador. */
export function fetchMyCoach(): Promise<Person | null> {
  coachCache ??= (async () => {
    const { data, error } = await supabase.rpc('my_coach');
    if (error) throw error;
    const r = Array.isArray(data) ? data[0] : null;
    return r ? toPerson(r.coach_id, r) : null;
  })();
  coachCache.catch(() => (coachCache = null));
  return coachCache;
}

/** Rótulo do card de um treino agendado pelo treinador ("TREINADOR · ERIC"). */
export async function coachLabel(): Promise<string | null> {
  const c = await fetchMyCoach().catch(() => null);
  return c ? `TREINADOR · ${firstName(c.name).toUpperCase()}` : null;
}

/** Rótulo dos cards de treino agendado pelo treinador (null sem treinador). */
export function useCoachLabel(): string | null {
  const [label, setLabel] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    coachLabel().then((l) => alive && setLabel(l));
    return () => {
      alive = false;
    };
  }, []);
  return label;
}

export async function fetchInvite(code: string): Promise<Person | null> {
  const { data, error } = await supabase.rpc('coach_invite_info', { p_code: code });
  if (error) throw error;
  const r = Array.isArray(data) ? data[0] : null;
  return r ? toPerson(r.coach_id, r) : null;
}

export async function acceptInvite(code: string): Promise<void> {
  const { error } = await supabase.rpc('coach_accept', { p_code: code });
  coachCache = null;
  if (error) throw error;
}

export async function leaveCoach(): Promise<void> {
  const { error } = await supabase.rpc('coach_leave');
  coachCache = null;
  if (error) throw error;
}

// ---------- Treinador ----------

export async function fetchStudents(): Promise<Person[]> {
  const { data, error } = await supabase.rpc('coach_students');
  if (error) throw error;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((data ?? []) as any[]).map((r) => toPerson(r.student_id, r));
}

/** Apelido do aluno, visto só pelo treinador. Vazio volta ao nome da conta. */
export async function setStudentNickname(studentId: string, nickname: string): Promise<void> {
  const { error } = await supabase.rpc('coach_set_nickname', { p_student: studentId, p_nickname: nickname });
  if (error) throw error;
}

/** Link de convite do treinador (o mesmo para todos os alunos). */
export async function fetchInviteLink(): Promise<string> {
  const { data, error } = await supabase.rpc('coach_invite_code');
  if (error) throw error;
  return `https://gryt.com.br/c/?${data}`;
}

/** Código no link de convite: https://gryt.com.br/c/?K7M2QX ou com.erichamers.gryt://convite/K7M2QX. */
export function inviteCodeFrom(url: string | null): string | null {
  if (!url) return null;
  const m = /gryt\.com\.br\/c\/?\?([A-Z0-9]{6})/i.exec(url) ?? /:\/\/convite\/([A-Z0-9]{6})/i.exec(url);
  return m ? m[1].toUpperCase() : null;
}

// ---------- Convite chegando ao app ----------

// O link de convite pode chegar com o app no login (as abas, que abrem a tela Aceitar, ainda não existem).
// captureInviteLinks (no App, desde a abertura) guarda o código até alguém ouvir com onInvite.
let pendingInvite: string | null = null;
let inviteListener: ((code: string) => void) | null = null;
let capturing = false;

function receiveInvite(url: string | null) {
  const code = inviteCodeFrom(url);
  if (!code) return;
  if (inviteListener) inviteListener(code);
  else pendingInvite = code;
}

/** Começa a ouvir links de convite. Chamar uma vez, na abertura do app, antes do login. */
export function captureInviteLinks(): void {
  if (capturing) return;
  capturing = true;
  Linking.getInitialURL().then(receiveInvite).catch(() => {});
  Linking.addEventListener('url', (e) => receiveInvite(e.url));
}

/** Recebe os convites (o guardado antes do login e os próximos). Devolve a função que para de ouvir. */
export function onInvite(fn: (code: string) => void): () => void {
  inviteListener = fn;
  if (pendingInvite) {
    const code = pendingInvite;
    pendingInvite = null;
    fn(code);
  }
  return () => {
    if (inviteListener === fn) inviteListener = null;
  };
}

const DEFERRED_KEY = 'gryt.coachInviteClaimed';

/** Convite aberto no navegador antes de instalar o app (mesma rede, últimas 2 horas). Consulta uma vez por instalação. */
export async function claimDeferredInvite(): Promise<string | null> {
  if (await AsyncStorage.getItem(DEFERRED_KEY)) return null;
  const { data, error } = await supabase.functions.invoke<{ code: string | null }>('coach-invite', { body: { claim: true } });
  if (error) throw error;
  await AsyncStorage.setItem(DEFERRED_KEY, '1');
  return data?.code ?? null;
}
