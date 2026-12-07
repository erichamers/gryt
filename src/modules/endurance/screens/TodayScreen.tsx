import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Logo } from '../../../core/components/Logo';
import { colors, spacing, typography } from '../../../core/theme';
import { onActivitiesChanged } from '../data/activityEvents';
import ActivityRow from '../components/ActivityRow';
import WorkoutCard from '../components/WorkoutCard';
import { fetchPlannedBetween, type PlannedWorkout } from '../data/workouts';
import { useTrainingContext } from '../hooks/useTrainingContext';
import { fetchActivitiesBetween, fetchLatestActivity, type ActivitySummary } from '../data/activities';
import {
  activityDayKey,
  daysRange,
  formatDayTitle,
  todayKey,
  weekOf,
  WEEKDAY_LABELS,
  type DayKey,
} from '../domain/calendar';
import { formatDuration, formatKm } from '../domain/format';
import type { EnduranceStackParamList } from '../navigation/types';

type Nav = NativeStackNavigationProp<EnduranceStackParamList, 'Today'>;

type Data = { week: ActivitySummary[]; latest: ActivitySummary | null; planned: PlannedWorkout[] };

// Aba Home: métricas no topo, treino do dia e última corrida.
export default function TodayScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const [today, setToday] = useState<DayKey>(todayKey);
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const ctx = useTrainingContext();

  const days = useMemo(() => weekOf(today), [today]);

  const load = useCallback(async () => {
    const now = todayKey();
    if (now !== today) setToday(now);
    const { from, to } = daysRange(weekOf(now));
    try {
      const [week, latest, planned] = await Promise.all([
        fetchActivitiesBetween(from, to),
        fetchLatestActivity(),
        fetchPlannedBetween(now, now).catch((e) => {
          console.warn('fetchPlannedBetween falhou', e);
          return [] as PlannedWorkout[];
        }),
      ]);
      setData({ week, latest, planned });
      setFailed(false);
    } catch (e) {
      console.warn('TodayScreen load falhou', e);
      setFailed(true);
      setData((prev) => prev ?? { week: [], latest: null, planned: [] });
    }
  }, [today]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => onActivitiesChanged(() => void load()), [load]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const byDay = useMemo(() => {
    const map: Record<DayKey, ActivitySummary[]> = {};
    for (const a of data?.week ?? []) (map[activityDayKey(a.startTime, a.utcOffsetS)] ??= []).push(a);
    return map;
  }, [data]);

  const weekActivities = days.flatMap((d) => byDay[d] ?? []);
  const weekMeters = weekActivities.reduce((s, a) => s + (a.distanceM ?? 0), 0);
  const weekSeconds = weekActivities.reduce((s, a) => s + (a.durationS ?? 0), 0);
  const dayMeters = days.map((d) => (byDay[d] ?? []).reduce((s, a) => s + (a.distanceM ?? 0), 0));
  const maxDay = Math.max(...dayMeters, 1);
  const todayActivities = byDay[today] ?? [];
  const latest = data?.latest && !todayActivities.some((a) => a.id === data.latest?.id) ? data.latest : null;

  const open = (id: string) => navigation.navigate('ActivityDetail', { id });

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={{ paddingTop: spacing.lg, paddingBottom: spacing.xxxl }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}
      >
        <View style={styles.header}>
          <Logo />
        </View>
        <Text style={styles.date}>{formatDayTitle(today).toUpperCase()}</Text>

        {data === null ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xxxl }} />
        ) : (
          <>
            <View style={styles.card}>
              <Text style={styles.cardLabel}>CARGA</Text>
              <View style={styles.statsRow}>
                <Stat label="FITNESS" value="—" />
                <Stat label="FADIGA" value="—" />
                <Stat label="FORMA" value="—" />
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardLabel}>SEMANA</Text>
              <View style={styles.statsRow}>
                <Stat label="KM" value={formatKm(weekMeters || null)} />
                <Stat label="TEMPO" value={formatDuration(weekSeconds || null)} />
                <Stat label="CORRIDAS" value={String(weekActivities.length)} />
              </View>
              <View style={styles.bars}>
                {days.map((d, i) => {
                  const h = dayMeters[i] > 0 ? Math.max(4, (dayMeters[i] / maxDay) * BAR_MAX) : 0;
                  const ran = (byDay[d] ?? []).length > 0;
                  return (
                    <View key={d} style={styles.barCol}>
                      <View style={styles.barTrack}>
                        {h > 0 ? (
                          <View style={[styles.bar, { height: h }]} />
                        ) : ran ? (
                          <View style={styles.barDot} />
                        ) : (
                          <View style={styles.barEmpty} />
                        )}
                      </View>
                      <Text style={[styles.barLabel, d === today && styles.barLabelToday]}>{WEEKDAY_LABELS[i]}</Text>
                    </View>
                  );
                })}
              </View>
            </View>

            <Text style={styles.sectionLabel}>TREINO DO DIA</Text>
            {(data.planned ?? []).map((p) => (
              <View key={p.id} style={{ marginBottom: spacing.md }}>
                <WorkoutCard
                  workout={p.workout}
                  ctx={ctx}
                  label="PLANEJADO"
                  onPress={() => navigation.navigate('WorkoutBuilder', { plannedId: p.id })}
                />
              </View>
            ))}
            {todayActivities.length === 0 ? (
              data.planned.length ? null : (
                <View style={[styles.card, styles.emptyCard]}>
                  <Text style={styles.empty}>{failed ? 'Não foi possível carregar.' : 'Nenhum treino para hoje.'}</Text>
                </View>
              )
            ) : (
              todayActivities.map((a) => (
                <View key={a.id} style={{ marginBottom: spacing.md }}>
                  <ActivityRow activity={a} onPress={() => open(a.id)} />
                </View>
              ))
            )}

            {latest && (
              <>
                <Text style={[styles.sectionLabel, { marginTop: spacing.lg }]}>ÚLTIMA CORRIDA</Text>
                <ActivityRow activity={latest} onPress={() => open(latest.id)} showDate />
              </>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={[styles.statValue, value === '—' && styles.statEmpty]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const mono = 'DMMono_400Regular';
const BAR_MAX = 56;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  header: { marginBottom: spacing.md },
  date: { ...typography.tiny, fontFamily: mono, letterSpacing: 2, color: colors.textMuted, marginBottom: spacing.lg },
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, marginBottom: spacing.md },
  cardLabel: {
    ...typography.tiny,
    fontFamily: mono,
    letterSpacing: 2,
    color: colors.primary,
    marginBottom: spacing.md,
  },
  sectionLabel: {
    ...typography.tiny,
    fontFamily: mono,
    letterSpacing: 2,
    color: colors.primary,
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  statsRow: { flexDirection: 'row' },
  statValue: { fontFamily: mono, fontSize: 24, color: colors.text },
  statEmpty: { color: colors.textSubtle },
  statLabel: { ...typography.tiny, fontFamily: mono, letterSpacing: 1, color: colors.textSubtle, marginTop: 2 },
  bars: { flexDirection: 'row', marginTop: spacing.lg },
  barCol: { flex: 1, alignItems: 'center' },
  barTrack: { height: BAR_MAX, justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: 14, borderRadius: 3, backgroundColor: colors.primary },
  barDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },
  barEmpty: { width: 14, height: 2, borderRadius: 1, backgroundColor: colors.border },
  barLabel: { fontFamily: mono, fontSize: 11, color: colors.textSubtle, marginTop: spacing.xs },
  barLabelToday: { color: colors.primary },
  emptyCard: { paddingVertical: spacing.xl },
  empty: { ...typography.small, color: colors.textSubtle, textAlign: 'center' },
});
