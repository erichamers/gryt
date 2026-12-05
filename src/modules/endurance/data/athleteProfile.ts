import { supabase } from '../../../core/supabase';

// Perfil do atleta: limiares usados pelos alvos em % dos treinos.
// Fica na tabela athlete_profiles do Supabase (uma linha por usuário).
export type AthleteProfile = {
  maxHr: number | null;
  thresholdHr: number | null;
  /** Pace de limiar em segundos por km. */
  thresholdPaceSPerKm: number | null;
};

export const EMPTY_PROFILE: AthleteProfile = { maxHr: null, thresholdHr: null, thresholdPaceSPerKm: null };

export async function fetchAthleteProfile(): Promise<AthleteProfile> {
  const { data, error } = await supabase
    .from('athlete_profiles')
    .select('max_hr, threshold_hr, threshold_pace_s_per_km')
    .maybeSingle();
  if (error) throw error;
  if (!data) return EMPTY_PROFILE;
  return {
    maxHr: data.max_hr,
    thresholdHr: data.threshold_hr,
    thresholdPaceSPerKm: data.threshold_pace_s_per_km === null ? null : Number(data.threshold_pace_s_per_km),
  };
}

export async function saveAthleteProfile(p: AthleteProfile): Promise<void> {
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
