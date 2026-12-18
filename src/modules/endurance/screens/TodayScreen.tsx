import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, RefreshControl, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Logo } from '../../../core/components/Logo';
import UpdateBanner from '../../../core/components/UpdateBanner';
import { HintBubble, useFirstTimeHint } from '../../../core/components/FirstTimeHint';
import { TourTarget, useTourScroll } from '../../../core/tour/tour';
import { colors, headings, spacing, typography, labelTag } from '../../../core/theme';
import { useModuleSlots, type DayEntry } from '../../../core/moduleSlots';
import { onActivitiesChanged } from '../data/activityEvents';
import { isHealthKitConnected, syncHealthKit } from '../data/healthkit';
import { isHealthConnectConnected, syncHealthConnect } from '../data/healthconnect';
import ActivityRow from '../components/ActivityRow';
import WorkoutCard from '../components/WorkoutCard';
import { pairDone, withManualDone } from '../domain/done';
import { fetchPlannedBetween, type PlannedWorkout } from '../data/workouts';
import { useTrainingContext } from '../hooks/useTrainingContext';
import { fetchActivitiesBetween, fetchLatestActivity, type ActivitySummary } from '../data/activities';
import { activityDayKey, daysRange, todayKey, type DayKey } from '../domain/calendar';
import { formatDayLine } from '../../../core/format/dayLine';
import WeekPanel from '../components/WeekPanel';
import LoadCard from '../components/LoadCard';
import FirstStepsCard from '../components/FirstStepsCard';
import { fetchFirstSteps, type FirstSteps } from '../data/firstSteps';
import { useCoachLabel } from '../../../core/coach';
import { syncCoachWorkouts } from '../data/coachWorkouts';
import { fetchGarminConnection } from '../data/garmin';
import { computeLoad, loadWindowStart, tiredLegs } from '../domain/load';
import type { EnduranceStackParamList } from '../navigation/types';
import { themedStyles } from '../../../core/theme/themedStyles';

type Nav = NativeStackNavigationProp<EnduranceStackParamList, 'Today'>;

type Data = { todayRuns: ActivitySummary[]; latest: ActivitySummary | null; planned: PlannedWorkout[] };
type LoadData = { history: ActivitySummary[]; planned: PlannedWorkout[]; connectedAt: string | null; extra: DayEntry[] };

// Aba Home: métricas no topo, semanas (deslizando), treino do dia e última corrida.
export default function TodayScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const tourScroll = useTourScroll('home');
  const [today, setToday] = useState<DayKey>(todayKey);
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [loadData, setLoadData] = useState<LoadData | null>(null);
  // Dica de primeira vez: sem relógio conectado, aponta a aba Perfil (onde se conecta).
  const { width } = useWindowDimensions();
  const [noWatch, setNoWatch] = useState(false);
  useEffect(() => {
    Promise.all([
      fetchGarminConnection().catch(() => null),
      isHealthKitConnected().catch(() => false),
      isHealthConnectConnected().catch(() => false),
    ])
      .then(([c, hk, hc]) => setNoWatch(!c && !hk && !hc))
      .catch(() => {});
  }, []);
  // Primeiros passos (agendar, perfil): card no topo até estarem feitos. undefined = carregando; null = feitos.
  const [firstSteps, setFirstSteps] = useState<FirstSteps | null | undefined>(undefined);
  // Com o card na tela, a dica de conectar o relógio sobraria (o card já leva até lá).
  const hint = useFirstTimeHint('home-watch', noWatch && firstSteps === null);
  const ctx = useTrainingContext();
  const coachLabel = useCoachLabel();
  // Sessões de outros módulos (força): entram na carga e no treino do dia.
  const { days: other } = useModuleSlots();

  const load = useCallback(async () => {
    const now = todayKey();
    if (now !== today) setToday(now);
    setReloadKey((k) => k + 1);
    fetchFirstSteps()
      .then(setFirstSteps)
      .catch(() => setFirstSteps((prev) => prev ?? null));
    const { from, to } = daysRange([now]);
    // Histórico para fitness/fadiga: falha aqui não derruba o resto da Home.
    Promise.all([
      fetchActivitiesBetween(daysRange([loadWindowStart(now)]).from, to),
      fetchGarminConnection().catch(() => null),
      fetchPlannedBetween(loadWindowStart(now), now).catch(() => [] as PlannedWorkout[]),
      other ? other.fetchDays(loadWindowStart(now), now).catch(() => [] as DayEntry[]) : Promise.resolve([] as DayEntry[]),
    ])
      .then(([history, conn, planned, extra]) =>
        setLoadData({ history, planned, connectedAt: conn?.connectedAt ?? null, extra }),
      )
      .catch((e) => console.warn('histórico de carga falhou', e));
    try {
      const [todayRuns, latest, planned] = await Promise.all([
        fetchActivitiesBetween(from, to),
        fetchLatestActivity(),
        fetchPlannedBetween(now, now).catch((e) => {
          console.warn('fetchPlannedBetween falhou', e);
          return [] as PlannedWorkout[];
        }),
      ]);
      setData({ todayRuns, latest, planned });
      setFailed(false);
    } catch (e) {
      console.warn('TodayScreen load falhou', e);
      setFailed(true);
      setData((prev) => prev ?? { todayRuns: [], latest: null, planned: [] });
    }
  }, [today, other]);

  useFocusEffect(
    useCallback(() => {
      load();
      void syncHealthKit();
      void syncHealthConnect();
      void syncCoachWorkouts();
    }, [load]),
  );

  // Corridas novas do Apple Watch e do Android: lidas do Saúde / Health Connect quando o app volta para a frente.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        void syncHealthKit();
        void syncHealthConnect();
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => onActivitiesChanged(() => void load()), [load]);

  async function refresh() {
    setRefreshing(true);
    await Promise.all([syncHealthKit({ force: true }), syncHealthConnect({ force: true })]);
    await load();
    setRefreshing(false);
  }

  const todayActivities = useMemo(
    () => (data?.todayRuns ?? []).filter((a) => activityDayKey(a.startTime, a.utcOffsetS) === today),
    [data, today],
  );
  const { doneBy, loose } = pairDone(data?.planned ?? [], todayActivities);
  const latest = data?.latest && !todayActivities.some((a) => a.id === data.latest?.id) ? data.latest : null;

  const loadSummary = useMemo(
    () =>
      loadData
        ? // Treinos marcados como feitos à mão entram na carga estimados pelo planejado.
          computeLoad(
            withManualDone(loadData.history, loadData.planned, ctx),
            ctx.profile,
            today,
            loadData.connectedAt,
          )
        : null,
    [loadData, ctx, today],
  );

  // Carga com limiar estimado (perfil sem limiar): avisa uma vez, embaixo do card.
  const loadHint = useFirstTimeHint('home-load-estimated', !!loadSummary?.estimatedThresholdPace && !hint.show);

  const otherToday = !!loadData?.extra.some((e) => e.day === today);
  const legs = !!loadData && tiredLegs(loadData.extra, today);
  // Sem nenhuma corrida (nem treino marcado como feito), a CARGA só teria traços: fica escondida.
  const showLoad = !!data?.latest || legs || !!loadData?.planned.some((p) => p.doneAt);

  const open = (id: string) => navigation.navigate('ActivityDetail', { id });

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <ScrollView
        {...tourScroll}
        contentContainerStyle={{ paddingTop: spacing.lg, paddingBottom: spacing.xxxl, paddingHorizontal: spacing.screenHorizontal }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primaryText} />}
      >
        <View style={styles.header}>
          <Logo />
        </View>
        <Text style={styles.date}>{formatDayLine(today)}</Text>
        <UpdateBanner />
        {firstSteps ? <FirstStepsCard steps={firstSteps} /> : null}

        {data === null ? (
          <ActivityIndicator color={colors.primaryText} style={{ marginTop: spacing.xxxl }} />
        ) : (
          <>
            <TourTarget id="home" trimBottom={spacing.md}>
            {showLoad ? <LoadCard load={loadSummary} tiredLegs={legs} /> : null}
            {showLoad && loadHint.show ? (
              <View style={styles.loadHint}>
                <HintBubble
                  text="Carga calculada com limiar estimado pelas suas corridas. Preencha seus limiares no Perfil."
                  arrow="up"
                  arrowRight={34}
                  style={{ top: -spacing.md + 10, left: 0, right: 0 }}
                  onPress={loadHint.dismiss}
                />
              </View>
            ) : null}

            <WeekPanel
              today={today}
              ctx={ctx}
              reloadKey={reloadKey}
              onDayPress={(day) =>
                // Aba Calendário (definida em src/navigation/RootTabs) aberta no dia tocado.
                navigation.getParent()?.navigate('CalendarTab', { screen: 'Calendar', params: { day } })
              }
            />
            </TourTarget>

            <Text style={styles.sectionLabel}>TREINOS DO DIA</Text>
            {(data.planned ?? []).map((p) => (
              <View key={p.id} style={{ marginBottom: spacing.md }}>
                <WorkoutCard
                  workout={p.workout}
                  ctx={ctx}
                  label={p.coachId && coachLabel ? coachLabel : 'PLANEJADO'}
                  done={!!doneBy[p.id] || !!p.doneAt}
                  activityId={doneBy[p.id]?.id}
                  onPress={() =>
                    doneBy[p.id] ? open(doneBy[p.id].id) : navigation.navigate('WorkoutBuilder', { plannedId: p.id })
                  }
                />
              </View>
            ))}
            {other ? <other.DayItems day={today} reloadKey={reloadKey} /> : null}
            {loose.length === 0 ? (
              data.planned.length || otherToday ? null : (
                <View style={[styles.card, styles.emptyCard]}>
                  <Text style={styles.empty}>{failed ? 'Não foi possível carregar.' : 'Nenhum treino para hoje.'}</Text>
                </View>
              )
            ) : (
              loose.map((a) => (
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
      {hint.show ? (
        <HintBubble
          text="Conecte seu relógio no Perfil"
          arrow="down"
          arrowRight={width / 8 - 14 - 7}
          style={{ bottom: 10, right: 14 }}
          onPress={hint.dismiss}
        />
      ) : null}
    </View>
  );
}

const mono = 'DMMono_400Regular';

const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background },
  header: { marginBottom: spacing.md },
  loadHint: { height: 0, zIndex: 10, elevation: 10 },
  date: { ...headings.dayLine, marginBottom: spacing.lg },
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, marginBottom: spacing.md },
  sectionLabel: {
    ...typography.tiny,
    fontFamily: mono,
    letterSpacing: 2,
    color: colors.primaryText,
    marginTop: spacing.md,
    marginBottom: spacing.md,
    ...labelTag,
  },
  emptyCard: { paddingVertical: spacing.xl },
  empty: { ...headings.empty, marginTop: 0, textAlign: 'center' },
}));
