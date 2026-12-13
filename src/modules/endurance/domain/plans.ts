// Planos prontos: pacotes de treinos estruturados que o atleta agenda de uma vez no calendário.
// Montados pelo Gryt com métodos conhecidos (nenhum leva nome de terceiros):
// - 0 a 5K: corrida e caminhada progressiva em 9 semanas, 3 treinos por semana (método Couch to 5K).
// - 5 a 10K: 8 semanas de iniciante (progressão tipo Higdon/Daniels): um leve, um com variação de
//   ritmo e um longão que cresce ~10% por semana; semana 4 mais leve, semana 8 de polimento.
// Alvos em % da FC máxima (o dado do perfil que mais gente tem). Sem FC máxima no perfil, os alvos
// viram Livre ao agendar (materialize), senão o envio ao relógio falharia.

import type { DayKey } from './calendar';
import { resolveTarget, type Context, type StepTarget, type WorkoutBlock, type WorkoutStep } from './workout';

export type PlanWorkout = { name: string; steps: WorkoutBlock[] };
export type Plan = {
  id: string;
  name: string;
  /** Treinos de cada semana, na ordem em que são feitos. */
  weeks: PlanWorkout[][];
  /** Dias da semana sugeridos (0 = segunda … 6 = domingo). */
  defaultDays: number[];
  /** Etiqueta de nível no card ("INICIANTE"). */
  level: string;
  description: string;
  method: string;
};

// ---------- Montagem ----------

let seq = 0;
const sid = () => `p${(seq++).toString(36)}`;

const OPEN: StepTarget = { type: 'open' };
const hr = (low: number, high: number): StepTarget => ({ type: 'pct_max_hr', low, high });
const EASY = hr(65, 78);
const MODERATE = hr(80, 87);
const HARD = hr(88, 94);

const step = (name: string, sec: number, target: StepTarget = OPEN): WorkoutStep => ({
  id: sid(),
  kind: 'step',
  name,
  duration: { type: 'time', seconds: sec },
  target,
});
const dist = (name: string, meters: number, target: StepTarget = OPEN): WorkoutStep => ({
  id: sid(),
  kind: 'step',
  name,
  duration: { type: 'distance', meters },
  target,
});
const rep = (count: number, ...steps: WorkoutStep[]): WorkoutBlock => ({ id: sid(), kind: 'repeat', count, steps });

const m = (min: number) => min * 60;

// "1'30\"" a partir de segundos.
function clock(sec: number): string {
  const mm = Math.floor(sec / 60);
  const ss = sec % 60;
  return ss ? `${mm}'${String(ss).padStart(2, '0')}"` : `${mm}'`;
}

// ---------- 0 a 5K ----------

const walk = (sec: number) => step('Caminhada', sec);
const run = (sec: number) => step('Corrida', sec);

/** Caminhada de 5' no início e 3' no fim, como todo treino do plano. */
const c25 = (name: string, ...main: WorkoutBlock[]): PlanWorkout => ({ name, steps: [walk(m(5)), ...main, walk(m(3))] });
const intervals = (r: number, w: number, n: number) =>
  c25(`${n}× corre ${clock(r)} · caminha ${clock(w)}`, rep(n, run(r), walk(w)));
const continuous = (min: number) => c25(`Corre ${min}'`, run(m(min)));
const same = (w: PlanWorkout): PlanWorkout[] => [w, w, w];

const C25K: Plan = {
  id: '0-5k',
  name: '0 a 5K',
  defaultDays: [1, 3, 5],
  level: 'INICIANTE',
  description: 'Para quem está começando do zero. Alterna corrida e caminhada até correr 30 minutos sem parar e fechar os primeiros 5 km.',
  method: 'Método corrida e caminhada progressiva',
  weeks: [
    same(intervals(60, 90, 8)),
    same(intervals(90, 120, 6)),
    same(
      c25(
        "Corre 1'30\" e 3' · caminha",
        rep(2, run(90), walk(90), run(m(3)), walk(m(3))),
      ),
    ),
    same(
      c25(
        "Corre 3' e 5' · caminha",
        run(m(3)),
        walk(90),
        run(m(5)),
        walk(150),
        run(m(3)),
        walk(90),
        run(m(5)),
      ),
    ),
    [
      c25("3× corre 5' · caminha 3'", rep(3, run(m(5)), walk(m(3)))),
      c25("Corre 8' · caminha 5' · corre 8'", run(m(8)), walk(m(5)), run(m(8))),
      continuous(20),
    ],
    [
      c25("Corre 5', 8' e 5' · caminha 3'", run(m(5)), walk(m(3)), run(m(8)), walk(m(3)), run(m(5))),
      c25("Corre 10' · caminha 3' · corre 10'", run(m(10)), walk(m(3)), run(m(10))),
      continuous(25),
    ],
    same(continuous(25)),
    same(continuous(28)),
    [continuous(30), continuous(30), c25('Teste 5 km', dist('Corrida', 5000))],
  ],
};

// ---------- 5 a 10K ----------

const warm = () => step('Aquecimento', m(10), EASY);
const cool = () => step('Desaquecimento', m(5), EASY);
const easy = (min: number): PlanWorkout => ({ name: `Leve ${min}'`, steps: [step('Leve', m(min), EASY)] });
const strides = (min: number): PlanWorkout => ({
  name: `Leve ${min}' + 4× 20" soltos`,
  steps: [step('Leve', m(min), EASY), rep(4, step('Solto', 20), step('Trote', 60))],
});
const quality = (name: string, n: number, on: WorkoutStep, off: WorkoutStep): PlanWorkout => ({
  name,
  steps: [warm(), rep(n, on, off), cool()],
});
const long = (km: number): PlanWorkout => ({
  name: `Longão ${String(km).replace('.', ',')} km`,
  steps: [dist('Longão', km * 1000, EASY)],
});

const K10: Plan = {
  id: '5-10k',
  name: '5 a 10K',
  defaultDays: [1, 3, 5],
  level: 'JÁ CORRE 5 KM',
  description: 'Para quem já corre 5 km. Um treino leve, um de ritmo e um longão por semana, até completar 10 km.',
  method: 'Método longão progressivo + ritmo',
  weeks: [
    [easy(25), strides(25), long(5)],
    [easy(30), quality("Fartlek 6× 1'", 6, step('Forte', m(1), HARD), step('Leve', m(2), EASY)), long(6)],
    [easy(30), quality("4× 3' moderado", 4, step('Moderado', m(3), MODERATE), step('Leve', m(2), EASY)), long(6.5)],
    [easy(25), strides(25), long(5)],
    [easy(35), quality("5× 3' forte", 5, step('Forte', m(3), HARD), step('Trote', m(2))), long(7.5)],
    [easy(35), quality("3× 6' moderado", 3, step('Moderado', m(6), MODERATE), step('Trote', m(3))), long(8.5)],
    [easy(40), quality("2× 10' moderado", 2, step('Moderado', m(10), MODERATE), step('Trote', m(3))), long(9)],
    [
      easy(30),
      quality("4× 3' moderado", 4, step('Moderado', m(3), MODERATE), step('Trote', m(2))),
      { name: 'Teste 10 km', steps: [dist('Corrida', 10000)] },
    ],
  ],
};

export const PLANS: Plan[] = [C25K, K10];

export const planById = (id: string) => PLANS.find((p) => p.id === id) ?? null;

export const planWorkoutCount = (p: Plan) => p.weeks.reduce((n, w) => n + w.length, 0);

/** Treinos por semana (o maior número entre as semanas). */
export const perWeek = (p: Plan) => Math.max(...p.weeks.map((w) => w.length));

// ---------- Agendar ----------

const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * Dias dos treinos, com as semanas do plano alinhadas às do calendário (segunda a domingo): o j-ésimo treino
 * de cada semana cai no j-ésimo dia escolhido, então o longão fica sempre no último. O plano começa na semana
 * de start se o primeiro dia escolhido dela ainda não passou de start; senão, na semana seguinte.
 * weekdays: 0 = segunda … 6 = domingo.
 */
export function planDays(p: Plan, start: DayKey, weekdays: number[]): DayKey[] {
  if (!weekdays.length) return [];
  const wd = [...weekdays].sort((a, b) => a - b);
  const [y, mo, d] = start.split('-').map(Number);
  const startDate = new Date(y, mo - 1, d);
  const monday = new Date(y, mo - 1, d - ((startDate.getDay() + 6) % 7));
  if (wd[0] < (startDate.getDay() + 6) % 7) monday.setDate(monday.getDate() + 7);
  const out: DayKey[] = [];
  p.weeks.forEach((week, k) =>
    week.forEach((_, j) => {
      const day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7 * k + wd[j % wd.length]);
      out.push(dayKey(day));
    }),
  );
  return out;
}

/** Cópia do treino para agendar: ids novos e alvos que o perfil não resolve viram Livre. */
export function materialize(w: PlanWorkout, ctx: Context): PlanWorkout {
  const fix = (s: WorkoutStep): WorkoutStep => ({
    ...s,
    id: sid(),
    target: s.target.type !== 'open' && !resolveTarget(s.target, ctx) ? OPEN : s.target,
  });
  return {
    name: w.name,
    steps: w.steps.map((b) => (b.kind === 'repeat' ? { ...b, id: sid(), steps: b.steps.map(fix) } : fix(b))),
  };
}

// ---------- Resumo e gráfico ----------

/** Segundos da etapa; distância sem tempo conta a 6:30/km (só para resumo e escala do gráfico). */
const stepSeconds = (s: WorkoutStep) =>
  s.duration.type === 'time' ? s.duration.seconds : s.duration.type === 'distance' ? s.duration.seconds ?? s.duration.meters * 0.39 : 0;

const blocksSeconds = (steps: WorkoutBlock[]) =>
  steps.reduce((sum, b) => sum + (b.kind === 'repeat' ? b.count * b.steps.reduce((x, s) => x + stepSeconds(s), 0) : stepSeconds(b)), 0);

/** Tempo total de treino do plano (estimado), em segundos. */
export const planTotalSeconds = (p: Plan) => p.weeks.flat().reduce((s, w) => s + blocksSeconds(w.steps), 0);

export type LongestRun = { value: number; label: string };

/**
 * Corrida mais longa de cada semana (etapa sem caminhada), para o gráfico de linha do plano.
 * value: escala em segundos (distância a 6:30/km); label: "20'", "1'30\"", "6,5" ou "5 km".
 * Plano todo por distância: só o número, e "km" no último ponto.
 */
export function longestRuns(p: Plan): LongestRun[] {
  const best = p.weeks.map((week) => {
    let top: WorkoutStep | null = null;
    for (const w of week)
      for (const b of w.steps)
        for (const s of b.kind === 'repeat' ? b.steps : [b])
          if (s.name !== 'Caminhada' && (!top || stepSeconds(s) > stepSeconds(top))) top = s;
    return top;
  });
  const allDistance = best.every((s) => s?.duration.type === 'distance');
  return best.map((s, i) => {
    if (!s) return { value: 0, label: '' };
    const value = stepSeconds(s);
    if (s.duration.type === 'distance') {
      const km = String(s.duration.meters / 1000).replace('.', ',');
      return { value, label: allDistance && i < best.length - 1 ? km : `${km} km` };
    }
    return { value, label: clock(Math.round(value)) };
  });
}
