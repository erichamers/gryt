import { supabase } from '../../../core/supabase';

// Perfil do atleta: dados físicos (opcionais) e limiares usados pelos alvos em % dos treinos.
// Fica na tabela athlete_profiles do Supabase (uma linha por usuário). Todos os campos são opcionais.
export type Sex = 'male' | 'female';

export type AthleteProfile = {
  /** ISO 'AAAA-MM-DD' */
  birthDate: string | null;
  sex: Sex | null;
  weightKg: number | null;
  heightCm: number | null;
  maxHr: number | null;
  thresholdHr: number | null;
  /** Pace de limiar em segundos por km. */
  thresholdPaceSPerKm: number | null;
};

export const EMPTY_PROFILE: AthleteProfile = {
  birthDate: null,
  sex: null,
  weightKg: null,
  heightCm: null,
  maxHr: null,
  thresholdHr: null,
  thresholdPaceSPerKm: null,
};

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export async function fetchAthleteProfile(): Promise<AthleteProfile> {
  const { data, error } = await supabase
    .from('athlete_profiles')
    .select('birth_date, sex, weight_kg, height_cm, max_hr, threshold_hr, threshold_pace_s_per_km')
    .maybeSingle();
  if (error) throw error;
  if (!data) return EMPTY_PROFILE;
  return {
    birthDate: data.birth_date,
    sex: data.sex,
    weightKg: num(data.weight_kg),
    heightCm: num(data.height_cm),
    maxHr: num(data.max_hr),
    thresholdHr: num(data.threshold_hr),
    thresholdPaceSPerKm: num(data.threshold_pace_s_per_km),
  };
}

export async function saveAthleteProfile(p: AthleteProfile): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error('Sem sessão');
  const { error } = await supabase.from('athlete_profiles').upsert({
    user_id: auth.user.id,
    birth_date: p.birthDate,
    sex: p.sex,
    weight_kg: p.weightKg,
    height_cm: p.heightCm,
    max_hr: p.maxHr,
    threshold_hr: p.thresholdHr,
    threshold_pace_s_per_km: p.thresholdPaceSPerKm,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

// ---------- Pace ----------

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

// ---------- Números inteiros (FC, altura) ----------

/** "172" -> 172. Retorna null se vazio, NaN se inválido. */
export function parseInteger(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  return /^\d{1,3}$/.test(t) ? Number(t) : NaN;
}

export const maskInteger = (input: string) => input.replace(/\D/g, '').slice(0, 3);

// ---------- Peso (decimal com vírgula) ----------

/** Só números e uma vírgula com uma casa: "72,5". Aceita ponto e troca por vírgula. */
export function maskDecimal(input: string): string {
  const clean = input.replace('.', ',').replace(/[^\d,]/g, '');
  const [int, ...rest] = clean.split(',');
  const intPart = int.slice(0, 3);
  return rest.length ? `${intPart},${rest.join('').slice(0, 1)}` : intPart;
}

export function parseDecimal(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

export const formatDecimal = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));

// ---------- Data de nascimento ----------

/** Máscara DD/MM/AAAA: o usuário só digita números. */
export function maskDate(input: string): string {
  const d = input.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

export const INVALID = 'invalid' as const;

/** "15/03/1990" -> "1990-03-15". Retorna null se vazio, INVALID se inválida ou fora de 1900..hoje. */
export function parseDate(text: string): string | null | typeof INVALID {
  const t = text.trim();
  if (!t) return null;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
  if (!m) return INVALID;
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  if (!valid || year < 1900 || date.getTime() > Date.now()) return INVALID;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/** "1990-03-15" -> "15/03/1990" */
export function formatDate(iso: string | null): string {
  if (!iso) return '';
  const [y, mo, d] = iso.split('-');
  return `${d}/${mo}/${y}`;
}

/** Idade em anos completos a partir da data ISO. */
export function ageFrom(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
  return age;
}
