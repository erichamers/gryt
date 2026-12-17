import { formatPaceS, hrRangeText, type ResolvedTarget, type StepDuration } from './workout';
import type { RunEvent, RunState, RunStep } from './run';

// Textos da execução pelo celular: alvo na tela e frases da voz (só faladas, nunca na tela).

/** "4:30–4:45" (pace) ou "até 150" / "140–150" (FC). */
export function targetText(t: ResolvedTarget): string {
  if (!t) return '';
  if (t.kind === 'pace') return t.fast === t.slow ? formatPaceS(t.fast) : `${formatPaceS(t.fast)}–${formatPaceS(t.slow)}`;
  return hrRangeText(t);
}

/** Duração da etapa na linha PRÓXIMA ("2:00", "400 m"). */
export function durationText(d: StepDuration): string {
  if (d.type === 'time') {
    const m = Math.floor(d.seconds / 60);
    const s = d.seconds % 60;
    return d.seconds >= 3600
      ? `${Math.floor(d.seconds / 3600)}:${String(m % 60).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${m}:${String(s).padStart(2, '0')}`;
  }
  if (d.type === 'distance') return d.meters < 1000 ? `${Math.round(d.meters)} m` : `${String(Math.round(d.meters / 10) / 100).replace('.', ',')} km`;
  return '';
}

// ---------- Voz ----------

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function spokenTime(sec: number): string {
  const t = Math.round(sec);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  if (h) return m ? `${plural(h, 'hora', 'horas')} e ${m}` : plural(h, 'hora', 'horas');
  if (m && s) return `${plural(m, 'minuto', 'minutos')} e ${s}`;
  if (m) return plural(m, 'minuto', 'minutos');
  return plural(s, 'segundo', 'segundos');
}

function spokenDistance(m: number): string {
  if (m < 1000) return `${Math.round(m)} metros`;
  const km = Math.round(m / 10) / 100;
  return km === 1 ? '1 quilômetro' : `${String(km).replace('.', ',')} quilômetros`;
}

/** 270 → "4 e 30"; 240 → "4 cravado" não: "4 minutos". */
function spokenPace(sec: number): string {
  const t = Math.round(sec);
  const m = Math.floor(t / 60);
  const s = t % 60;
  return s ? `${m} e ${String(s).padStart(2, '0')}` : `${m} minutos`;
}

function spokenTarget(t: ResolvedTarget): string {
  if (!t) return '';
  if (t.kind === 'pace') return t.fast === t.slow ? `pace ${spokenPace(t.fast)}` : `pace ${spokenPace(t.fast)} a ${spokenPace(t.slow)}`;
  if (t.bound === 'max') return `frequência até ${t.value ?? t.high}`;
  if (t.bound === 'min') return `frequência a partir de ${t.value ?? t.low}`;
  return t.low === t.high ? `frequência ${t.low}` : `frequência ${t.low} a ${t.high}`;
}

function spokenStep(st: RunStep): string {
  const parts = [st.spoken];
  if (st.duration.type === 'time') parts.push(spokenTime(st.duration.seconds));
  if (st.duration.type === 'distance') parts.push(spokenDistance(st.duration.meters));
  const tg = spokenTarget(st.target);
  if (tg) parts.push(tg);
  return parts.join(', ');
}

/** Frase do começo do treino. */
export function startPhrase(s: RunState): string {
  const st = s.steps[0];
  return st ? `${spokenStep(st)}.` : '';
}

/** Frase para um evento, ou null quando não fala nada. */
export function phraseFor(s: RunState, e: RunEvent): string | null {
  switch (e.type) {
    case 'step': {
      const prev = s.steps[e.from];
      const next = s.steps[e.to];
      return `${prev.name} concluído em ${spokenTime(e.tookS)}. Agora ${spokenStep(next).replace(/^./, (c) => c.toLowerCase())}.`;
    }
    case 'finish':
      return 'Treino concluído.';
    case 'km':
      return `Quilômetro ${e.km}, pace ${spokenPace(e.paceS)}.`;
    case 'off':
      return e.dir === 'up' ? 'Acelere.' : 'Diminua.';
    default:
      return null;
  }
}
