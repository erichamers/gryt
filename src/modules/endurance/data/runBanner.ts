import type { GrytLiveActivity } from '../../../../modules/gryt-live-activity';
import {
  allDone,
  currentHr,
  currentPace,
  currentStep,
  remaining,
  stepProgress,
  targetStatus,
  type RunState,
} from '../domain/run';
import { formatPaceS } from '../domain/workout';
import { durationText, targetText } from '../domain/runText';

// Banner do treino na tela bloqueada (iPhone: Live Activity; Android: a notificação fixa do GPS).
// Mesmo banner da musculação, com o conteúdo da corrida.

let mod: GrytLiveActivity | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  mod = require('../../../../modules/gryt-live-activity').default as GrytLiveActivity | null;
} catch {
  mod = null;
}

const supported = () => {
  try {
    return !!mod?.isSupported();
  } catch {
    return false;
  }
};

let last = '';
let lastAt = 0;

export type RunBannerState = {
  phase: 'run';
  exercise: string;
  setLabel: string;
  load: string;
  short: string;
  restStart: null;
  restEnd: null;
  runLabel: string;
  /** "240 m" (etapa por distância) ou "" quando o tempo conta sozinho (runEnd). */
  runBig: string;
  /** Fim da etapa por tempo, em segundos desde 1970 (contagem no próprio banner). */
  runEnd: number | null;
  /** Começo da etapa por tempo (com runEnd, a barra anda sozinha no banner). */
  runStart: number | null;
  runMetricLabel: string;
  runMetric: string;
  runInTarget: boolean;
  runLine: string;
  runNext: string;
  runProgress: number;
  runPaused: boolean;
};

export function runBannerState(s: RunState, now: number): RunBannerState {
  const st = currentStep(s);
  const next = s.steps[s.stepIdx + 1];
  const rem = remaining(s);
  const paused = s.status !== 'running';
  const pace = currentPace(s);
  const hr = currentHr(s, now);
  const hrTarget = st?.target?.kind === 'hr';
  const metricLabel = hrTarget ? 'FC' : 'PACE';
  const metric = hrTarget ? (hr !== null ? String(hr) : '—') : pace !== null ? formatPaceS(pace) : '—';
  const other = hrTarget ? (pace !== null ? `PACE ${formatPaceS(pace)}` : '') : hr !== null ? `FC ${hr}` : '';
  const line = [st?.target ? `ALVO ${targetText(st.target)}` : '', other].filter(Boolean).join(' · ');
  const big = allDone(s)
    ? `${(s.distM / 1000).toFixed(2).replace('.', ',')} km`
    : rem?.kind === 'distance'
      ? `${Math.round(rem.m)} m`
      : rem?.kind === 'time' && paused
        ? `${Math.floor(rem.s / 60)}:${String(Math.floor(rem.s % 60)).padStart(2, '0')}`
        : rem
          ? ''
          : `${Math.floor((s.movingS - s.stepStartS) / 60)}:${String(Math.floor((s.movingS - s.stepStartS) % 60)).padStart(2, '0')}`;
  const label = allDone(s) ? 'CONCLUÍDO' : paused ? 'PAUSADO' : (st?.label ?? '');
  return {
    phase: 'run',
    exercise: s.workoutName,
    setLabel: '',
    load: '',
    short: big || metric,
    restStart: null,
    restEnd: null,
    runLabel: label,
    runBig: big,
    runEnd: !paused && rem?.kind === 'time' ? Math.round(now / 1000 + rem.s) : null,
    runStart:
      !paused && rem?.kind === 'time' && st?.duration.type === 'time'
        ? Math.round(now / 1000 + rem.s - st.duration.seconds)
        : null,
    runMetricLabel: metricLabel,
    runMetric: metric,
    runInTarget: targetStatus(s, now) === 'ok',
    runLine: line,
    runNext: next ? `${next.spoken}${durationText(next.duration) ? ` · ${durationText(next.duration)}` : ''}` : '',
    runProgress: stepProgress(s),
    runPaused: paused,
  };
}

/** Atualiza o banner quando o que ele mostra muda (no máximo a cada 2 s, menos na troca de etapa). */
export function syncRunBanner(s: RunState) {
  if (!mod || !supported()) return;
  const now = Date.now();
  const b = runBannerState(s, now);
  // runEnd muda 1 s a cada segundo de arredondamento: compara sem ele.
  const key = JSON.stringify({ ...b, runEnd: b.runEnd ? Math.round(b.runEnd / 5) : null, runStart: null, runProgress: Math.round(b.runProgress * 20) });
  const forced = !last || JSON.parse(last).runLabel !== b.runLabel;
  if (key === last || (!forced && now - lastAt < 2000)) return;
  last = key;
  lastAt = now;
  mod.start(s.startedAt / 1000, JSON.stringify(b)).catch((e) => console.warn('syncRunBanner', e));
}

export function endRunBanner() {
  last = '';
  mod?.end().catch(() => {});
}
