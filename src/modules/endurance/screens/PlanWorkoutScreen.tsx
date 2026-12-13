import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, spacing } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';
import { BackButton } from '../../../core/components/BackButton';
import ActionToast from '../../../core/components/ActionToast';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import WorkoutChart from '../components/WorkoutChart';
import PlanStartSheet from '../components/PlanStartSheet';
import { planById } from '../domain/plans';
import { formatPlannedKm, inferKinds, isRepeat, totals } from '../domain/workout';
import { useTrainingContext } from '../hooks/useTrainingContext';
import { StepRow, Total } from './WorkoutBuilderScreen';
import { useScheduledToast, workoutTime } from './PlanScreen';
import type { EnduranceStackParamList } from '../navigation/types';

type Nav = NativeStackNavigationProp<EnduranceStackParamList, 'PlanWorkout'>;
type Route = RouteProp<EnduranceStackParamList, 'PlanWorkout'>;

// Treino de um plano pronto, só leitura: mesma tela do treino, sem Salvar nem edição.
export default function PlanWorkoutScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const ctx = useTrainingContext();
  const plan = planById(params.id);
  const workout = plan?.weeks[params.week]?.[params.index];
  const [starting, setStarting] = useState(false);
  const { toast, show, hide } = useScheduledToast(navigation);
  if (!plan || !workout) return null;

  const t = totals(workout.steps, ctx);
  const kinds = inferKinds(workout.steps, ctx);
  const dist = t.hasMeters && t.meters > 0 ? formatPlannedKm(t) : null;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <BackButton onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 110 }} showsVerticalScrollIndicator={false}>
        <Text style={styles.day}>
          {plan.name.toUpperCase()} · SEMANA {params.week + 1}
        </Text>
        <Text style={styles.title}>{workout.name.toUpperCase()}</Text>
        <View style={styles.totals}>
          <Total label="TEMPO" value={workoutTime(workout.steps, ctx) || '—'} />
          {dist ? <Total label="DISTÂNCIA" value={dist} /> : null}
        </View>
        <View style={styles.chartCard}>
          <WorkoutChart steps={workout.steps} ctx={ctx} height={96} />
        </View>
        {workout.steps.map((b) =>
          isRepeat(b) ? (
            <View key={b.id} style={styles.repeat}>
              <Text style={styles.count}>{b.count}×</Text>
              {b.steps.map((s) => (
                <StepRow key={s.id} step={s} kind={kinds[s.id]} ctx={ctx} />
              ))}
            </View>
          ) : (
            <StepRow key={b.id} step={b} kind={kinds[b.id]} ctx={ctx} />
          ),
        )}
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

const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  day: headings.dayLine,
  title: headings.screenTitle,
  totals: { flexDirection: 'row', marginTop: spacing.sm, marginBottom: spacing.lg },
  chartCard: { backgroundColor: colors.surface, borderRadius: 12, padding: 14, paddingBottom: 10, marginBottom: spacing.md },
  repeat: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.sm,
  },
  count: { fontFamily: 'DMMono_400Regular', fontSize: 20, color: colors.primaryText, paddingHorizontal: 6, paddingBottom: spacing.sm },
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
