import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useReorderableDrag } from 'react-native-reorderable-list';
import Animated from 'react-native-reanimated';
import { expandIn, expandOut, listItemLayout } from '../../../core/animateLayout';
import { colors, spacing } from '../../../core/theme';
import { exerciseById, MUSCLE_LABEL } from '../domain/catalog';
import { formatClock, formatKg } from '../domain/stats';
import type { SetEntry, WorkoutExercise } from '../domain/types';
import ExerciseThumb from './ExerciseThumb';
import SetTable from './SetTable';
import { themedStyles } from '../../../core/theme/themedStyles';

type Props = {
  item: WorkoutExercise;
  mode: 'plan' | 'live';
  expanded: boolean;
  onToggle: () => void;
  onChange: (item: WorkoutExercise) => void;
  onRemove: () => void;
  /** Só no treino: trocar por outro exercício. */
  onSwap?: () => void;
  onThumb: () => void;
  onRest?: () => void;
  planned?: SetEntry[];
  previous?: SetEntry[];
  onSetDone?: (index: number) => void;
};

/** Resumo do planejado: "4 × 6 · 90 KG" (reps e peso da primeira série). */
function planSummary(sets: SetEntry[]): string {
  const first = sets[0];
  const reps = first?.reps != null ? ` × ${first.reps}` : '';
  const kg = first?.kg != null ? ` · ${formatKg(first.kg)} KG` : '';
  return `${sets.length}${reps}${kg}`;
}

// Exercício da lista (montar e treinando): fechado mostra resumo; aberto mostra as séries.
// Toque abre/fecha. Segurar arrasta para mudar a ordem.
export default function ExerciseCard(p: Props) {
  const drag = useReorderableDrag();
  const ex = exerciseById(p.item.exerciseId);
  const live = p.mode === 'live';
  const done = p.item.sets.filter((s) => s.done).length;
  const total = p.item.sets.length;
  const complete = live && done === total && total > 0;

  const addSet = () => {
    const last = p.item.sets[p.item.sets.length - 1];
    const copy: SetEntry = live ? { kg: null, reps: null } : { kg: last?.kg ?? null, reps: last?.reps ?? null };
    p.onChange({ ...p.item, sets: [...p.item.sets, copy] });
  };

  return (
    <Animated.View layout={listItemLayout} style={[styles.card, p.expanded && styles.cardOpen]}>
      <Pressable onPress={p.onToggle} onLongPress={drag} delayLongPress={250} style={styles.head}>
        <ExerciseThumb id={ex.id} onPress={p.onThumb} />
        <View style={styles.headText}>
          <Text style={styles.name} numberOfLines={2}>
            {ex.name}
          </Text>
          {!live && !p.expanded ? <Text style={styles.sub}>{planSummary(p.item.sets)}</Text> : null}
          {!live && p.expanded ? <Text style={styles.sub}>{MUSCLE_LABEL[ex.target].toUpperCase()}</Text> : null}
          {live && p.expanded && p.onRest ? (
            // Treinando: descanso logo abaixo do nome; vale só nesta sessão.
            <Pressable
              onPress={p.onRest}
              hitSlop={6}
              style={({ pressed }) => [styles.liveRest, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.liveRestLabel}>DESCANSO</Text>
              <Text style={styles.liveRestValue}>{formatClock(p.item.restS)}</Text>
            </Pressable>
          ) : null}
        </View>
        {live ? (
          <Text
            style={[styles.progress, complete && { color: colors.primaryText }, done === 0 && { color: colors.textSubtle }]}
          >
            {done}/{total}
            {complete ? ' ✓' : ''}
          </Text>
        ) : (
          <Pressable onPressIn={drag} hitSlop={12}>
            <Ionicons name="reorder-three" size={22} color={colors.textSubtle} />
          </Pressable>
        )}
      </Pressable>

      {p.expanded ? (
        <Animated.View entering={expandIn} exiting={expandOut} style={styles.body}>
          <SetTable
            sets={p.item.sets}
            mode={p.mode}
            planned={p.planned}
            previous={p.previous}
            onChange={(sets) => p.onChange({ ...p.item, sets })}
            onDone={p.onSetDone}
          />
          <View style={styles.foot}>
            <Pressable onPress={addSet} hitSlop={8}>
              <Text style={styles.addSet}>+ Série</Text>
            </Pressable>
            {live ? null : (
              <Pressable onPress={p.onRest} style={styles.rest} hitSlop={6}>
                <Text style={styles.restLabel}>DESCANSO</Text>
                <Text style={styles.restValue}>{formatClock(p.item.restS)}</Text>
              </Pressable>
            )}
          </View>
          {p.onSwap ? (
            <View style={styles.acts}>
              <Pressable onPress={p.onSwap} hitSlop={8} style={({ pressed }) => pressed && { opacity: 0.7 }}>
                <Text style={styles.swapText}>Trocar exercício</Text>
              </Pressable>
              <Pressable onPress={p.onRemove} hitSlop={8} style={({ pressed }) => pressed && { opacity: 0.7 }}>
                <Text style={styles.removeText}>Remover exercício</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable onPress={p.onRemove} style={styles.remove} hitSlop={8}>
              <Text style={styles.removeText}>Remover exercício</Text>
            </Pressable>
          )}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const mono = 'DMMono_400Regular';

const styles = themedStyles(() => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.surface,
    overflow: 'hidden',
  },
  cardOpen: { borderColor: colors.primaryBorder },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headText: { flex: 1 },
  name: { fontFamily: 'DMSans_400Regular', fontSize: 16, color: colors.text },
  sub: { fontFamily: mono, fontSize: 12, letterSpacing: 1, color: colors.textSubtle, marginTop: 3 },
  progress: { fontFamily: mono, fontSize: 14, color: colors.text },
  body: { marginTop: spacing.sm },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm },
  remove: { alignItems: 'center', paddingTop: spacing.lg, paddingBottom: spacing.xs },
  removeText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.danger },
  acts: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
  },
  swapText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.textMuted },
  addSet: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.textMuted },
  rest: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  restLabel: { fontFamily: mono, fontSize: 11, letterSpacing: 3, color: colors.textSubtle },
  liveRest: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5, alignSelf: 'flex-start' },
  liveRestLabel: { fontFamily: mono, fontSize: 10, letterSpacing: 2, color: colors.textSubtle },
  liveRestValue: {
    fontFamily: mono,
    fontSize: 13,
    color: colors.text,
    backgroundColor: colors.surfaceAlt,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: 'hidden',
  },
  restValue: {
    fontFamily: mono,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.surfaceAlt,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    overflow: 'hidden',
  },
}));
