import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SwipeableRow } from '../../../core/components/SwipeableRow';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Logo } from '../../../core/components/Logo';
import { colors, spacing, typography } from '../../../core/theme';
import { useModuleSlots, type DayEntry } from '../../../core/moduleSlots';
import { onActivitiesChanged } from '../data/activityEvents';
import ActivityRow from '../components/ActivityRow';
import MonthCalendar, { type DayMark } from '../components/MonthCalendar';
import WorkoutCard from '../components/WorkoutCard';
import { HintBubble, useFirstTimeHint } from '../../../core/components/FirstTimeHint';
import { pairDone, withManualDone } from '../domain/done';
import WorkoutPickerSheet from '../components/WorkoutPickerSheet';
import { fetchPlannedBetween, fetchWorkouts, scheduleWorkoutOnDays, unscheduleWorkout, type PlannedWorkout } from '../data/workouts';
import type { Workout } from '../domain/workout';
import { useTrainingContext } from '../hooks/useTrainingContext';
import { fetchActivitiesBetween, type ActivitySummary } from '../data/activities';
import { activityDayKey, formatDayTitle, gridRange, keyOf, monthGrid, todayKey, type DayKey } from '../domain/calendar';
import type { EnduranceStackParamList } from '../navigation/types';

type Nav = NativeStackNavigationProp<EnduranceStackParamList, 'Calendar'>;

// Aba Calendário: calendário do mês com atividades feitas e treinos planejados; tocar num dia lista os dois.
export default function CalendarScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<EnduranceStackParamList, 'Calendar'>>();
  const [today, setToday] = useState<DayKey>(todayKey);
  const [view, setView] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [selected, setSelected] = useState<DayKey>(today);
  const [activities, setActivities] = useState<ActivitySummary[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [planned, setPlanned] = useState<PlannedWorkout[]>([]);
  const [picking, setPicking] = useState(false);
  const pendingIds = useRef<Record<string, Record<DayKey, string>>>({});
  const ctx = useTrainingContext();
  // Sessões de outros módulos (força) no mês: marca no dia e cards na lista do dia.
  const { days: other } = useModuleSlots();
  const [otherDone, setOtherDone] = useState<DayEntry[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  const weeks = useMemo(() => monthGrid(view.year, view.month), [view]);

  // Dica de primeira vez: com treino na biblioteca e nada agendado no mês, aponta o + do dia.
  const [hasLibrary, setHasLibrary] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (hasLibrary) return;
      fetchWorkouts()
        .then((w) => setHasLibrary(w.length > 0))
        .catch(() => {});
    }, [hasLibrary]),
  );
  const hint = useFirstTimeHint(
    'calendar-plus',
    hasLibrary && activities !== null && planned.length === 0 && !otherDone.some((e) => !e.done),
  );

  // Só a carga mais recente vale: a do mês anterior pode terminar depois e apagar a do mês novo.
  const loadSeq = useRef(0);
  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    const { from, to } = gridRange(weeks);
    const firstDay = weeks[0][0].key;
    const lastDay = weeks[weeks.length - 1][6].key;
    setReloadKey((k) => k + 1);
    if (other)
      other
        .fetchDays(firstDay, lastDay)
        .then((d) => seq === loadSeq.current && setOtherDone(d))
        .catch(() => {});
    try {
      const [acts, plans] = await Promise.all([
        fetchActivitiesBetween(from, to),
        fetchPlannedBetween(firstDay, lastDay).catch((e) => {
          console.warn('fetchPlannedBetween falhou', e);
          return [] as PlannedWorkout[];
        }),
      ]);
      if (seq !== loadSeq.current) return;
      setActivities(acts);
      setPlanned(plans);
      setFailed(false);
    } catch (e) {
      console.warn('fetchActivitiesBetween falhou', e);
      if (seq !== loadSeq.current) return;
      setFailed(true);
      setActivities((prev) => prev ?? []);
    }
  }, [weeks, other]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => onActivitiesChanged(() => void load()), [load]);

  // O app pode ficar aberto de um dia para o outro: atualiza "hoje" e, se a seleção estava nele, leva junto.
  useFocusEffect(
    useCallback(() => {
      const now = todayKey();
      if (now === today) return;
      setToday(now);
      if (selected === today) {
        const [y, m] = now.split('-').map(Number);
        setView({ year: y, month: m - 1 });
        setSelected(now);
      }
    }, [today, selected]),
  );

  const byDay = useMemo(() => {
    const map: Record<DayKey, ActivitySummary[]> = {};
    for (const a of activities ?? []) (map[activityDayKey(a.startTime, a.utcOffsetS)] ??= []).push(a);
    return map;
  }, [activities]);

  const marks = useMemo(() => {
    const out: Record<DayKey, DayMark> = {};
    // Treinos marcados como feitos à mão contam no dia como corrida estimada pelo planejado.
    const withManual: Record<DayKey, ActivitySummary[]> = {};
    for (const a of withManualDone(activities ?? [], planned, ctx))
      (withManual[activityDayKey(a.startTime, a.utcOffsetS)] ??= []).push(a);
    for (const [key, list] of Object.entries(withManual)) {
      const meters = list.reduce((sum, a) => sum + (a.distanceM ?? 0), 0);
      out[key] = { distanceKm: meters > 0 ? meters / 1000 : null, count: list.length };
    }
    for (const e of otherDone) {
      const m = out[e.day] ?? { distanceKm: null, count: 0 };
      out[e.day] = e.done ? { ...m, count: m.count + 1 } : { ...m, planned: true };
    }
    for (const p of planned) out[p.day] = { ...(out[p.day] ?? { distanceKm: null, count: 0 }), planned: true };
    return out;
  }, [activities, planned, ctx, otherDone]);

  function showMonth(year: number, month: number, select?: DayKey) {
    const d = new Date(year, month, 1);
    const y = d.getFullYear();
    const m = d.getMonth();
    setView({ year: y, month: m });
    const isCurrent = today.startsWith(`${y}-${String(m + 1).padStart(2, '0')}`);
    setSelected(select ?? (isCurrent ? today : keyOf(y, m, 1)));
  }

  function selectDay(key: DayKey) {
    const [y, m] = key.split('-').map(Number);
    if (y !== view.year || m - 1 !== view.month) showMonth(y, m - 1, key);
    else setSelected(key);
  }

  // Vindo da Home (toque na barra de um dia): seleciona o dia pedido uma vez.
  const requestedDay = route.params?.day;
  useEffect(() => {
    if (!requestedDay) return;
    selectDay(requestedDay);
    navigation.setParams({ day: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedDay]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const dayActivities = byDay[selected] ?? [];
  const dayPlanned = planned.filter((p) => p.day === selected);
  const { doneBy, loose } = pairDone(dayPlanned, dayActivities);

  // Pelo + do dia o treino já vai direto para o dia selecionado (cópia independente do da biblioteca).
  async function pick(w: Workout) {
    setPicking(false);
    try {
      // Mesmo treino no mesmo dia reaproveita o id: tentar de novo depois de erro não duplica.
      const key = `${w.id}|${selected}`;
      pendingIds.current[key] ??= {};
      await scheduleWorkoutOnDays({ templateId: w.id, name: w.name, steps: w.steps }, [selected], pendingIds.current[key]);
      delete pendingIds.current[key];
      await load();
    } catch (e) {
      console.warn('scheduleWorkoutOnDays falhou', e);
      Alert.alert('Não foi possível agendar o treino.');
    }
  }

  async function unschedule(id: string) {
    setPlanned((prev) => prev.filter((p) => p.id !== id));
    try {
      await unscheduleWorkout(id);
    } catch (e) {
      console.warn('unscheduleWorkout falhou', e);
      Alert.alert('Não foi possível tirar o treino do dia.');
      load();
    }
  }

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
        <View style={styles.calendarCard}>
          <MonthCalendar
            year={view.year}
            month={view.month}
            weeks={weeks}
            selected={selected}
            today={today}
            marks={marks}
            onSelect={selectDay}
            onPrev={() => showMonth(view.year, view.month - 1)}
            onNext={() => showMonth(view.year, view.month + 1)}
          />
        </View>

        <View style={styles.dayHeader}>
          <Text style={styles.dayTitle}>{formatDayTitle(selected).toUpperCase()}</Text>
          <Pressable
            style={styles.plus}
            onPress={() => {
              hint.dismiss();
              setPicking(true);
            }}
            hitSlop={8}
          >
            <Ionicons name="add" size={22} color={colors.background} />
          </Pressable>
          {hint.show ? (
            <HintBubble
              text="Toque no + para agendar"
              arrow="down"
              arrowRight={9}
              style={{ bottom: 44, right: 0 }}
              onPress={hint.dismiss}
            />
          ) : null}
        </View>
        {dayPlanned.map((p) => (
          <View key={p.id} style={{ marginBottom: spacing.md }}>
            <SwipeableRow onDelete={() => unschedule(p.id)}>
              <WorkoutCard
                workout={p.workout}
                ctx={ctx}
                label="PLANEJADO"
                done={!!doneBy[p.id] || !!p.doneAt}
                onPress={() =>
                  doneBy[p.id]
                    ? navigation.navigate('ActivityDetail', { id: doneBy[p.id].id })
                    : navigation.navigate('WorkoutBuilder', { plannedId: p.id })
                }
              />
            </SwipeableRow>
          </View>
        ))}
        {other ? <other.DayItems day={selected} reloadKey={reloadKey} /> : null}
        {activities === null ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />
        ) : loose.length === 0 ? (
          dayPlanned.length || otherDone.some((e) => e.day === selected) ? null : (
            <Text style={styles.empty}>{failed ? 'Não foi possível carregar.' : 'Nenhuma atividade.'}</Text>
          )
        ) : (
          loose.map((a) => (
            <View key={a.id} style={{ marginBottom: spacing.md }}>
              <ActivityRow activity={a} onPress={() => navigation.navigate('ActivityDetail', { id: a.id })} />
            </View>
          ))
        )}
      </ScrollView>
      <WorkoutPickerSheet
        visible={picking}
        title={formatDayTitle(selected).toUpperCase()}
        ctx={ctx}
        onPick={pick}
        onNew={() => {
          setPicking(false);
          navigation.navigate('WorkoutBuilder', { day: selected });
        }}
        onClose={() => setPicking(false)}
        other={
          other
            ? {
                slot: other,
                day: selected,
                onPicked: () => {
                  setPicking(false);
                  load();
                },
                onNew: () => {
                  setPicking(false);
                  other.onNew(navigation, selected);
                },
              }
            : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  header: { marginBottom: spacing.lg },
  calendarCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
    marginBottom: spacing.xl,
  },
  dayHeader: { zIndex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  dayTitle: {
    ...typography.tiny,
    fontFamily: 'DMMono_400Regular',
    letterSpacing: 2,
    color: colors.primary,
  },
  plus: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { ...typography.small, color: colors.textSubtle, marginTop: spacing.sm },
});
