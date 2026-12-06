import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Logo } from '../../../core/components/Logo';
import { colors, spacing, typography } from '../../../core/theme';
import ActivityRow from '../components/ActivityRow';
import MonthCalendar, { type DayMark } from '../components/MonthCalendar';
import { fetchActivitiesBetween, type ActivitySummary } from '../data/activities';
import { activityDayKey, formatDayTitle, gridRange, monthGrid, todayKey, type DayKey } from '../domain/calendar';
import type { EnduranceStackParamList } from '../navigation/types';

type Nav = NativeStackNavigationProp<EnduranceStackParamList, 'EnduranceHome'>;

// Aba Corrida: calendário do mês com as atividades; tocar num dia lista as atividades dele.
export default function EnduranceHomeScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const today = todayKey();
  const [view, setView] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [selected, setSelected] = useState<DayKey>(today);
  const [activities, setActivities] = useState<ActivitySummary[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  const weeks = useMemo(() => monthGrid(view.year, view.month), [view]);

  const load = useCallback(async () => {
    const { from, to } = gridRange(weeks);
    try {
      setActivities(await fetchActivitiesBetween(from, to));
      setFailed(false);
    } catch (e) {
      console.warn('fetchActivitiesBetween falhou', e);
      setFailed(true);
      setActivities((prev) => prev ?? []);
    }
  }, [weeks]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const byDay = useMemo(() => {
    const map: Record<DayKey, ActivitySummary[]> = {};
    for (const a of activities ?? []) (map[activityDayKey(a.startTime, a.utcOffsetS)] ??= []).push(a);
    return map;
  }, [activities]);

  const marks = useMemo(() => {
    const out: Record<DayKey, DayMark> = {};
    for (const [key, list] of Object.entries(byDay)) {
      const meters = list.reduce((sum, a) => sum + (a.distanceM ?? 0), 0);
      out[key] = { distanceKm: meters > 0 ? meters / 1000 : null, count: list.length };
    }
    return out;
  }, [byDay]);

  function shiftMonth(delta: number) {
    setView(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const dayActivities = byDay[selected] ?? [];

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.lg }]}>
      <View style={styles.header}>
        <Logo />
      </View>
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}
      >
        <View style={styles.calendarCard}>
          <MonthCalendar
            year={view.year}
            month={view.month}
            weeks={weeks}
            selected={selected}
            today={today}
            marks={marks}
            onSelect={setSelected}
            onPrev={() => shiftMonth(-1)}
            onNext={() => shiftMonth(1)}
          />
        </View>

        <Text style={styles.dayTitle}>{formatDayTitle(selected).toUpperCase()}</Text>
        {activities === null ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />
        ) : dayActivities.length === 0 ? (
          <Text style={styles.empty}>{failed ? 'Não foi possível carregar.' : 'Nenhuma atividade.'}</Text>
        ) : (
          dayActivities.map((a) => (
            <View key={a.id} style={{ marginBottom: spacing.md }}>
              <ActivityRow activity={a} onPress={() => navigation.navigate('ActivityDetail', { id: a.id })} />
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  header: { marginBottom: spacing.lg },
  calendarCard: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.md, marginBottom: spacing.xl },
  dayTitle: {
    ...typography.tiny,
    fontFamily: 'DMMono_400Regular',
    letterSpacing: 2,
    color: colors.primary,
    marginBottom: spacing.md,
  },
  empty: { ...typography.small, color: colors.textSubtle, marginTop: spacing.sm },
});
