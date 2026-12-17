import { useEffect } from 'react';
import { Pressable, Text } from 'react-native';
import { useNavigation, useNavigationState, type NavigationState, type PartialState } from '@react-navigation/native';
import { colors, spacing, labelTag } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';
import { formatClock } from '../domain/workout';
import { currentStep } from '../domain/run';
import { flushPendingRuns, useRun } from '../data/liveRun';

/** Nome da tela em foco, descendo pelos navegadores aninhados. */
function focusedName(s: NavigationState | PartialState<NavigationState> | undefined): string | undefined {
  if (!s?.routes?.length) return undefined;
  const r = s.routes[s.index ?? s.routes.length - 1];
  return r.state ? (focusedName(r.state as NavigationState) ?? r.name) : r.name;
}

// Só nas telas de topo das abas: nas telas empilhadas ficaria por cima dos botões de baixo.
const TAB_ROOTS = new Set(['Today', 'Calendar', 'WorkoutLibrary', 'Students', 'Profile', 'TodayTab', 'CalendarTab', 'PlannerTab', 'StudentsTab', 'ProfileTab']);

// Faixa acima das abas enquanto há treino de corrida em andamento pelo celular. Toque volta para o treino.
export default function ActiveRunBanner({ bottom }: { bottom: number }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const navigation = useNavigation<any>();
  const run = useRun();
  const focused = useNavigationState((s) => focusedName(s));
  useEffect(() => {
    flushPendingRuns().catch(() => {});
  }, []);
  if (!run || (focused !== undefined && !TAB_ROOTS.has(focused))) return null;
  return (
    <Pressable onPress={() => navigation.navigate('Run')} style={[styles.bar, { bottom }]}>
      <Text style={styles.label}>CORRENDO</Text>
      <Text style={styles.name} numberOfLines={1}>
        {currentStep(run)?.name ?? run.workoutName}
      </Text>
      <Text style={styles.clock}>{formatClock(run.movingS)}</Text>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  bar: {
    position: 'absolute',
    left: spacing.screenHorizontal,
    right: spacing.screenHorizontal,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  label: { fontFamily: 'DMMono_400Regular', fontSize: 11, letterSpacing: 3, color: colors.primaryText, ...labelTag },
  name: { flex: 1, fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.text },
  clock: { fontFamily: 'DMMono_400Regular', fontSize: 16, color: colors.text },
}));
