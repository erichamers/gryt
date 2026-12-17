const WEEKDAYS = ['DOMINGO', 'SEGUNDA', 'TERÇA', 'QUARTA', 'QUINTA', 'SEXTA', 'SÁBADO'];
const MONTHS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

/**
 * Linha de data acima do título, igual em todas as telas e módulos:
 * "QUARTA, 10 DEZ", "QUARTA, 10 DEZ · 07:12", ano só quando não é o atual ("SEXTA, 5 DEZ 2025").
 */
export function formatDayLine(day: string, time?: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const year = y !== new Date().getFullYear() ? ` ${y}` : '';
  return `${WEEKDAYS[date.getDay()]}, ${d} ${MONTHS[m - 1]}${year}${time ? ` · ${time}` : ''}`;
}

const WEEKDAYS_TEXT = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MONTHS_TEXT = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

/** Dia por extenso dentro de frase ou aviso: "quarta, 10 de dezembro", ano só quando não é o atual. */
export function formatDayText(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const year = y !== new Date().getFullYear() ? ` de ${y}` : '';
  return `${WEEKDAYS_TEXT[date.getDay()]}, ${d} de ${MONTHS_TEXT[m - 1]}${year}`;
}

/** Dia curto em lista: "13 DEZ", ano só quando não é o atual ("21 SET 2025"). */
export function formatShortDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const year = y !== new Date().getFullYear() ? ` ${y}` : '';
  return `${String(d).padStart(2, '0')} ${MONTHS[m - 1]}${year}`;
}
