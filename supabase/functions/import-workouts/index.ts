// Importa treinos com IA: texto livre (WhatsApp, planilha, mensagem do treinador), foto/print ou PDF.
// Corpo: { text?: string, image?: { data: base64, mediaType: 'image/jpeg' | 'image/png' }, pdf?: { data: base64 },
//          today: 'YYYY-MM-DD', strength?: true }  (today = data local do aparelho; um dos três conteúdos é obrigatório)
// Resposta: { completed: { name, day, time, app, distanceM, durationS, avgHr, maxHr, elevationGainM, calories, cadenceSpm, laps }[],
//            workouts: ({ sport: 'run', name, day: 'YYYY-MM-DD' | null, steps: WorkoutBlock[] }
//                      | { sport: 'strength', name, day, exercises: { exerciseId: string | null, name, sets, restS }[] })[] }
// Treinos de força só vão para quem manda strength: true (app 1.4.0 em diante); versões antigas recebem só corrida.
// Nada é salvo aqui: o app mostra uma tela de revisão e salva/agenda só o que o atleta confirmar.
// Para a IA vai só o conteúdo que o atleta escolheu importar (nenhum dado da Garmin ou do perfil).
// ai_imports registra cada importação (limite diário e custo) com o conteúdo enviado e a resposta da IA,
// para investigar quando a importação falha ou não acha treino.
import Anthropic from 'npm:@anthropic-ai/sdk@^1.18.0';
import { admin, handler, HttpError, json, requireUser } from '../_shared/supabase.ts';
import { EXERCISES } from './exercises.ts';

const CATALOG_IDS = new Set(EXERCISES.split('\n').map((l) => l.split('|')[0]));

// Modelo barato de propósito (decisão do Eric): só trocar para o Sonnet se o Haiku errar nos testes reais.
const MODEL = Deno.env.get('IMPORT_MODEL') ?? 'claude-haiku-5-5';
const MAX_TEXT = 6000;
const MAX_FILE_B64 = 7_000_000; // ~5 MB de arquivo
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const DAILY_LIMIT = 30;

const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') });

// ---------- Formato que a IA devolve (plano, fácil para um modelo pequeno) ----------

const DURATION = {
  type: 'object',
  additionalProperties: false,
  required: ['type', 'value'],
  properties: {
    type: { type: 'string', enum: ['time', 'distance', 'lap'] },
    value: { type: ['number', 'null'], description: 'time: segundos; distance: metros; lap: null' },
  },
};

const TARGET = {
  type: 'object',
  additionalProperties: false,
  required: ['type', 'low', 'high', 'zone'],
  properties: {
    type: {
      type: 'string',
      enum: ['open', 'hr', 'pace', 'pct_max_hr', 'pct_threshold_hr', 'pct_threshold_pace', 'hr_zone', 'pace_zone'],
    },
    low: { type: ['number', 'null'] },
    high: { type: ['number', 'null'] },
    zone: { type: ['string', 'null'] },
  },
};

const STEP = {
  type: 'object',
  additionalProperties: false,
  required: ['kind', 'name', 'duration', 'target'],
  properties: {
    kind: { type: 'string', enum: ['step'] },
    name: { type: 'string' },
    duration: DURATION,
    target: TARGET,
  },
};

const REPEAT = {
  type: 'object',
  additionalProperties: false,
  required: ['kind', 'count', 'steps'],
  properties: {
    kind: { type: 'string', enum: ['repeat'] },
    count: { type: 'integer' },
    steps: { type: 'array', items: STEP },
  },
};

const EXERCISE = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'catalogId', 'restS', 'sets'],
  properties: {
    name: { type: 'string' },
    catalogId: { type: ['string', 'null'] },
    restS: { type: ['integer', 'null'] },
    sets: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['reps', 'kg'],
        properties: { reps: { type: ['integer', 'null'] }, kg: { type: ['number', 'null'] } },
      },
    },
  },
};

// Corrida já feita (print do Strava, Garmin Connect, Nike Run Club, Amazfit/Zepp etc.).
// Sem tipos com null (o formato estruturado aceita poucos campos opcionais): 0 ou "" = não aparece.
const LAP = {
  type: 'object',
  additionalProperties: false,
  required: ['distanceM', 'durationS', 'avgHr'],
  properties: {
    distanceM: { type: 'number' },
    durationS: { type: 'number' },
    avgHr: { type: 'number' },
  },
};

const COMPLETED = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'date', 'time', 'app', 'distanceM', 'durationS', 'avgHr', 'maxHr', 'elevationGainM', 'calories', 'cadenceSpm', 'laps'],
  properties: {
    name: { type: 'string' },
    date: { type: 'string', description: 'YYYY-MM-DD da corrida' },
    time: { type: 'string', description: 'HH:MM de início, ou ""' },
    app: { type: 'string', description: 'app de onde é o print (Strava, Garmin Connect...), ou ""' },
    distanceM: { type: 'number' },
    durationS: { type: 'number' },
    avgHr: { type: 'number' },
    maxHr: { type: 'number' },
    elevationGainM: { type: 'number' },
    calories: { type: 'number' },
    cadenceSpm: { type: 'number' },
    laps: { type: 'array', items: LAP },
  },
};

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['completedRun', 'workouts'],
  properties: {
    completedRun: { type: 'boolean', description: 'true se a imagem é o resultado de uma corrida já feita' },
    workouts: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['sport', 'name', 'date', 'weekday', 'blocks', 'exercises'],
        properties: {
          sport: { type: 'string', enum: ['run', 'strength'] },
          name: { type: 'string' },
          date: { type: ['string', 'null'], description: 'YYYY-MM-DD, só se o texto der a data' },
          weekday: { type: ['integer', 'null'], description: '1=segunda ... 7=domingo, se o texto der o dia da semana' },
          blocks: { type: 'array', items: { anyOf: [STEP, REPEAT] } },
          exercises: { type: 'array', items: EXERCISE },
        },
      },
    },
  },
};


// Segunda chamada, só quando a primeira diz que a imagem é uma corrida feita (um formato só com tudo junto
// passa do limite de tamanho do formato estruturado da API).
const COMPLETED_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['runs'],
  properties: { runs: { type: 'array', items: COMPLETED } },
};

const COMPLETED_SYSTEM = `Você lê prints do resultado de corridas já feitas e devolve os números que aparecem.
Ignore menus, botões, horários da barra do celular e propagandas.

Corrida já feita (print do resultado de uma corrida no Strava, Garmin Connect, Nike Run Club, Zepp, Apple Fitness ou outro app, com distância, tempo, ritmo e data de quando foi feita):
- Um item em "runs" por corrida mostrada em detalhe. Bike, natação, caminhada e outros esportes: ignore.
- name: o título da atividade como aparece ("Corrida matinal"); sem título, "".
- date: o dia em que a corrida foi feita, YYYY-MM-DD. "Hoje" e "Ontem" contam a partir da data de hoje dada abaixo. Sem ano: o mais recente que não seja no futuro. time: hora de início "HH:MM" (24 h), ou "" se não aparecer.
- app: o nome do app cuja tela aparece no print (Strava tem o laranja e os ícones de kudos; Garmin Connect, Nike Run Club etc.), se der para reconhecer; senão "". Não confunda com o relógio usado (Amazfit, Garmin, Coros), que aparece como texto na atividade.
- distanceM em metros (8,04 km = 8040). durationS: o tempo da corrida em segundos ("Tempo de movimento" ou "Tempo"; 44:22 = 2662, 1:02:10 = 3730). avgHr e maxHr em bpm, elevationGainM em metros, calories em kcal, cadenceSpm em passos por minuto. O número que não aparece = 0. Nunca calcule nem invente um valor que não está na imagem.
- laps: as parciais ou voltas, se aparecerem, na ordem. distanceM de cada uma (a última pode ser parcial, ex.: 0,04 km = 40); durationS = o tempo da volta, ou, se só aparece o ritmo, ritmo × distância (1 km a 5:31 = 331). avgHr da volta ou 0. Sem parciais: [].`;

const SYSTEM = `Você converte treinos de corrida e de musculação escritos em texto livre (português do Brasil, estilo WhatsApp ou planilha de assessoria), ou mostrados em foto, print de outro app ou PDF, em treinos estruturados.
Em imagem ou PDF, leia só o treino: ignore menus, botões, horários da barra do celular e propagandas.

Corrida já feita: se a imagem é o resultado de uma corrida que já aconteceu (print do Strava, Garmin Connect, Nike Run Club, Zepp, Apple Fitness ou outro app, com distância, tempo e ritmo de quando foi feita), completedRun = true e workouts = []. Treino prescrito (o que ainda vai ser feito): completedRun = false.

Regras gerais:
- Um item em "workouts" por treino. sport "run" para corrida, "strength" para musculação. Um dia com corrida e musculação vira dois itens com o mesmo dia.
- Ignore dias de descanso ("off", "folga", "descanso") e treinos que não são corrida nem musculação (bike, natação, aula de yoga).
- name: nome curto do treino, no máximo 22 caracteres, como o texto chama ou resumindo, sempre com os números do próprio treino (formatos: "N×400m forte", "Longão N km", "N' leve", "Treino A superior", "Pernas"). Use × para repetições.
- weekday: só quando o texto escreve o dia da semana daquele treino (seg=1, ter=2, qua=3, qui=4, sex=5, sáb=6, dom=7). date: só quando o texto escreve a data. Nunca deduza o dia pelo tipo de treino (longão não é domingo), pela ordem na lista nem pelo dia dos outros treinos: quem define é o atleta depois. Sem dia escrito: ambos null.
- Corrida: exercises = []. Musculação: blocks = [].

Musculação (exercises, na ordem do texto):
- name: o exercício como o texto escreve, com a primeira letra maiúscula ("Supino reto").
- catalogId: o id do mesmo exercício no catálogo abaixo. Nomes de academia contam: crucifixo máquina ou peck deck = Voador; remada baixa = remada sentada na polia; puxada alta = puxada frontal. Sem equipamento dito, use a variação mais comum (supino reto e agachamento livre com barra, rosca direta com barra, leg press 45°). null só se não houver exercício equivalente (mobilidade, alongamento, aquecimento na esteira).
- sets: um item por série. "4x8 60kg" → 4 séries {reps 8, kg 60}. "4x12/10/8/6" → reps 12, 10, 8, 6. "3x até a falha" ou por tempo ("prancha 3x30s") → reps null. Sem peso → kg null. Sem número de séries → 3 séries, mas exercício só por tempo ("mobilidade de ombro 5'") → 1 série.
- restS: descanso em segundos se o texto disser ("desc 1'30" → 90); senão null.
- Bi-set, tri-set e circuito: cada exercício entra separado, na ordem.

Corrida:
- blocks: etapas em ordem. Séries ("10x400m c/ 1'30 trote", "3x2km rec 2'") viram {kind:"repeat", count, steps:[esforço, recuperação]}. A recuperação depois da última série também entra no repeat.
- name da etapa: curto, em português, máximo 30 caracteres: "Aquecimento", "Forte", "Trote", "Recuperação", "Desaquecimento", "Corrida", ou o que o texto disser ("Pace de prova", "Parado"). Nunca repita a duração ou o alvo no name (eles já aparecem na etapa): em "4km a 5:30" o name é "Corrida", não "4km a 5:30".
- Etapas que não se repetem (pirâmide 200-400-600, progressivo) ficam como etapas soltas em sequência, nunca como repeat de 1×.
- duration: tempo em segundos (15' = 900, 1'30 = 90, 40min = 2400), distância em metros (400m = 400, 2km = 2000). Use "lap" só se o texto mandar ir até apertar o lap ou não der duração.
- target: use exatamente o que o texto diz, sem inventar.
  - pace absoluto em segundos por km (4:00/km = 240). Faixa "5:40-6:00" → low 340, high 360. Valor único → low = high.
  - FC em bpm → "hr". "% da FC máx" → pct_max_hr. "% da FC de limiar" → pct_threshold_hr. "% do pace de limiar" → pct_threshold_pace (low ≤ high, em %).
  - "no limiar" sem número → pct_threshold_pace low 100 high 100.
  - FC só com teto ("FC teto 136", "<136", "abaixo de 136", "até 136 bpm", "no máximo 136"): low null, high 136. Só com piso ("acima de 160", ">160", "a partir de 160 bpm"): low 160, high null. Vale também para % da FC. Valor único de FC sem teto nem piso → low = high.
  - Zona ("Z2", "zona 3") → hr_zone com zone "Z2", a não ser que o texto diga zona de pace (pace_zone). Faixa de zonas ("Z1-Z2") → só a zona mais alta ("Z2").
  - Intensidade só em palavras ("leve", "forte", "pace de prova", "confortável") → open, e a palavra vai no name da etapa.
  - Campos que não se aplicam = null.
- Treino corrido sem divisão ("40' leve Z2") vira uma etapa só.
- Distância total com trecho final diferente ("18km, últimos 3km no pace de prova") → duas etapas (15 km e 3 km).`;

// ---------- Conversão para o formato do app (src/modules/endurance/domain/workout.ts) ----------

type AiTarget = { type: string; low: number | null; high: number | null; zone: string | null };
type AiStep = { kind: 'step'; name: string; duration: { type: string; value: number | null }; target: AiTarget };
type AiRepeat = { kind: 'repeat'; count: number; steps: AiStep[] };
type AiExercise = { name: string; catalogId: string | null; restS: number | null; sets: { reps: number | null; kg: number | null }[] };
type AiWorkout = {
  sport: 'run' | 'strength';
  name: string;
  date: string | null;
  weekday: number | null;
  blocks: (AiStep | AiRepeat)[];
  exercises: AiExercise[];
};

let seq = 0;
const newId = () => `${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const clip = (s: string, n: number) => (s ?? '').trim().slice(0, n);

function toDuration(d: AiStep['duration']) {
  const v = Math.round(Number(d?.value) || 0);
  if (d?.type === 'time' && v > 0) return { type: 'time', seconds: Math.min(v, 6 * 3600) };
  if (d?.type === 'distance' && v > 0) return { type: 'distance', meters: Math.min(v, 100000) };
  return { type: 'lap' };
}

function toTarget(t: AiTarget) {
  const num = (n: number | null) => (n == null || !isFinite(n) ? null : Math.round(n));
  let low = num(t?.low);
  let high = num(t?.high);
  // FC com um lado só: teto ("até 136") ou piso ("a partir de 160"). No app, low = high = o valor + bound.
  const hrType = t?.type === 'hr' || t?.type === 'pct_max_hr' || t?.type === 'pct_threshold_hr';
  if (hrType && (low == null) !== (high == null)) {
    const v = (low ?? high)!;
    return v > 0 ? { type: t.type, low: v, high: v, bound: low == null ? 'max' : 'min' } : { type: 'open' };
  }
  if (low == null) low = high;
  if (high == null) high = low;
  if (low != null && high != null && low > high) [low, high] = [high, low];
  switch (t?.type) {
    case 'hr':
    case 'pace':
    case 'pct_max_hr':
    case 'pct_threshold_hr':
    case 'pct_threshold_pace':
      return low != null && high != null && low > 0 ? { type: t.type, low, high } : { type: 'open' };
    case 'hr_zone':
    case 'pace_zone': {
      // Faixa ("Z1-Z2", "Z1 a Z2"): o app guarda uma zona só; fica a mais alta.
      // Ids como no app: Z1..Z5, Z5a/Z5b/Z5c (Friel) e letras de Daniels (E, M, T, I, R).
      const parts = (t.zone ?? '').replace(/zona\s*/gi, 'Z').split(/\s*(?:-|–|\/|\sa\s|\saté\s)\s*/i).filter(Boolean);
      const last = (parts[parts.length - 1] ?? '').trim();
      const m = /^z?(\d)([abc])?$/i.exec(last);
      const zone = m ? `Z${m[1]}${(m[2] ?? '').toLowerCase()}` : clip(last, 2).toUpperCase();
      return zone ? { type: t.type, zone } : { type: 'open' };
    }
    default:
      return { type: 'open' };
  }
}

function toStep(s: AiStep) {
  return {
    id: newId(),
    kind: 'step',
    name: clip(s.name, 40) || 'Corrida',
    duration: toDuration(s.duration),
    target: toTarget(s.target),
  };
}

function toBlocks(blocks: AiWorkout['blocks']) {
  const out = [];
  for (const b of blocks ?? []) {
    if (b.kind === 'repeat') {
      const steps = (b.steps ?? []).map(toStep);
      if (!steps.length) continue;
      // Repetição de 1× é só uma sequência de etapas.
      if (Math.round(b.count) <= 1) {
        out.push(...steps);
        continue;
      }
      out.push({ id: newId(), kind: 'repeat', count: Math.min(Math.max(1, Math.round(b.count) || 1), 50), steps });
    } else out.push(toStep(b as AiStep));
  }
  return out;
}

// Musculação para o formato do módulo de força (src/modules/strength/domain/types.ts).
function toExercises(list: AiExercise[]) {
  const n = (v: number | null, max: number) => (v == null || !isFinite(v) || v <= 0 ? null : Math.min(v, max));
  return (list ?? [])
    .filter((e) => (e.name ?? '').trim() || e.catalogId)
    .slice(0, 30)
    .map((e) => {
      const sets = (e.sets ?? []).slice(0, 20).map((x) => ({
        kg: n(x.kg == null ? null : Math.round(x.kg * 2) / 2, 1000),
        reps: n(x.reps == null ? null : Math.round(x.reps), 200),
      }));
      return {
        exerciseId: e.catalogId && CATALOG_IDS.has(e.catalogId) ? e.catalogId : null,
        name: clip(e.name, 60) || 'Exercício',
        sets: sets.length ? sets : [{ kg: null, reps: null }],
        restS: n(e.restS == null ? null : Math.round(e.restS / 15) * 15, 600),
      };
    });
}

// Corrida feita: confere os números e tira o que não faz sentido (o atleta corrige na prévia).
type AiCompleted = {
  name: string | null;
  date: string | null;
  time: string | null;
  app: string | null;
  distanceM: number | null;
  durationS: number | null;
  avgHr: number | null;
  maxHr: number | null;
  elevationGainM: number | null;
  calories: number | null;
  cadenceSpm: number | null;
  laps: { distanceM: number | null; durationS: number | null; avgHr: number | null }[];
};

function toCompleted(c: AiCompleted, today: string) {
  const inRange = (v: number | null, min: number, max: number) =>
    v == null || !isFinite(v) || v < min || v > max ? null : Math.round(v);
  const distanceM = inRange(c.distanceM, 50, 400000);
  const durationS = inRange(c.durationS, 30, 48 * 3600);
  if (distanceM == null && durationS == null) return null;
  let day = c.date && /^\d{4}-\d{2}-\d{2}$/.test(c.date) ? c.date : today;
  // Data no futuro: o print não tinha ano e a IA chutou o errado.
  while (day > today) day = `${Number(day.slice(0, 4)) - 1}${day.slice(4)}`;
  const time = c.time && /^([01]?\d|2[0-3]):[0-5]\d$/.test(c.time) ? c.time.padStart(5, '0') : null;
  const laps = (c.laps ?? [])
    .slice(0, 100)
    .map((l) => ({
      distanceM: inRange(l.distanceM, 1, 100000),
      durationS: inRange(l.durationS, 1, 10 * 3600),
      avgHr: inRange(l.avgHr, 30, 250),
    }))
    .filter((l) => l.distanceM != null || l.durationS != null);
  return {
    name: c.name ? clip(c.name, 60) : null,
    day,
    time,
    app: c.app ? clip(c.app, 30) : null,
    distanceM,
    durationS,
    avgHr: inRange(c.avgHr, 30, 250),
    maxHr: inRange(c.maxHr, 30, 250),
    elevationGainM: inRange(c.elevationGainM, 1, 10000),
    calories: inRange(c.calories, 1, 20000),
    cadenceSpm: inRange(c.cadenceSpm, 60, 260),
    laps,
  };
}

// ---------- Datas ----------

const DAY_MS = 86400000;
const parseDay = (k: string) => new Date(`${k}T12:00:00Z`);
const keyOf = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Dias da semana → datas, olhando o texto todo: se nenhum dia citado já passou nesta semana
 * (ex.: "Qua" ou "Sex" colado na quarta), fica nesta semana; se algum já passou (a planilha
 * de segunda a domingo colada no meio da semana), vai tudo para a semana que vem.
 * Data explícita no texto vale mais que o dia da semana. O atleta ajusta na revisão (‹ ›).
 */
/**
 * A data do texto vale quando bate com o dia da semana (ou não há dia da semana).
 * Se não bate ("SEG 15/12" sendo 15/12 uma terça: planilha copiada de outro ano), vale o dia da semana.
 */
function dateOk(w: AiWorkout): boolean {
  if (!w.date || !/^\d{4}-\d{2}-\d{2}$/.test(w.date)) return false;
  if (!w.weekday) return true;
  return ((parseDay(w.date).getUTCDay() + 6) % 7) + 1 === w.weekday;
}

function datesFor(list: AiWorkout[], today: string): (string | null)[] {
  const t = parseDay(today);
  const dow = ((t.getUTCDay() + 6) % 7) + 1; // 1 = segunda
  const valid = (w: AiWorkout) => !!w.weekday && w.weekday >= 1 && w.weekday <= 7;
  const earliest = Math.min(...list.filter((w) => valid(w) && !dateOk(w)).map((w) => w.weekday!));
  const nextWeek = earliest < dow;
  const monday = new Date(t.getTime() - (dow - 1) * DAY_MS + (nextWeek ? 7 * DAY_MS : 0));
  return list.map((w) => {
    if (dateOk(w)) return w.date!;
    if (!valid(w)) return null;
    return keyOf(new Date(monday.getTime() + (w.weekday! - 1) * DAY_MS));
  });
}

function sniffImage(b64: string): (typeof IMAGE_TYPES)[number] | null {
  if (b64.startsWith('iVBOR')) return 'image/png';
  if (b64.startsWith('/9j/')) return 'image/jpeg';
  if (b64.startsWith('UklGR')) return 'image/webp';
  return null;
}

// ---------- Handler ----------

Deno.serve(handler(async (req) => {
  const user = await requireUser(req);
  const body = (await req.json().catch(() => ({}))) as {
    text?: string;
    image?: { data?: string; mediaType?: string };
    pdf?: { data?: string };
    today?: string;
    strength?: boolean;
  };
  const text = (body.text ?? '').trim();
  const today = /^\d{4}-\d{2}-\d{2}$/.test(body.today ?? '') ? body.today! : keyOf(new Date());
  if (text.length > MAX_TEXT) throw new HttpError(413, 'Texto longo demais. Importe uma semana por vez.');

  // O conteúdo vai antes da instrução, como a API recomenda para imagens e documentos.
  const content: Anthropic.ContentBlockParam[] = [];
  let source = 'text';
  let mediaType: string | null = null;
  if (body.image?.data) {
    // O tipo vem do conteúdo (print de iPhone é PNG); o que o app diz é só o plano B.
    const imageType = sniffImage(body.image.data) ?? IMAGE_TYPES.find((t) => t === body.image!.mediaType) ?? 'image/jpeg';
    if (body.image.data.length > MAX_FILE_B64) throw new HttpError(413, 'Imagem grande demais.');
    content.push({ type: 'image', source: { type: 'base64', media_type: imageType, data: body.image.data } });
    mediaType = imageType;
    source = 'image';
  } else if (body.pdf?.data) {
    if (body.pdf.data.length > MAX_FILE_B64) throw new HttpError(413, 'PDF grande demais.');
    content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: body.pdf.data } });
    source = 'pdf';
    mediaType = 'application/pdf';
  } else if (!text) throw new HttpError(400, 'Nada para importar');

  const since = new Date(Date.now() - DAY_MS).toISOString();
  const { count } = await admin
    .from('ai_imports')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .gte('created_at', since);
  if ((count ?? 0) >= DAILY_LIMIT) throw new HttpError(429, 'Limite de importações de hoje atingido.');

  // O que foi enviado, guardado junto de cada registro em ai_imports.
  const input = {
    input_text: text || null,
    input_file_b64: (source === 'image' ? body.image?.data : source === 'pdf' ? body.pdf?.data : null) ?? null,
    input_media_type: mediaType,
  };

  const weekday = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][parseDay(today).getUTCDay()];
  let response: Anthropic.Message;
  try {
    response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    // O catálogo é igual em toda chamada: fica no cache (sai bem mais barato a partir da segunda importação).
    system: [
      { type: 'text', text: SYSTEM },
      {
        type: 'text',
        text: `Catálogo de exercícios de musculação (id|nome):\n${EXERCISES}`,
        cache_control: { type: 'ephemeral' },
      },
    ],
    messages: [
      {
        role: 'user',
        content: [
          ...content,
          {
            type: 'text',
            text: text
              ? `Hoje é ${weekday}, ${today}.\n\n<texto>\n${text}\n</texto>`
              : `Hoje é ${weekday}, ${today}. Leia ${source === 'pdf' ? 'este PDF' : 'esta imagem'}.`,
          },
        ],
      },
    ],
  });
  } catch (e) {
    console.error('import-workouts: erro da Anthropic', e);
    await admin.from('ai_imports').insert({ user_id: user.id, model: MODEL, source, ok: false, workouts: 0, ...input, output: String(e) });
    throw new HttpError(502, 'Não foi possível ler o treino. Tente de novo.');
  }

  const u = response.usage;
  const usage = {
    input_tokens: u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
    output_tokens: u.output_tokens,
  };
  const textBlock = response.content.find((b) => b.type === 'text');
  let output = textBlock?.type === 'text' ? textBlock.text : `stop_reason: ${response.stop_reason}`;
  const log = async (ok: boolean, workouts: number) => {
    const { error } = await admin
      .from('ai_imports')
      .insert({ user_id: user.id, model: MODEL, source, ok, workouts, ...usage, ...input, output });
    if (error) console.error('import-workouts: erro ao registrar', error);
  };

  if (response.stop_reason !== 'end_turn' || !textBlock || textBlock.type !== 'text') {
    console.error('import-workouts: resposta inesperada', response.stop_reason);
    await log(false, 0);
    throw new HttpError(502, 'Não foi possível ler o treino.');
  }

  let parsed: { workouts: AiWorkout[]; completedRun?: boolean };
  try {
    parsed = JSON.parse(textBlock.text);
  } catch {
    await log(false, 0);
    throw new HttpError(502, 'Não foi possível ler o treino.');
  }

  const list = (parsed.workouts ?? []).filter((w) => w.sport !== 'strength' || body.strength === true);
  const days = datesFor(list, today);
  const workouts = list
    .map((w, i) => {
      const name = clip(w.name, 60) || 'Treino importado';
      if (w.sport === 'strength') {
        const exercises = toExercises(w.exercises);
        return exercises.length ? { sport: 'strength' as const, name, day: days[i], exercises } : null;
      }
      const steps = toBlocks(w.blocks);
      return steps.length ? { sport: 'run' as const, name, day: days[i], steps } : null;
    })
    .filter((w) => w != null)
    .sort((a, b) => (a.day ?? '9999').localeCompare(b.day ?? '9999'));

  let completed: NonNullable<ReturnType<typeof toCompleted>>[] = [];
  if (parsed.completedRun === true && content.length) {
    try {
      const r = await anthropic.messages.create({
        model: MODEL,
        max_tokens: 8000,
        output_config: { effort: 'low', format: { type: 'json_schema', schema: COMPLETED_SCHEMA } },
        system: COMPLETED_SYSTEM,
        messages: [
          { role: 'user', content: [...content, { type: 'text', text: `Hoje é ${weekday}, ${today}. Leia a corrida.` }] },
        ],
      });
      usage.input_tokens += r.usage.input_tokens;
      usage.output_tokens += r.usage.output_tokens;
      const block = r.content.find((b) => b.type === 'text');
      if (block && block.type === 'text') output += `\n\n--- corrida feita ---\n${block.text}`;
      if (r.stop_reason === 'end_turn' && block && block.type === 'text') {
        const runs = (JSON.parse(block.text) as { runs?: AiCompleted[] }).runs ?? [];
        completed = runs.map((c) => toCompleted(c, today)).filter((c) => c != null);
      }
    } catch (e) {
      console.error('import-workouts: erro ao ler corrida feita', e);
    }
  }

  await log(true, workouts.length + completed.length);
  return json({ workouts, completed, model: MODEL, usage });
}));
