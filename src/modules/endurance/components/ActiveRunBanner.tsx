import { useEffect } from 'react';
import { Pressable, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { colors, spacing, labelTag } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';
import { formatClock } from '../domain/workout';
import { currentStep } from '../domain/run';
import { flushPendingRuns, useRun } from '../data/liveRun';

// Faixa acima das abas enquanto há treino de corrida em andamento pelo celular. Toque volta para o treino.
export default function ActiveRunBanner({ bottom }: { bottom: number }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const navigation = useNavigation<any>();
  const run = useRun();
  useEffect(() => {
    flushPendingRuns().catch(() => {});
  }, []);
  if (!run) return null;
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
