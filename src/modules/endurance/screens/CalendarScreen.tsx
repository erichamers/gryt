import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Spinner } from '../../../core/components/Spinner';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, spacing, typography, labelTag, actionText } from '../../../core/theme';
import { useModuleSlots, type DayEntry } from '../../../core/moduleSlots';
import { onActivitiesChanged } from '../data/activityEvents';
import ActivityRow from '../components/ActivityRow';
import MonthCalendar, { type DayMark } from '../components/MonthCalendar';
import WorkoutCard from '../components/WorkoutCard';
import { HintBubble, useFirstTimeHint } from '../../../core/components/FirstTimeHint';
import { TourTarget, useTourScroll } from '../../../core/tour/tour';
import { pairDone, withManualDone } from '../domain/done';
import WorkoutPickerSheet from '../components/WorkoutPickerSheet';
import { fetchPlannedBetween, fetchWorkouts, scheduleWorkoutOnDays, type PlannedWorkout } from '../data/workouts';
import type { Workout } from '../domain/workout';
import { useTrainingContext } from '../hooks/useTrainingContext';
import { BackButton } from '../../../core/components/BackButton';
import { setStudentNickname, useCoachLabel } from '../../../core/coach';
import Avatar from '../../../core/components/Avatar';
import { NameSheet } from '../../../core/components/NameSheet';
import LoadCard from '../components/LoadCard';
import { computeLoad, loadWindowStart, tiredLegs } from '../domain/load';
import { formatPace } from '../data/athleteProfile';
import { fetchStudentEndurance, saveStudentPlanned } from '../data/student';
import type { Context } from '../domain/workout';
import { fetchActivitiesBetween, type ActivitySummary } from '../data/activities';
import { formatDayLine } from '../../../core/format/dayLine';
import { activityDayKey, gridRange, keyOf, monthGrid, todayKey, type DayKey } from '../domain/calendar';
import type { EnduranceStackParamList } from '../navigation/types';
import * as Crypto from 'expo-crypto';
import { themedStyles } from '../../../core/theme/themedStyles';

type Nav = NativeStackNavigationProp<EnduranceStackParamList, 'Calendar'>;

// Aba Calendário: calendário do mês com atividades feitas e treinos planejados; tocar num dia lista os dois.
// Com student (treinador abrindo um aluno): carga e limiares do aluno no topo, e o calendário dele.
export default function CalendarScreen() {
  const insets = useSafeAreaInsets();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const navigation = useNavigation<Nav>() as any;
  const route = useRoute<RouteProp<EnduranceStackParamList, 'Calendar'>>();
  const student = route.params?.student;
  const tourScroll = useTourScroll(student ? 'calendar-student' : 'calendar');
  const screens = student
    ? { builder: 'StudentWorkoutBuilder', activity: 'StudentActivity' }
    : { builder: 'WorkoutBuilder', activity: 'ActivityDetail' };
  const coachLabel = useCoachLabel();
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
  const ownCtx = useTrainingContext();
  const [studentCtx, setStudentCtx] = useState<Context | null>(null);
  const ctx = student ? studentCtx ?? ownCtx : ownCtx;
  // Carga do aluno (só com student): histórico de ~6 meses.
  const [studentLoad, setStudentLoad] = useState<{
    history: ActivitySummary[];
    planned: PlannedWorkout[];
    connectedAt: string | null;
    extra: DayEntry[];
  } | null>(null);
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
    !student && hasLibrary && activities !== null && planned.length === 0 && !otherDone.some((e) => !e.done),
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
        .fetchDays(firstDay, lastDay, student?.id)
        .then((d) => seq === loadSeq.current && setOtherDone(d))
        .catch(() => {});
    if (student) {
      const now = todayKey();
      const start = loadWindowStart(now) < firstDay ? loadWindowStart(now) : firstDay;
      const end = lastDay > now ? lastDay : now;
      try {
        const [d, extra] = await Promise.all([
          fetchStudentEndurance(student.id, start, end),
          other ? other.fetchDays(loadWindowStart(now), now, student.id).catch(() => [] as DayEntry[]) : [],
        ]);
        if (seq !== loadSeq.current) return;
        const inGrid = d.activities.filter((a) => a.startTime >= from && a.startTime < to);
        setActivities(inGrid);
        setPlanned(d.planned.filter((p) => p.day >= firstDay && p.day <= lastDay));
        setStudentCtx(d.ctx);
        setStudentLoad({
          history: d.activities.filter((a) => activityDayKey(a.startTime, a.utcOffsetS) <= now),
          planned: d.planned.filter((p) => p.day <= now),
          connectedAt: d.connectedAt,
          extra,
        });
        setFailed(false);
      } catch (e) {
        console.warn('fetchStudentEndurance falhou', e);
        if (seq !== loadSeq.current) return;
        setFailed(true);
        setActivities((prev) => prev ?? []);
      }
      return;
    }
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
  }, [weeks, other, student]);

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
    const plannedByDay: Record<DayKey, number> = {};
    for (const p of planned) plannedByDay[p.day] = (plannedByDay[p.day] ?? 0) + 1;
    // Corrida: cada atividade é uma feita; agendados além das feitas do dia (pareados por ordem) ficam pendentes.
    for (const key of new Set([...Object.keys(withManual), ...Object.keys(plannedByDay)])) {
      const done = withManual[key]?.length ?? 0;
      out[key] = { done, pending: Math.max(0, (plannedByDay[key] ?? 0) - done) };
    }
    for (const e of otherDone) {
      const m = out[e.day] ?? { done: 0, pending: 0 };
      out[e.day] = e.done ? { ...m, done: m.done + 1 } : { ...m, pending: m.pending + 1 };
    }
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
      if (student) {
        pendingIds.current[key][selected] ??= Crypto.randomUUID();
        await saveStudentPlanned(student, { id: pendingIds.current[key][selected], day: selected, name: w.name, steps: w.steps }, ctx);
      } else {
        await scheduleWorkoutOnDays({ templateId: w.id, name: w.name, steps: w.steps }, [selected], pendingIds.current[key]);
      }
      delete pendingIds.current[key];
      await load();
    } catch (e) {
      console.warn('scheduleWorkoutOnDays falhou', e);
      Alert.alert('Não foi possível agendar o treino.');
    }
  }

  const [editingNickname, setEditingNickname] = useState(false);
  const saveNickname = async (nickname: string) => {
    if (!student) return;
    try {
      await setStudentNickname(student.id, nickname);
    } catch (e) {
      Alert.alert('Não foi possível salvar o apelido.');
      throw e;
    }
    // As telas abertas daqui (limiares, montadores) recebem o aluno com o nome novo.
    navigation.setParams({
      student: { ...student, nickname: nickname || null, name: nickname || student.accountName || student.name },
    });
  };

  const studentLoadSummary = useMemo(
    () =>
      student && studentLoad && studentCtx
        ? computeLoad(
            withManualDone(studentLoad.history, studentLoad.planned, studentCtx),
            studentCtx.profile,
            today,
            studentLoad.connectedAt,
          )
        : null,
    [student, studentLoad, studentCtx, today],
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {student && (
        <View style={styles.topBar}>
          <BackButton onPress={() => navigation.goBack()} />
          <Pressable
            onPress={() => navigation.navigate('StudentImport', { student })}
            hitSlop={12}
            style={({ pressed }) => pressed && { opacity: 0.7 }}
          >
            <Text style={styles.action}>Importar</Text>
          </Pressable>
        </View>
      )}
      <ScrollView
        {...tourScroll}
        contentContainerStyle={{ paddingTop: student ? 0 : spacing.lg, paddingBottom: spacing.xxxl }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primaryText} />}
      >
        {student ? (
          <>
            <View style={styles.studentHeader}>
              <Avatar name={student.name} url={student.avatarUrl ?? null} size={72} />
              <Pressable
                style={({ pressed }) => [styles.studentNameRow, pressed && { opacity: 0.7 }]}
                onPress={() => setEditingNickname(true)}
                hitSlop={8}
                accessibilityLabel="Editar apelido"
              >
                <Text style={styles.studentName} numberOfLines={2}>
                  {student.name.toUpperCase()}
                </Text>
                <Ionicons name="pencil" size={18} color={colors.textMuted} style={styles.pencil} />
              </Pressable>
            </View>
            <LoadCard load={studentLoadSummary} tiredLegs={!!studentLoad && tiredLegs(studentLoad.extra, today)} />
            <Pressable
              style={({ pressed }) => [styles.thresholds, pressed && { opacity: 0.7 }]}
              onPress={() => navigation.navigate('StudentProfile', { student })}
            >
              <Text style={styles.cardLabel}>LIMIARES</Text>
              <View style={styles.thresholdRow}>
                <Threshold value={studentCtx?.profile.maxHr} label="FC MÁX" />
                <Threshold value={studentCtx?.profile.thresholdHr} label="FC LIMIAR" />
                <Threshold
                  value={studentCtx?.profile.thresholdPaceSPerKm ? formatPace(studentCtx.profile.thresholdPaceSPerKm) : null}
                  label="PACE LIMIAR"
                />
              </View>
            </Pressable>
          </>
        ) : (
          <View style={styles.header}>
            <Text style={styles.title}>CALENDÁRIO</Text>
          </View>
        )}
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
          <Text style={styles.dayTitle}>{formatDayLine(selected)}</Text>
          <TourTarget id="calendar-add">
          <Pressable
            style={styles.plus}
            onPress={() => {
              hint.dismiss();
              setPicking(true);
            }}
            hitSlop={8}
          >
            <Ionicons name="add" size={22} color={colors.onPrimary} />
          </Pressable>
          </TourTarget>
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
            <WorkoutCard
              workout={p.workout}
              ctx={ctx}
              label={p.coachId && coachLabel && !student ? coachLabel : 'PLANEJADO'}
              done={!!doneBy[p.id] || !!p.doneAt}
              activityId={student ? undefined : doneBy[p.id]?.id}
              onPress={() =>
                student
                  ? navigation.navigate(screens.builder, { plannedId: p.id, day: p.day, student, activityId: doneBy[p.id]?.id })
                  : doneBy[p.id]
                    ? navigation.navigate('ActivityDetail', { id: doneBy[p.id].id })
                    : navigation.navigate('WorkoutBuilder', { plannedId: p.id })
              }
            />
          </View>
        ))}
        {other ? <other.DayItems day={selected} reloadKey={reloadKey} student={student} /> : null}
        {activities === null ? (
          <Spinner mark color={colors.primaryText} style={{ marginTop: spacing.xl }} />
        ) : loose.length === 0 ? (
          dayPlanned.length || otherDone.some((e) => e.day === selected) ? null : (
            <Text style={styles.empty}>{failed ? 'Não foi possível carregar.' : 'Nenhum treino.'}</Text>
          )
        ) : (
          loose.map((a) => (
            <View key={a.id} style={{ marginBottom: spacing.md }}>
              <ActivityRow activity={a} onPress={() => navigation.navigate(screens.activity, { id: a.id, student })} />
            </View>
          ))
        )}
      </ScrollView>
      {student && (
        <NameSheet
          visible={editingNickname}
          label="APELIDO"
          value={student.nickname ?? ''}
          placeholder={student.accountName ?? student.name}
          allowEmpty
          onClose={() => setEditingNickname(false)}
          onSave={saveNickname}
        />
      )}
      <WorkoutPickerSheet
        visible={picking}
        title={formatDayLine(selected)}
        ctx={ctx}
        onPick={pick}
        onNew={() => {
          setPicking(false);
          navigation.navigate(screens.builder, { day: selected, student });
        }}
        onClose={() => setPicking(false)}
        forStudent={!!student}
        other={
          other
            ? {
                slot: other,
                day: selected,
                student,
                onPicked: () => {
                  setPicking(false);
                  load();
                },
                onNew: () => {
                  setPicking(false);
                  other.onNew(navigation, selected, student);
                },
              }
            : undefined
        }
      />
    </View>
  );
}

function Threshold({ value, label }: { value: number | string | null | undefined; label: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={[styles.thresholdValue, value == null && { color: colors.textSubtle }]}>{value ?? '—'}</Text>
      <Text style={styles.thresholdLabel}>{label}</Text>
    </View>
  );
}

const styles = themedStyles(() => ({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 48 },
  action: { fontFamily: 'DMSans_500Medium', fontSize: 17, color: colors.primaryText, ...actionText },
  studentHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginBottom: spacing.lg },
  studentNameRow: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  studentName: { ...headings.screenTitle, flexShrink: 1 },
  pencil: { marginLeft: spacing.sm },
  thresholds: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, marginBottom: spacing.xl },
  cardLabel: { fontFamily: 'DMMono_400Regular', fontSize: 13, letterSpacing: 2, color: colors.primaryText, marginBottom: spacing.md, ...labelTag },
  thresholdRow: { flexDirection: 'row' },
  thresholdValue: { fontFamily: 'DMMono_400Regular', fontSize: 20, color: colors.text },
  thresholdLabel: { fontFamily: 'DMMono_400Regular', fontSize: 11, letterSpacing: 1, color: colors.textSubtle, marginTop: 2 },
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  header: { marginBottom: spacing.lg },
  title: headings.tabTitle,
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
    color: colors.primaryText,
  },
  plus: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: headings.empty,
}));
