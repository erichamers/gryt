import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, Text, View, type ViewToken } from 'react-native';
import { colors, spacing, typography, labelTag } from '../../../core/theme';
import { fetchActivitiesBetween, type ActivitySummary } from '../data/activities';
import { fetchPlannedBetween, type PlannedWorkout } from '../data/workouts';
import { completion, pairDone, withManualDone } from '../domain/done';
import { activityDayKey, daysRange, keyOf, MONTH_NAMES, weekOf, WEEKDAY_LABELS, type DayKey } from '../domain/calendar';
import { formatDuration, formatKm } from '../domain/format';
import { totals, type Context } from '../domain/workout';
import { themedStyles } from '../../../core/theme/themedStyles';
import { useModuleSlots, type DayEntry } from '../../../core/moduleSlots';

// Painel SEMANA da Home: desliza entre semanas. Feito x planejado (km, tempo, treinos).
// Barras = tempo do dia: corrida (verde) em cima da força (verde escuro), cada uma com o planejado
// em contorno e o feito em cheio. Na corrida, o cheio é quanto do treino foi cumprido, pela métrica
// de cada etapa (tempo ou distância). Sessões de outros módulos (força) somam no TEMPO e nos TREINOS; KM é só corrida.

const PAST_WEEKS = 104;
const FUTURE_WEEKS = 52;
const GAP = spacing.sm;
/** O painel ocupa a largura da tela; o card fica alinhado aos outros e as semanas vizinhas aparecem nas laterais. */
const INSET = spacing.screenHorizontal;
const BAR_MAX = 90;
/** Pace usado só para a altura da barra quando o treino não permite estimar o tempo. */
const FALLBACK_PACE_S = 360;
/** Espaço entre corrida e força no mesmo dia. */
const SEG_GAP = 2;

type WeekData = { activities: ActivitySummary[]; planned: PlannedWorkout[]; extra: DayEntry[] };

function shiftDay(key: DayKey, days: number): DayKey {
  const [y, m, d] = key.split('-').map(Number);
  const x = new Date(y, m - 1, d + days);
  return keyOf(x.getFullYear(), x.getMonth(), x.getDate());
}

const mon = (m: number) => MONTH_NAMES[m - 1].slice(0, 3).toUpperCase();

/** "30 NOV – 6 DEZ"; "7 – 13 DEZ" */
function rangeLabel(days: DayKey[]): string {
  const [, fm, fd] = days[0].split('-').map(Number);
  const [, lm, ld] = days[6].split('-').map(Number);
  return fm === lm ? `${fd} – ${ld} ${mon(lm)}` : `${fd} ${mon(fm)} – ${ld} ${mon(lm)}`;
}

type Props = { today: DayKey; ctx: Context; reloadKey: number; onDayPress: (day: DayKey) => void };

export default function WeekPanel({ today, ctx, reloadKey, onDayPress }: Props) {
  const [screenWidth, setScreenWidth] = useState(0);
  const width = screenWidth - 2 * INSET; // largura do card
  const [cache, setCache] = useState<Record<DayKey, WeekData>>({});
  const [visible, setVisible] = useState(PAST_WEEKS);
  const { days: other } = useModuleSlots();
  const currentMonday = useMemo(() => weekOf(today)[0], [today]);
  /** Semanas pedidas desde o último recarregamento. */
  const pending = useRef(new Set<DayKey>());
  const generation = useRef(0);

  const mondayAt = useCallback((index: number) => shiftDay(currentMonday, (index - PAST_WEEKS) * 7), [currentMonday]);

  const loadWeek = useCallback(async (monday: DayKey) => {
    if (pending.current.has(monday)) return;
    pending.current.add(monday);
    const gen = generation.current;
    const days = weekOf(monday);
    const { from, to } = daysRange(days);
    try {
      const [activities, planned, extra] = await Promise.all([
        fetchActivitiesBetween(from, to, { withLaps: true }),
        fetchPlannedBetween(days[0], days[6]).catch((e) => {
          console.warn('fetchPlannedBetween falhou', e);
          return [] as PlannedWorkout[];
        }),
        other ? other.fetchDays(days[0], days[6]).catch(() => [] as DayEntry[]) : Promise.resolve([] as DayEntry[]),
      ]);
      if (gen === generation.current) setCache((c) => ({ ...c, [monday]: { activities, planned, extra } }));
    } catch (e) {
      console.warn('WeekPanel load falhou', e);
      if (gen === generation.current) pending.current.delete(monday); // tenta de novo na próxima vez
    }
  }, [other]);

  // Recarrega (foco na Home, corrida excluída/restaurada): guarda o que já tem até chegar o novo.
  useEffect(() => {
    generation.current += 1;
    pending.current = new Set();
    setCache((c) => {
      const keep: Record<DayKey, WeekData> = {};
      for (const i of [visible - 1, visible, visible + 1]) {
        const k = mondayAt(i);
        if (c[k]) keep[k] = c[k];
      }
      return keep;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey, currentMonday]);

  useEffect(() => {
    for (const i of [visible, visible - 1, visible + 1]) {
      if (i < 0 || i > PAST_WEEKS + FUTURE_WEEKS) continue;
      loadWeek(mondayAt(i)); // ignora semanas já carregadas (ou carregando) desde o último recarregamento
    }
  }, [visible, reloadKey, currentMonday, loadWeek, mondayAt]);

  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems.find((v) => v.index !== null);
    if (first?.index != null) setVisible(first.index);
  }).current;

  const indexes = useMemo(() => Array.from({ length: PAST_WEEKS + FUTURE_WEEKS + 1 }, (_, i) => i), []);

  return (
    <View style={styles.wrap} onLayout={(e) => setScreenWidth(e.nativeEvent.layout.width)}>
      {screenWidth > 0 && (
        <FlatList
          data={indexes}
          keyExtractor={(i) => String(i)}
          horizontal
          snapToInterval={width + GAP}
          decelerationRate="fast"
          disableIntervalMomentum
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingLeft: INSET, paddingRight: INSET - GAP }}
          initialScrollIndex={PAST_WEEKS}
          // Offset sem o INSET de propósito: rolar até o item i deixa o card i alinhado em INSET.
          getItemLayout={(_, i) => ({ length: width + GAP, offset: (width + GAP) * i, index: i })}
          initialNumToRender={1}
          windowSize={3}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          onViewableItemsChanged={onViewable}
          renderItem={({ item }) => {
            const monday = mondayAt(item);
            return (
              <View style={{ width: width + GAP, paddingRight: GAP }}>
                <WeekCard monday={monday} today={today} data={cache[monday]} ctx={ctx} legend={!!other} onDayPress={onDayPress} />
              </View>
            );
          }}
          extraData={cache}
        />
      )}
    </View>
  );
}

type CardProps = {
  monday: DayKey;
  today: DayKey;
  data: WeekData | undefined;
  ctx: Context;
  /** Com força no app: legenda CORRIDA / FORÇA embaixo das barras. */
  legend: boolean;
  onDayPress: (day: DayKey) => void;
};

const WeekCard = memo(function WeekCard({ monday, today, data, ctx, legend, onDayPress }: CardProps) {
  const days = useMemo(() => weekOf(monday), [monday]);

  const view = useMemo(() => {
    const runs: Record<DayKey, ActivitySummary[]> = {};
    for (const a of withManualDone(data?.activities ?? [], data?.planned ?? [], ctx)) (runs[activityDayKey(a.startTime, a.utcOffsetS)] ??= []).push(a);
    const weekRuns = days.flatMap((d) => runs[d] ?? []);

    let pMeters = 0;
    let pSeconds = 0;
    let pMetersEst = false;
    let pSecondsEst = false;
    const plannedByDay: Record<DayKey, { p: PlannedWorkout; s: number }[]> = {};
    for (const p of data?.planned ?? []) {
      const t = totals(p.workout.steps, ctx);
      if (t.hasMeters) pMeters += t.meters;
      if (t.metersEstimated) pMetersEst = true;
      if (t.hasSeconds) pSeconds += t.seconds;
      if (t.secondsEstimated) pSecondsEst = true;
      const sec = t.hasSeconds ? t.seconds : t.hasMeters ? (t.meters / 1000) * FALLBACK_PACE_S : 0;
      (plannedByDay[p.day] ??= []).push({ p, s: sec });
    }
    const realByDay: Record<DayKey, ActivitySummary[]> = {};
    for (const a of data?.activities ?? []) (realByDay[activityDayKey(a.startTime, a.utcOffsetS)] ??= []).push(a);
    const extraByDay: Record<DayKey, DayEntry[]> = {};
    for (const e of data?.extra ?? []) (extraByDay[e.day as DayKey] ??= []).push(e);

    // Cada dia: corrida e força, cada uma com o tempo planejado (contorno) e o feito (cheio).
    // Treino de corrida feito enche o contorno na proporção do que foi cumprido; corrida fora do
    // planejado soma seu tempo por cima.
    const bars = days.map((d) => {
      const list = plannedByDay[d] ?? [];
      const real = realByDay[d] ?? [];
      const { doneBy, loose } = pairDone(list.map((x) => x.p), real);
      let runDone = loose.reduce((t, a) => t + (a.durationS ?? 0), 0);
      for (const { p, s: sec } of list) {
        const run = doneBy[p.id];
        runDone += sec * (run ? completion(p.workout.steps, run, ctx) : p.doneAt ? 1 : 0);
      }
      const extra = extraByDay[d] ?? [];
      return {
        ran: real.length > 0 || list.some((x) => x.p.doneAt),
        run: { done: runDone, planned: list.length ? list.reduce((t, x) => t + x.s, 0) : undefined },
        strength: {
          done: extra.reduce((t, e) => t + (e.done ? (e.durationS ?? 0) : 0), 0),
          planned: extra.length ? extra.reduce((t, e) => t + (e.plannedS ?? 0), 0) : undefined,
          any: extra.length > 0,
        },
      };
    });
    const segH = (x: { done: number; planned?: number }) => Math.max(x.done, x.planned ?? 0);
    const max = Math.max(...bars.map((b) => segH(b.run) + segH(b.strength)), 1);

    const extraDone = (data?.extra ?? []).filter((e) => e.done);
    // Força no TEMPO planejado: duração estimada pelos exercícios.
    for (const e of data?.extra ?? []) {
      if (!e.plannedS) continue;
      pSeconds += e.plannedS;
      pSecondsEst = true;
    }

    return {
      bars,
      max,
      runMeters: weekRuns.reduce((s, a) => s + (a.distanceM ?? 0), 0),
      runSeconds: weekRuns.reduce((s, a) => s + (a.durationS ?? 0), 0) + extraDone.reduce((s, e) => s + (e.durationS ?? 0), 0),
      runCount: weekRuns.length + extraDone.length,
      pMeters,
      pSeconds,
      pMetersEst,
      pSecondsEst,
      // Sessão de força agendada continua a mesma depois de feita: conta no planejado feita ou não.
      pCount: (data?.planned.length ?? 0) + (data?.extra.length ?? 0),
    };
  }, [data, days, ctx]);

  const loading = data === undefined;
  const v = (text: string) => (loading ? '—' : text);
  const done = [v(formatKm(view.runMeters || null)), v(formatDuration(view.runSeconds || null)), v(view.runCount ? String(view.runCount) : '—')];
  const planned = [
    v(view.pMeters > 0 ? `${view.pMetersEst ? '~' : ''}${plannedKm(view.pMeters, view.pMetersEst)}` : '—'),
    v(view.pSeconds > 0 ? `${view.pSecondsEst ? '~' : ''}${formatDuration(view.pSeconds)}` : '—'),
    v(view.pCount ? String(view.pCount) : '—'),
  ];

  return (
    <View style={styles.card}>
      <View style={styles.labelRow}>
        <Text style={styles.cardLabel}>SEMANA</Text>
        <Text style={styles.range}>{rangeLabel(days)}</Text>
      </View>
      <View style={styles.table}>
        <View style={styles.rowLabels}>
          <Text style={styles.colHead}> </Text>
          <Text style={[styles.rowLabel, styles.rowDone]}>FEITO</Text>
          <Text style={[styles.rowLabel, styles.rowPlanned]}>PLANEJADO</Text>
        </View>
        {['KM', 'TEMPO', 'TREINOS'].map((label, i) => (
          <View key={label} style={{ flex: STAT_FLEX[i] }}>
            <Text style={styles.colHead}>{label}</Text>
            <Text style={[styles.doneValue, done[i] === '—' && styles.statEmpty]} numberOfLines={1}>
              {done[i]}
            </Text>
            <Text style={[styles.plannedValue, planned[i] === '—' && styles.statEmpty]} numberOfLines={1}>
              {planned[i]}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.bars}>
        {days.map((d, i) => {
          const b = view.bars[i];
          // Altura em px de cada parte; o espaço entre corrida e força sai da parte de cima.
          const scale = (x: number) => (x / view.max) * BAR_MAX;
          const hasRun = b.run.planned !== undefined || b.run.done > 0;
          const hasStrength = b.strength.any;
          const gap = hasRun && hasStrength ? SEG_GAP : 0;
          const rp = b.run.planned !== undefined ? Math.max(6, scale(b.run.planned) - gap) : 0;
          const rd = b.run.done > 0 ? Math.max(4, scale(b.run.done) - gap) : 0;
          const sp = b.strength.planned !== undefined ? Math.max(6, scale(b.strength.planned)) : 0;
          const sd = b.strength.done > 0 ? Math.max(4, scale(b.strength.done)) : 0;
          const runH = Math.max(rp, rd);
          const strH = Math.max(sp, sd);
          return (
            <Pressable
              key={d}
              style={({ pressed }) => [styles.barCol, pressed && styles.barPressed]}
              onPress={() => onDayPress(d)}
              hitSlop={{ top: 8, bottom: 8 }}
            >
              <View style={styles.barTrack}>
                {runH > 0 ? (
                  <View style={[styles.seg, { height: runH, marginBottom: gap }]}>
                    {rp > 0 ? <View style={[styles.barPlanned, { height: rp }]} /> : null}
                    {rd > 0 ? <View style={[styles.bar, { height: rd }]} /> : null}
                  </View>
                ) : b.ran && !hasStrength ? (
                  <View style={styles.barDot} />
                ) : null}
                {strH > 0 ? (
                  <View style={[styles.seg, { height: strH }]}>
                    {sp > 0 ? <View style={[styles.barPlannedStrength, { height: sp }]} /> : null}
                    {sd > 0 ? <View style={[styles.barStrength, { height: sd }]} /> : null}
                  </View>
                ) : null}
                {!hasRun && !hasStrength && !b.ran ? <View style={styles.barEmpty} /> : null}
              </View>
              <Text style={[styles.barLabel, d === today && styles.barLabelToday]}>{WEEKDAY_LABELS[i]}</Text>
            </Pressable>
          );
        })}
      </View>
      {legend ? (
        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, styles.legendRun]} />
            <Text style={styles.legendText}>CORRIDA</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, styles.legendStrength]} />
            <Text style={styles.legendText}>FORÇA</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
});

/** Km planejado sem unidade: exato como nas etapas ("50", "9,5"), estimado com 1 casa. */
function plannedKm(m: number, estimated: boolean): string {
  const km = m / 1000;
  return estimated ? km.toFixed(1).replace('.', ',') : (Math.round(km * 100) / 100).toString().replace('.', ',');
}

// TEMPO ("3:48:10") precisa de mais espaço que o número de corridas.
const STAT_FLEX = [1, 1.35, 0.75];

const mono = 'DMMono_400Regular';

const styles = themedStyles(() => ({
  wrap: { marginBottom: spacing.md, marginHorizontal: -INSET },
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: spacing.md },
  cardLabel: { ...typography.tiny, fontFamily: mono, letterSpacing: 2, color: colors.primaryText, ...labelTag },
  // Mesmo respiro do rótulo (labelTag), para a data ficar na linha do SEMANA.
  range: { ...typography.tiny, fontFamily: mono, letterSpacing: 1, color: colors.textSubtle, paddingTop: 3, paddingBottom: 2 },
  table: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xs },
  rowLabels: {},
  colHead: { fontFamily: mono, fontSize: 9, letterSpacing: 1, color: colors.textSubtle, marginBottom: 4 },
  rowLabel: { fontFamily: mono, fontSize: 10, letterSpacing: 1, color: colors.textSubtle },
  // Mesma altura das linhas de valores, para o rótulo ficar alinhado ao número.
  rowDone: { lineHeight: 28, marginTop: 2 },
  rowPlanned: { lineHeight: 22, marginTop: 4 },
  doneValue: { fontFamily: mono, fontSize: 19, lineHeight: 28, color: colors.text, marginTop: 2 },
  plannedValue: { fontFamily: mono, fontSize: 14, lineHeight: 22, color: colors.textMuted, marginTop: 4 },
  statEmpty: { color: colors.textSubtle },
  bars: { flexDirection: 'row', marginTop: spacing.lg + 4 },
  barCol: { flex: 1, alignItems: 'center' },
  barPressed: { opacity: 0.7 },
  barTrack: { height: BAR_MAX, width: 14, justifyContent: 'flex-end', alignItems: 'center' },
  seg: { width: 14, justifyContent: 'flex-end' },
  bar: { width: 14, borderRadius: 3, backgroundColor: colors.primaryGraphic },
  barPlanned: { position: 'absolute', bottom: 0, width: 14, borderRadius: 3, borderWidth: 1, borderColor: colors.primaryBorder },
  barStrength: { width: 14, borderRadius: 3, backgroundColor: colors.secondaryGraphic },
  barPlannedStrength: { position: 'absolute', bottom: 0, width: 14, borderRadius: 3, borderWidth: 1, borderColor: colors.secondaryGraphic },
  barDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primaryGraphic },
  barEmpty: { width: 14, height: 2, borderRadius: 1, backgroundColor: colors.border },
  barLabel: { fontFamily: mono, fontSize: 11, color: colors.textSubtle, marginTop: spacing.xs },
  barLabelToday: { color: colors.primaryText },
  legend: { flexDirection: 'row', justifyContent: 'center', gap: spacing.md, marginTop: spacing.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 2 },
  legendRun: { backgroundColor: colors.primaryGraphic },
  legendStrength: { backgroundColor: colors.secondaryGraphic },
  legendText: { fontFamily: mono, fontSize: 9, letterSpacing: 1, color: colors.textSubtle },
}));
