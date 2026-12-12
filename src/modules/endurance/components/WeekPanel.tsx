import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, Text, View, type ViewToken } from 'react-native';
import { colors, spacing, typography, labelTag } from '../../../core/theme';
import { fetchActivitiesBetween, type ActivitySummary } from '../data/activities';
import { fetchPlannedBetween, type PlannedWorkout } from '../data/workouts';
import { withManualDone } from '../domain/done';
import { activityDayKey, daysRange, keyOf, MONTH_NAMES, weekOf, WEEKDAY_LABELS, type DayKey } from '../domain/calendar';
import { formatDuration, formatKm } from '../domain/format';
import { totals, type Context } from '../domain/workout';
import { themedStyles } from '../../../core/theme/themedStyles';

// Painel SEMANA da Home: desliza entre semanas. Corridas feitas = barras cheias;
// treinos agendados de hoje em diante (sem corrida no dia) = barras vazadas.

const PAST_WEEKS = 104;
const FUTURE_WEEKS = 52;
const GAP = spacing.sm;
/** O painel ocupa a largura da tela; o card fica alinhado aos outros e as semanas vizinhas aparecem nas laterais. */
const INSET = spacing.screenHorizontal;
const BAR_MAX = 56;
/** Pace usado só para a altura da barra quando o treino não permite estimar distância. */
const FALLBACK_PACE_S = 360;

type WeekData = { activities: ActivitySummary[]; planned: PlannedWorkout[] };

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
      const [activities, planned] = await Promise.all([
        fetchActivitiesBetween(from, to),
        fetchPlannedBetween(days[0], days[6]).catch((e) => {
          console.warn('fetchPlannedBetween falhou', e);
          return [] as PlannedWorkout[];
        }),
      ]);
      if (gen === generation.current) setCache((c) => ({ ...c, [monday]: { activities, planned } }));
    } catch (e) {
      console.warn('WeekPanel load falhou', e);
      if (gen === generation.current) pending.current.delete(monday); // tenta de novo na próxima vez
    }
  }, []);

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
                <WeekCard monday={monday} today={today} data={cache[monday]} ctx={ctx} onDayPress={onDayPress} />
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
  onDayPress: (day: DayKey) => void;
};

const WeekCard = memo(function WeekCard({ monday, today, data, ctx, onDayPress }: CardProps) {
  const days = useMemo(() => weekOf(monday), [monday]);
  const future = days[0] > today;

  const view = useMemo(() => {
    const runs: Record<DayKey, ActivitySummary[]> = {};
    for (const a of withManualDone(data?.activities ?? [], data?.planned ?? [], ctx)) (runs[activityDayKey(a.startTime, a.utcOffsetS)] ??= []).push(a);
    const weekRuns = days.flatMap((d) => runs[d] ?? []);

    const plannedMeters: Record<DayKey, number> = {};
    let pMeters = 0;
    let pSeconds = 0;
    let pCount = 0;
    let pHasMeters = false;
    let pHasSeconds = false;
    for (const p of data?.planned ?? []) {
      const t = totals(p.workout.steps, ctx);
      pCount += 1;
      if (t.hasMeters) {
        pMeters += t.meters;
        pHasMeters = true;
      }
      if (t.hasSeconds) {
        pSeconds += t.seconds;
        pHasSeconds = true;
      }
      const m = t.hasMeters ? t.meters : t.hasSeconds ? (t.seconds / FALLBACK_PACE_S) * 1000 : 0;
      plannedMeters[p.day] = (plannedMeters[p.day] ?? 0) + m;
    }

    const bars = days.map((d) => {
      const ran = (runs[d] ?? []).length > 0;
      if (ran) return { kind: 'run' as const, meters: (runs[d] ?? []).reduce((s, a) => s + (a.distanceM ?? 0), 0) };
      if (d >= today && plannedMeters[d] !== undefined) return { kind: 'planned' as const, meters: plannedMeters[d] };
      return { kind: 'none' as const, meters: 0 };
    });
    const max = Math.max(...bars.map((b) => b.meters), 1);

    return {
      bars,
      max,
      runMeters: weekRuns.reduce((s, a) => s + (a.distanceM ?? 0), 0),
      runSeconds: weekRuns.reduce((s, a) => s + (a.durationS ?? 0), 0),
      runCount: weekRuns.length,
      pMeters: pHasMeters ? pMeters : 0,
      pSeconds: pHasSeconds ? pSeconds : 0,
      pCount,
    };
  }, [data, days, today, ctx]);

  const loading = data === undefined;
  const stats = future
    ? [
        { label: 'KM', value: loading ? '—' : formatKm(view.pMeters || null) },
        { label: 'TEMPO', value: loading ? '—' : formatDuration(view.pSeconds || null) },
        { label: 'TREINOS', value: loading ? '—' : String(view.pCount) },
      ]
    : [
        { label: 'KM', value: loading ? '—' : formatKm(view.runMeters || null) },
        { label: 'TEMPO', value: loading ? '—' : formatDuration(view.runSeconds || null) },
        { label: 'CORRIDAS', value: loading ? '—' : String(view.runCount) },
      ];

  return (
    <View style={styles.card}>
      <View style={styles.labelRow}>
        <Text style={styles.cardLabel}>SEMANA</Text>
        <Text style={styles.range}>{rangeLabel(days)}</Text>
      </View>
      <View style={styles.statsRow}>
        {stats.map((s, i) => (
          <View key={s.label} style={{ flex: STAT_FLEX[i] }}>
            <Text style={[styles.statValue, future && styles.statPlanned, s.value === '—' && styles.statEmpty]} numberOfLines={1}>
              {s.value}
            </Text>
            <Text style={styles.statLabel}>{s.label}</Text>
          </View>
        ))}
      </View>
      <View style={styles.bars}>
        {days.map((d, i) => {
          const b = view.bars[i];
          const h = b.meters > 0 ? Math.max(4, (b.meters / view.max) * BAR_MAX) : 0;
          let bar;
          if (b.kind === 'run') bar = h > 0 ? <View style={[styles.bar, { height: h }]} /> : <View style={styles.barDot} />;
          else if (b.kind === 'planned') bar = <View style={[styles.barPlanned, { height: Math.max(h, 6) }]} />;
          else bar = <View style={styles.barEmpty} />;
          return (
            <Pressable
              key={d}
              style={({ pressed }) => [styles.barCol, pressed && styles.barPressed]}
              onPress={() => onDayPress(d)}
              hitSlop={{ top: 8, bottom: 8 }}
            >
              <View style={styles.barTrack}>{bar}</View>
              <Text style={[styles.barLabel, d === today && styles.barLabelToday]}>{WEEKDAY_LABELS[i]}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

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
  statsRow: { flexDirection: 'row' },
  statValue: { fontFamily: mono, fontSize: 24, color: colors.text },
  statPlanned: { color: colors.textMuted },
  statEmpty: { color: colors.textSubtle },
  statLabel: { ...typography.tiny, fontFamily: mono, letterSpacing: 1, color: colors.textSubtle, marginTop: 2 },
  bars: { flexDirection: 'row', marginTop: spacing.lg },
  barCol: { flex: 1, alignItems: 'center' },
  barPressed: { opacity: 0.7 },
  barTrack: { height: BAR_MAX, justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: 14, borderRadius: 3, backgroundColor: colors.primaryGraphic },
  barPlanned: { width: 14, borderRadius: 3, borderWidth: 1, borderColor: colors.primaryBorder },
  barDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primaryGraphic },
  barEmpty: { width: 14, height: 2, borderRadius: 1, backgroundColor: colors.border },
  barLabel: { fontFamily: mono, fontSize: 11, color: colors.textSubtle, marginTop: spacing.xs },
  barLabelToday: { color: colors.primaryText },
}));
