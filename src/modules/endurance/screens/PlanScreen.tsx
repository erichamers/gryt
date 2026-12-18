import { useEffect, useMemo, useRef, useState } from 'react';
import { track } from '../../../core/analytics';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, labelTag, spacing } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';
import { BackButton } from '../../../core/components/BackButton';
import PlanLineChart from '../components/PlanLineChart';
import PlanCta from '../components/PlanCta';
import { DangerButton } from '../../../core/components/DangerButton';
import { todayKey, type DayKey } from '../domain/calendar';
import { cancelPlan, nextPlanRow, type PlanRow } from '../data/workouts';
import { usePlanRows } from '../hooks/usePlanRows';
import { longestRuns, perWeek, planById, planWorkoutCount } from '../domain/plans';
import { flatten, formatClock, totals, type Context, type WorkoutBlock } from '../domain/workout';
import { useTrainingContext } from '../hooks/useTrainingContext';
import { Total } from './WorkoutBuilderScreen';
import type { EnduranceStackParamList } from '../navigation/types';

type Nav = NativeStackNavigationProp<EnduranceStackParamList, 'Plan'>;
type Route = RouteProp<EnduranceStackParamList, 'Plan'>;

export function workoutTime(steps: WorkoutBlock[], ctx: Context): string {
  const t = totals(steps, ctx);
  // Etapa por distância sem pace para estimar: o tempo total ficaria só com o resto, então não mostra.
  const hasDistance = flatten(steps).some((s) => s.duration.type === 'distance' && !s.duration.seconds);
  if (!t.hasSeconds || (hasDistance && !t.secondsEstimated)) return '';
  return `${t.secondsEstimated ? '~' : ''}${formatClock(t.seconds)}`;
}

const WEEKDAY_SHORT = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const dateOf = (k: DayKey) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const mondayOf = (k: DayKey) => {
  const d = dateOf(k);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)).getTime();
};
/** "QUI 31" */
const weekdayDay = (k: DayKey) => `${WEEKDAY_SHORT[dateOf(k).getDay()]} ${dateOf(k).getDate()}`;
const MONTHS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
/** "13 FEV" (sem ano: o plano dura poucas semanas) */
const dayMonth = (k: DayKey) => `${dateOf(k).getDate()} ${MONTHS[dateOf(k).getMonth()]}`;
/** "TER 29 DEZ" */
const weekdayDate = (k: DayKey) => `${WEEKDAY_SHORT[dateOf(k).getDay()]} ${dayMonth(k)}`;

/** Treinos agendados de cada semana do plano: a semana conta da segunda-feira do primeiro treino. */
function rowsByWeek(rows: PlanRow[], weeks: number): PlanRow[][] {
  const out: PlanRow[][] = Array.from({ length: weeks }, () => []);
  if (!rows.length) return out;
  const first = mondayOf(rows[0].day);
  for (const r of rows) {
    const w = Math.round((mondayOf(r.day) - first) / (7 * 86400000));
    out[Math.min(Math.max(w, 0), weeks - 1)].push(r);
  }
  return out;
}

// Página do plano pronto: totais, volume por semana e os treinos de cada semana. Plano começado: progresso,
// dias e treinos feitos, e Cancelar plano no fim.
export default function PlanScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const ctx = useTrainingContext();
  const plan = planById(params.id);
  // Uma semana aberta por vez: abrir outra fecha a anterior.
  const [open, setOpen] = useState<number | null>(0);
  const [canceling, setCanceling] = useState(false);
  const { rows, reload } = usePlanRows(params.id);
  const today = todayKey();
  const next = nextPlanRow(rows ?? [], today);
  const active = !!next;
  const byWeek = useMemo(() => (plan && rows ? rowsByWeek(rows, plan.weeks.length) : []), [plan, rows]);
  // Semana atual: a do próximo treino. Abre ela quando o plano está em andamento.
  const current = active ? byWeek.findIndex((w) => w.some((r) => r.id === next.id)) : -1;
  const openedFor = useRef<string | null>(null);
  const scroll = useRef<ScrollView>(null);
  useEffect(() => {
    if (current >= 0 && openedFor.current !== next?.id) {
      openedFor.current = next?.id ?? null;
      setOpen(current);
    }
  }, [current, next?.id]);
  useEffect(() => {
    track('plan_open', { plan: params.id });
  }, [params.id]);
  if (!plan) return null;

  function confirmCancel() {
    Alert.alert('Cancelar plano?', undefined, [
      { text: 'Voltar', style: 'cancel' },
      {
        text: 'Cancelar plano',
        style: 'destructive',
        onPress: async () => {
          setCanceling(true);
          try {
            await cancelPlan(params.id, todayKey());
            track('plan_cancel', { plan: params.id });
            openedFor.current = null;
            setOpen(0);
            scroll.current?.scrollTo({ y: 0, animated: true });
            reload();
          } catch (e) {
            console.warn('cancelPlan falhou', e);
            Alert.alert('Não foi possível cancelar o plano.');
          } finally {
            setCanceling(false);
          }
        },
      },
    ]);
  }

  const done = rows?.filter((r) => r.done).length ?? 0;
  const total = rows?.length ?? 0;
  const pct = total ? Math.round((done / total) * 100) : 0;

  const toggle = (i: number) => setOpen((prev) => (prev === i ? null : i));

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <BackButton onPress={() => navigation.goBack()} />
      <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: insets.bottom + 110 }} showsVerticalScrollIndicator={false}>
        {active ? (
          <Text style={styles.status}>
            EM ANDAMENTO · SEMANA {current + 1} DE {plan.weeks.length}
          </Text>
        ) : null}
        <Text style={styles.title}>{plan.name.toUpperCase()}</Text>
        {active ? (
          <>
            <View style={styles.totals}>
              <Total label="FEITOS" value={`${done}/${total}`} />
              <Total label="PRÓXIMO" value={weekdayDay(next.day)} />
              <Total label="TERMINA" value={dayMonth(rows![rows!.length - 1].day)} />
            </View>
            <View style={styles.chartCard}>
              <Text style={styles.chartLabel}>PROGRESSO</Text>
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${pct}%` }]} />
              </View>
              <View style={styles.barText}>
                <Text style={styles.barCaption}>
                  {done} DE {total} TREINOS
                </Text>
                <Text style={styles.barCaption}>{pct}%</Text>
              </View>
            </View>
          </>
        ) : rows === null ? null : (
          <>
            <View style={styles.totals}>
              <Total label="SEMANAS" value={String(plan.weeks.length)} />
              <Total label="TREINOS" value={String(planWorkoutCount(plan))} />
              <Total label="POR SEMANA" value={String(perWeek(plan))} />
            </View>
            <View style={styles.chartCard}>
              <Text style={styles.chartLabel}>CORRIDA MAIS LONGA DA SEMANA</Text>
              <PlanLineChart points={longestRuns(plan)} height={150} />
            </View>
          </>
        )}

        {plan.weeks.map((week, i) => {
          const times = week.map((w) => workoutTime(w.steps, ctx));
          const sameAll = week.every((w) => w.name === week[0].name);
          const isOpen = open === i;
          const sched = active ? byWeek[i] : null;
          const wDone = sched?.filter((r) => r.done).length ?? 0;
          const started = !!sched && sched.length > 0 && i <= current;
          const complete = started && wDone === sched!.length;
          const summary = started
            ? `${wDone}/${sched!.length}`
            : sched
              ? `${sched.length} treinos`
              : sameAll && times[0]
                ? `${week.length} × ${times[0]}`
                : `${week.length} treinos`;
          return (
            <View key={i} style={[styles.week, i === current && styles.weekCurrent]}>
              <Pressable onPress={() => toggle(i)} style={({ pressed }) => [styles.weekHead, pressed && { opacity: 0.7 }]}>
                <Text style={styles.weekName}>SEMANA {i + 1}</Text>
                <View style={styles.weekRight}>
                  <Text style={[styles.weekSummary, complete && styles.weekDone]}>{summary}</Text>
                  {complete ? <Ionicons name="checkmark" size={14} color={colors.primaryText} /> : null}
                </View>
              </Pressable>
              {isOpen && sched
                ? sched.map((r, j) => (
                    <Pressable
                      key={r.id}
                      onPress={() =>
                        navigation.navigate('PlanWorkout', { id: plan.id, week: i, index: Math.min(j, week.length - 1) })
                      }
                      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
                    >
                      <Text style={styles.rowDay}>{weekdayDate(r.day)}</Text>
                      <Text style={styles.rowName} numberOfLines={1}>
                        {r.name}
                      </Text>
                      {r.done ? (
                        <View style={styles.check}>
                          <Ionicons name="checkmark" size={12} color={colors.onPrimary} />
                        </View>
                      ) : (
                        <View style={styles.hollow} />
                      )}
                    </Pressable>
                  ))
                : isOpen
                  ? week.map((w, j) => (
                      <Pressable
                        key={j}
                        onPress={() => navigation.navigate('PlanWorkout', { id: plan.id, week: i, index: j })}
                        style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
                      >
                        <Text style={styles.rowName} numberOfLines={1}>
                          {w.name}
                        </Text>
                        <Text style={styles.rowTime}>{times[j]}</Text>
                      </Pressable>
                    ))
                  : null}
            </View>
          );
        })}
        {active ? <DangerButton label="Cancelar plano" onPress={confirmCancel} busy={canceling} /> : null}
      </ScrollView>

      <PlanCta plan={plan} ctx={ctx} nextDay={next?.day ?? null} onScheduled={reload} />
    </View>
  );
}

const mono = 'DMMono_400Regular';

const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  title: headings.screenTitle,
  totals: { flexDirection: 'row', marginTop: spacing.sm, marginBottom: spacing.lg },
  chartCard: { backgroundColor: colors.surface, borderRadius: 12, padding: 14, paddingBottom: 10, marginBottom: spacing.md },
  chartLabel: { fontFamily: mono, fontSize: 12, letterSpacing: 2, color: colors.primaryText, marginBottom: spacing.md, ...labelTag },
  week: { backgroundColor: colors.surface, borderRadius: 12, paddingHorizontal: 14, marginBottom: spacing.sm },
  weekHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14 },
  weekName: { fontFamily: mono, fontSize: 12, letterSpacing: 3, color: colors.textMuted },
  weekSummary: { fontFamily: mono, fontSize: 13, color: colors.textSubtle },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  status: { fontFamily: mono, fontSize: 12, letterSpacing: 3, color: colors.primaryText, marginTop: spacing.sm, ...labelTag },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: colors.primaryGraphic },
  barText: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm },
  barCaption: { fontFamily: mono, fontSize: 12, letterSpacing: 1, color: colors.textSubtle },
  weekCurrent: { borderWidth: 1, borderColor: colors.primaryBorder },
  weekDone: { color: colors.primaryText },
  rowDay: { fontFamily: mono, fontSize: 12, letterSpacing: 1, color: colors.textSubtle, width: 92 },
  check: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  weekRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  hollow: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: colors.border },
  rowName: { flex: 1, fontFamily: 'DMSans_400Regular', fontSize: 16, color: colors.text, marginRight: spacing.md },
  rowTime: { fontFamily: mono, fontSize: 14, color: colors.textMuted },
}));
