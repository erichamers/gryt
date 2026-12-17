import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { colors, spacing, headings, actionText } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';
import { BackButton } from '../../../core/components/BackButton';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import { track } from '../../../core/analytics';
import {
  allDone,
  avgPace,
  currentHr,
  currentPace,
  currentStep,
  remaining,
  stepElapsedS,
  stepProgress,
  targetStatus,
  type RunState,
} from '../domain/run';
import { formatClock, formatPaceS } from '../domain/workout';
import { durationText, targetText } from '../domain/runText';
import { discardRun, finishRun, pauseCurrent, resumeCurrent, skipCurrent, useRun } from '../data/liveRun';

const km = (m: number) => (m / 1000).toFixed(2).replace('.', ',');

// Treino em andamento pelo celular. O "‹" só sai da tela: o treino continua (faixa CORRENDO acima das abas).
export default function RunScreen() {
  const insets = useSafeAreaInsets();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const navigation = useNavigation<any>();
  const run = useRun();
  const [busy, setBusy] = useState(false);
  const [, setNow] = useState(0);

  // Redesenha a cada segundo também quando o estado não muda (pausado).
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!run && !busy) navigation.goBack();
  }, [run, busy, navigation]);

  if (!run) return <View style={styles.container} />;

  function finish() {
    Alert.alert('Finalizar treino?', undefined, [
      { text: 'Continuar treino', style: 'cancel' },
      { text: 'Salvar', onPress: () => void save() },
      {
        text: 'Descartar treino',
        style: 'destructive',
        onPress: () => {
          setBusy(true);
          void discardRun().then(() => navigation.goBack());
        },
      },
    ]);
  }

  async function save() {
    setBusy(true);
    const { id } = await finishRun();
    if (id) navigation.replace('RunActivity', { id });
    else {
      Alert.alert('Não foi possível salvar a corrida.');
      navigation.goBack();
    }
  }

  const now = Date.now();
  const done = allDone(run);
  const st = currentStep(run);
  const paused = run.status !== 'running';
  const rem = remaining(run);
  const status = targetStatus(run, now);
  const pace = currentPace(run);
  const hr = currentHr(run, now);
  const next = run.steps[run.stepIdx + 1];
  const hrTarget = st?.target?.kind === 'hr';
  const inTarget = status === 'ok';

  // Número grande: o que falta da etapa; etapa por volta mostra o tempo dela; no fim, a distância total.
  const big = done
    ? { v: km(run.distM), unit: ' km' }
    : rem?.kind === 'distance'
      ? { v: String(Math.ceil(rem.m)), unit: ' m' }
      : rem?.kind === 'time'
        ? { v: formatClock(Math.ceil(rem.s)), unit: '' }
        : { v: formatClock(stepElapsedS(run)), unit: '' };
  const bigLabel = done ? 'DISTÂNCIA' : paused ? 'PAUSADO' : rem ? 'FALTAM' : 'TEMPO';

  const metric = hrTarget ? (paused || hr === null ? '—' : String(hr)) : paused || pace === null ? '—:—' : formatPaceS(pace);
  const grid: [string, string][] = [
    ['TEMPO', formatClock(run.movingS)],
    ['DISTÂNCIA', km(run.distM)],
    hrTarget ? ['PACE', pace !== null && !paused ? formatPaceS(pace) : '—'] : ['FC', hr !== null ? String(hr) : '—'],
    ['PACE MÉDIO', avgPace(run) !== null ? formatPaceS(avgPace(run)!) : '—'],
  ];

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <BackButton onPress={() => navigation.goBack()} />
        <Pressable onPress={finish} disabled={busy} hitSlop={12}>
          {busy ? <ActivityIndicator color={colors.primaryText} /> : <Text style={styles.action}>Finalizar</Text>}
        </Pressable>
      </View>

      {done ? (
        <Text style={styles.small}>CONCLUÍDO</Text>
      ) : (
        <View style={styles.counter}>
          <Text style={styles.small}>{st?.label}</Text>
          <Text style={styles.small}>
            ETAPA {run.stepIdx + 1} DE {run.steps.length}
          </Text>
        </View>
      )}
      <Dots run={run} />

      <Text style={styles.title} numberOfLines={1}>
        {done ? run.workoutName.toUpperCase() : st?.name.toUpperCase()}
      </Text>
      <Text style={[styles.small, paused && !done && styles.paused]}>{bigLabel}</Text>
      <View style={styles.bigRow}>
        <Text style={[styles.big, big.v.length > 5 && styles.bigLong, paused && !done && styles.dim]} numberOfLines={1}>
          {big.v}
        </Text>
        {big.unit ? <Text style={[styles.bigUnit, paused && !done && styles.dim]}>{big.unit}</Text> : null}
      </View>
      {!done && (
        <View style={styles.bar}>
          <View style={[styles.barFill, paused && styles.barFillDim, { width: `${Math.round(stepProgress(run) * 100)}%` }]} />
        </View>
      )}

      {st?.target && !done ? (
        <View style={[styles.target, inTarget && styles.targetOn]}>
          <View style={styles.row}>
            <Text style={[styles.small, inTarget && styles.green]}>{hrTarget ? 'FC' : 'PACE'}</Text>
            <Text style={[styles.small, inTarget && styles.green]}>ALVO {targetText(st.target)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={[styles.metric, inTarget && styles.green, paused && styles.dim]}>{metric}</Text>
            {status === 'up' || status === 'down' ? (
              <Text style={styles.arrow}>{status === 'up' ? '↑ ACELERE' : '↓ DIMINUA'}</Text>
            ) : null}
          </View>
        </View>
      ) : !done ? (
        <View style={styles.target}>
          <Text style={styles.small}>PACE</Text>
          <Text style={[styles.metric, paused && styles.dim]}>{pace !== null && !paused ? formatPaceS(pace) : '—:—'}</Text>
        </View>
      ) : null}

      <View style={styles.grid}>
        {grid.map(([l, v]) => (
          <View key={l} style={styles.cell}>
            <Text style={styles.small}>{l}</Text>
            <Text style={styles.num}>{v}</Text>
          </View>
        ))}
      </View>

      {next && !done ? (
        <View style={styles.next}>
          <View style={{ flex: 1 }}>
            <Text style={styles.small}>PRÓXIMA</Text>
            <Text style={styles.nextName} numberOfLines={1}>
              {next.spoken}
            </Text>
          </View>
          <Text style={styles.nextVal}>
            {[durationText(next.duration), next.target ? targetText(next.target) : ''].filter(Boolean).join(' · ')}
          </Text>
        </View>
      ) : null}

      <View style={[styles.bottom, { bottom: insets.bottom + spacing.md }]}>
        {done ? (
          <Pressable style={({ pressed }) => [styles.btn, { flex: 1 }, pressed && { opacity: 0.7 }]} onPress={finish}>
            <Text style={styles.btnText}>Finalizar</Text>
          </Pressable>
        ) : paused ? (
          <Pressable
            style={({ pressed }) => [styles.btn, { flex: 1 }, pressed && { opacity: 0.7 }]}
            onPress={() => (track('run_resume'), resumeCurrent())}
          >
            <Text style={styles.btnText}>Continuar</Text>
          </Pressable>
        ) : (
          <>
            <Pressable
              style={({ pressed }) => [styles.btnGray, pressed && { opacity: 0.7 }]}
              onPress={() => (track('run_skip_step'), skipCurrent())}
            >
              <Text style={styles.btnGrayText}>{st?.duration.type === 'lap' ? 'Próxima etapa' : 'Pular etapa'}</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.btn, { flex: 1 }, pressed && { opacity: 0.7 }]}
              onPress={() => (track('run_pause'), pauseCurrent())}
            >
              <Text style={styles.btnText}>Pausar</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

/** Uma marca por etapa: feitas em verde, a atual em branco. Com muitas etapas, só a barra. */
function Dots({ run }: { run: RunState }) {
  if (run.steps.length > 30) return null;
  return (
    <View style={styles.dots}>
      {run.steps.map((_, i) => (
        <View key={i} style={[styles.dot, i < run.stepIdx && styles.dotDone, i === run.stepIdx && styles.dotNow]} />
      ))}
    </View>
  );
}

const mono = 'DMMono_400Regular';
const monoMed = 'DMMono_500Medium';
const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  action: { fontFamily: 'DMSans_500Medium', fontSize: 17, color: colors.primaryText, ...actionText },
  counter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs },
  small: { fontFamily: mono, fontSize: 11, letterSpacing: 2, color: colors.textMuted },
  paused: { color: colors.primaryText },
  green: { color: colors.primaryText },
  dim: { color: colors.textSubtle },
  dots: { flexDirection: 'row', gap: 4, marginTop: 6 },
  dot: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.border },
  dotDone: { backgroundColor: colors.primaryGraphic },
  dotNow: { backgroundColor: colors.text },
  title: { ...headings.screenTitle, marginTop: spacing.md },
  big: { fontFamily: monoMed, fontSize: 84, lineHeight: 92, letterSpacing: -2, color: colors.text },
  bigLong: { fontSize: 64, lineHeight: 92 },
  bigRow: { flexDirection: 'row', alignItems: 'baseline' },
  bigUnit: { fontFamily: monoMed, fontSize: 36, color: colors.text },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceAlt, marginTop: spacing.sm, marginBottom: spacing.lg, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: colors.primaryGraphic },
  barFillDim: { backgroundColor: colors.textSubtle },
  target: { borderWidth: 1.5, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14 },
  targetOn: { borderColor: colors.primaryBorder },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metric: { fontFamily: monoMed, fontSize: 52, lineHeight: 60, color: colors.text },
  arrow: { fontFamily: mono, fontSize: 15, letterSpacing: 1, color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.lg, rowGap: spacing.md },
  cell: { width: '50%' },
  num: { fontFamily: mono, fontSize: 24, color: colors.text, marginTop: 2 },
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginTop: spacing.lg,
    gap: spacing.md,
  },
  nextName: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.text, marginTop: 2 },
  nextVal: { fontFamily: mono, fontSize: 13, color: colors.textMuted },
  bottom: { position: 'absolute', left: spacing.screenHorizontal, right: spacing.screenHorizontal, flexDirection: 'row', gap: 10 },
  btn: primaryButtonStyle,
  btnText: primaryButtonText,
  btnGray: { ...primaryButtonStyle, flex: 1, backgroundColor: colors.surfaceAlt },
  btnGrayText: { ...primaryButtonText, color: colors.text },
}));
