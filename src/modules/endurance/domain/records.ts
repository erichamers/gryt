import { formatDuration } from './format';

/** Tempo de recorde: "22:41", "1:49:32". */
export const formatRecordTime = (s: number) => formatDuration(s);

/** Pace médio do trecho: "4:32". */
export function formatRecordPace(s: number, meters: number): string {
  const t = Math.round((s / meters) * 1000);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

/** Quanto melhorou: "−0:21". */
export function formatImprovement(prevS: number, s: number): string {
  return `−${formatDuration(Math.max(1, Math.round(prevS) - Math.round(s)))}`;
}

/** Trecho em km: "KM 7,4 – 12,4". */
export function formatSegment(from: number, to: number): string {
  const km = (m: number) => (m / 1000).toFixed(1).replace('.', ',');
  return `KM ${km(from)} – ${km(to)}`;
}

/** Recorde batido nos últimos 7 dias (tempo em laranja no Perfil). */
export function isRecent(startTime: string, now = Date.now()): boolean {
  return now - new Date(startTime).getTime() < 7 * 86400000;
}
