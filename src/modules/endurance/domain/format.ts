// Formatação de métricas de corrida para exibição.

const DASH = '—';

/** 3725 → "1:02:05"; 754 → "12:34". */
export function formatDuration(s: number | null): string {
  if (s === null || s <= 0) return DASH;
  const t = Math.round(s);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = String(t % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** Metros → km com 2 casas ("10,02"). */
export function formatKm(m: number | null): string {
  if (m === null || m <= 0) return DASH;
  return (m / 1000).toFixed(2).replace('.', ',');
}

/** Velocidade (m/s) → pace "4:28". */
export function formatPaceFromSpeed(mps: number | null): string {
  if (mps === null || mps <= 0) return DASH;
  const t = Math.round(1000 / mps);
  if (t >= 60 * 60) return DASH;
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

export function formatInt(v: number | null): string {
  return v === null || v <= 0 ? DASH : String(Math.round(v));
}

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** Hora local da atividade (fuso do relógio na hora da corrida). */
function localDate(startTime: string, utcOffsetS: number | null): Date {
  return new Date(new Date(startTime).getTime() + (utcOffsetS ?? -3 * 3600) * 1000);
}

/** "sáb, 5 dez · 21:59" */
export function formatActivityDate(startTime: string, utcOffsetS: number | null): string {
  const d = localDate(startTime, utcOffsetS);
  const time = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  return `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} · ${time}`;
}

/** "SÁB 5 DEZ 2026" para o cabeçalho do resumo. */
export function formatActivityDay(startTime: string, utcOffsetS: number | null): string {
  const d = localDate(startTime, utcOffsetS);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`.toUpperCase();
}

export function formatActivityTime(startTime: string, utcOffsetS: number | null): string {
  const d = localDate(startTime, utcOffsetS);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}
