import { useEffect, useState } from 'react';
import { track } from '../../../core/analytics';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, labelTag, spacing } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';
import { BackButton } from '../../../core/components/BackButton';
import ActionToast, { type ToastMessage } from '../../../core/components/ActionToast';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import PlanLineChart from '../components/PlanLineChart';
import PlanStartSheet from '../components/PlanStartSheet';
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

/** Agendado: aviso com "Ver", que abre o Calendário no primeiro dia. */
export function useScheduledToast(navigation: Nav | NativeStackNavigationProp<EnduranceStackParamList>) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const show = (firstDay: string, count: number) =>
    setToast({
      text: `Plano agendado: ${count} treinos`,
      action: 'Ver',
      onAction: () => {
        navigation.popToTop();
        navigation.getParent()?.navigate('CalendarTab', { screen: 'Calendar', params: { day: firstDay } });
      },
    });
  return { toast, show, hide: () => setToast(null) };
}

// Página do plano pronto: totais, volume por semana e os treinos de cada semana.
export default function PlanScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const ctx = useTrainingContext();
  const plan = planById(params.id);
  // Uma semana aberta por vez: abrir outra fecha a anterior.
  const [open, setOpen] = useState<number | null>(0);
  const [starting, setStarting] = useState(false);
  const { toast, show, hide } = useScheduledToast(navigation);
  useEffect(() => {
    track('plan_open', { plan: params.id });
  }, [params.id]);
  if (!plan) return null;

  const toggle = (i: number) => setOpen((prev) => (prev === i ? null : i));

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <BackButton onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 110 }} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>{plan.name.toUpperCase()}</Text>
        <View style={styles.totals}>
          <Total label="SEMANAS" value={String(plan.weeks.length)} />
          <Total label="TREINOS" value={String(planWorkoutCount(plan))} />
          <Total label="POR SEMANA" value={String(perWeek(plan))} />
        </View>
        <View style={styles.chartCard}>
          <Text style={styles.chartLabel}>CORRIDA MAIS LONGA DA SEMANA</Text>
          <PlanLineChart points={longestRuns(plan)} height={150} />
        </View>

        {plan.weeks.map((week, i) => {
          const times = week.map((w) => workoutTime(w.steps, ctx));
          const sameAll = week.every((w) => w.name === week[0].name);
          const summary = sameAll && times[0] ? `${week.length} × ${times[0]}` : `${week.length} treinos`;
          const isOpen = open === i;
          return (
            <View key={i} style={styles.week}>
              <Pressable onPress={() => toggle(i)} style={({ pressed }) => [styles.weekHead, pressed && { opacity: 0.7 }]}>
                <Text style={styles.weekName}>SEMANA {i + 1}</Text>
                <Text style={styles.weekSummary}>{summary}</Text>
              </Pressable>
              {isOpen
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
      </ScrollView>

      <View style={[styles.ctaWrap, { paddingBottom: insets.bottom + spacing.md }]}>
        <Pressable style={({ pressed }) => [styles.cta, pressed && { opacity: 0.7 }]} onPress={() => setStarting(true)}>
          <Text style={styles.ctaText}>Começar plano</Text>
        </Pressable>
      </View>
      <ActionToast toast={toast} bottom={insets.bottom + 84} onHide={hide} />
      <PlanStartSheet
        plan={plan}
        ctx={ctx}
        visible={starting}
        onClose={() => setStarting(false)}
        onScheduled={(day, n) => {
          setStarting(false);
          show(day, n);
        }}
      />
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
  rowName: { flex: 1, fontFamily: 'DMSans_400Regular', fontSize: 16, color: colors.text, marginRight: spacing.md },
  rowTime: { fontFamily: mono, fontSize: 14, color: colors.textMuted },
  ctaWrap: {
    position: 'absolute',
    left: spacing.screenHorizontal,
    right: spacing.screenHorizontal,
    bottom: 0,
    paddingTop: spacing.md,
    backgroundColor: colors.background,
  },
  cta: primaryButtonStyle,
  ctaText: primaryButtonText,
}));
