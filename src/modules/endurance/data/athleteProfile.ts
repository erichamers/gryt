import { supabase } from '../../../core/supabase';
import {
  DEFAULT_HR_METHOD,
  DEFAULT_PACE_METHOD,
  HR_METHODS,
  PACE_METHODS,
  type HrZoneMethod,
  type PaceZoneMethod,
} from '../domain/zones';

// Perfil do atleta: limiares usados pelos alvos em % dos treinos.
// Fica na tabela athlete_profiles do Supabase (uma linha por usuário).
export type AthleteProfile = {
  maxHr: number | null;
  thresholdHr: number | null;
  /** Pace de limiar em segundos por km. */
  thresholdPaceSPerKm: number | null;
};

export type ZoneMethods = { hr: HrZoneMethod; pace: PaceZoneMethod };

export const EMPTY_PROFILE: AthleteProfile = { maxHr: null, thresholdHr: null, thresholdPaceSPerKm: null };
export const DEFAULT_METHODS: ZoneMethods = { hr: DEFAULT_HR_METHOD, pace: DEFAULT_PACE_METHOD };

// Com studentId: o treinador lendo e alterando o perfil do aluno (funções coach_* conferem o vínculo).

export async function fetchAthleteProfile(studentId?: string): Promise<{ profile: AthleteProfile; methods: ZoneMethods }> {
  if (studentId) {
    const day = new Date().toISOString().slice(0, 10);
    const { data, error } = await supabase.rpc('coach_student_endurance', { p_student: studentId, p_from: day, p_to: day });
    if (error) throw error;
    return profileFromRow(data?.profile ?? null);
  }
  // select('*') para não quebrar se alguma coluna nova ainda não existir no banco.
  const { data, error } = await supabase.from('athlete_profiles').select('*').maybeSingle();
  if (error) throw error;
  return profileFromRow(data);
}

/** Linha de athlete_profiles (ou null) para perfil + metodologia de zonas. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function profileFromRow(data: any): { profile: AthleteProfile; methods: ZoneMethods } {
  if (!data) return { profile: EMPTY_PROFILE, methods: DEFAULT_METHODS };
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    profile: {
      maxHr: num(data.max_hr),
      thresholdHr: num(data.threshold_hr),
      thresholdPaceSPerKm: num(data.threshold_pace_s_per_km),
    },
    methods: {
      hr: HR_METHODS.some((m) => m.id === data.hr_zone_method) ? data.hr_zone_method : DEFAULT_HR_METHOD,
      pace: PACE_METHODS.some((m) => m.id === data.pace_zone_method) ? data.pace_zone_method : DEFAULT_PACE_METHOD,
    },
  };
}

async function saveStudentProfile(studentId: string, patch: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.rpc('coach_save_student_profile', { p_student: studentId, p_patch: patch });
  if (error) throw error;
}

export async function saveZoneMethods(methods: ZoneMethods, studentId?: string): Promise<void> {
  if (studentId) return saveStudentProfile(studentId, { hr_zone_method: methods.hr, pace_zone_method: methods.pace });
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error('Sem sessão');
  const { error } = await supabase.from('athlete_profiles').upsert({
    user_id: auth.user.id,
    hr_zone_method: methods.hr,
    pace_zone_method: methods.pace,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function saveAthleteProfile(p: AthleteProfile, studentId?: string): Promise<void> {
  if (studentId)
    return saveStudentProfile(studentId, {
      max_hr: p.maxHr,
      threshold_hr: p.thresholdHr,
      threshold_pace_s_per_km: p.thresholdPaceSPerKm,
    });
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error('Sem sessão');
  const { error } = await supabase.from('athlete_profiles').upsert({
    user_id: auth.user.id,
    max_hr: p.maxHr,
    threshold_hr: p.thresholdHr,
    threshold_pace_s_per_km: p.thresholdPaceSPerKm,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

/** "4:30" -> 270; "5" -> 300 (só minutos). Retorna null se vazio, NaN se inválido. */
export function parsePace(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  if (/^\d{1,2}$/.test(t)) return Number(t) * 60;
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
}

/** Máscara do pace: o usuário só digita números e o ":" entra sozinho. "428" -> "4:28", "1005" -> "10:05". */
export function maskPace(input: string): string {
  const digits = input.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${String(Number(digits.slice(0, -2)))}:${digits.slice(-2)}`;
}

/** 270 -> "4:30" */
export function formatPace(sPerKm: number | null): string {
  if (sPerKm === null) return '';
  const total = Math.round(sPerKm);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** "172" -> 172. Retorna null se vazio, NaN se inválido. */
export function parseBpm(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  return /^\d{2,3}$/.test(t) ? Number(t) : NaN;
}
