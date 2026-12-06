// Datas do calendário. Um dia é identificado por "AAAA-MM-DD" no horário local.

export type DayKey = string;

export const WEEKDAY_LABELS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']; // semana começa na segunda
export const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function pad(n: number) {
  return String(n).padStart(2, '0');
}

export function keyOf(year: number, month: number, day: number): DayKey {
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

/** Dia local de hoje. */
export function todayKey(): DayKey {
  const d = new Date();
  return keyOf(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Dia em que a atividade aconteceu, no fuso do relógio na hora da corrida. */
export function activityDayKey(startTime: string, utcOffsetS: number | null): DayKey {
  const d = new Date(new Date(startTime).getTime() + (utcOffsetS ?? -3 * 3600) * 1000);
  return keyOf(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export type GridDay = { key: DayKey; day: number; inMonth: boolean };

/** Semanas (segunda a domingo) que cobrem o mês. */
export function monthGrid(year: number, month: number): GridDay[][] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7; // segunda = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const weeks: GridDay[][] = [];
  let cursor = new Date(year, month, 1 - lead);
  while (weeks.length === 0 || cursor.getMonth() === month) {
    const week: GridDay[] = [];
    for (let i = 0; i < 7; i++) {
      week.push({
        key: keyOf(cursor.getFullYear(), cursor.getMonth(), cursor.getDate()),
        day: cursor.getDate(),
        inMonth: cursor.getMonth() === month,
      });
      cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1);
    }
    weeks.push(week);
    if (weeks.length * 7 - lead >= daysInMonth) break;
  }
  return weeks;
}

/** Intervalo UTC (com folga de um dia) para buscar as atividades da grade. */
export function gridRange(weeks: GridDay[][]): { from: string; to: string } {
  const [fy, fm, fd] = weeks[0][0].key.split('-').map(Number);
  const [ly, lm, ld] = weeks[weeks.length - 1][6].key.split('-').map(Number);
  return {
    from: new Date(Date.UTC(fy, fm - 1, fd - 1)).toISOString(),
    to: new Date(Date.UTC(ly, lm - 1, ld + 2)).toISOString(),
  };
}

/** "sábado, 5 de dezembro" */
export function formatDayTitle(key: DayKey): string {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const weekday = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][date.getDay()];
  return `${weekday}, ${d} de ${MONTH_NAMES[m - 1].toLowerCase()}`;
}

/** Os 7 dias (segunda a domingo) da semana que contém `key`. */
export function weekOf(key: DayKey): DayKey[] {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const monday = new Date(y, m - 1, d - ((date.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    return keyOf(x.getFullYear(), x.getMonth(), x.getDate());
  });
}

/** Intervalo UTC (com folga de um dia) que cobre uma lista de dias consecutivos. */
export function daysRange(days: DayKey[]): { from: string; to: string } {
  const [fy, fm, fd] = days[0].split('-').map(Number);
  const [ly, lm, ld] = days[days.length - 1].split('-').map(Number);
  return {
    from: new Date(Date.UTC(fy, fm - 1, fd - 1)).toISOString(),
    to: new Date(Date.UTC(ly, lm - 1, ld + 2)).toISOString(),
  };
}
