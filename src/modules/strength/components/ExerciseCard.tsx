import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useReorderableDrag } from 'react-native-reorderable-list';
import { colors, spacing } from '../../../core/theme';
import { exerciseById, MUSCLE_LABEL } from '../domain/catalog';
import { formatClock, formatKg } from '../domain/stats';
import type { SetEntry, WorkoutExercise } from '../domain/types';
import ExerciseThumb from './ExerciseThumb';
import SetTable from './SetTable';

type Props = {
  item: WorkoutExercise;
  mode: 'plan' | 'live';
  expanded: boolean;
  onToggle: () => void;
  onChange: (item: WorkoutExercise) => void;
  onMenu: () => void;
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
    <View style={[styles.card, p.expanded && styles.cardOpen]}>
      <Pressable onPress={p.onToggle} onLongPress={drag} delayLongPress={250} style={styles.head}>
        <ExerciseThumb id={ex.id} onPress={p.onThumb} />
        <View style={styles.headText}>
          <Text style={styles.name} numberOfLines={2}>
            {ex.name}
          </Text>
          {!live && !p.expanded ? <Text style={styles.sub}>{planSummary(p.item.sets)}</Text> : null}
          {!live && p.expanded ? <Text style={styles.sub}>{MUSCLE_LABEL[ex.target].toUpperCase()}</Text> : null}
        </View>
        {live ? (
          <Text
            style={[styles.progress, complete && { color: colors.primary }, done === 0 && { color: colors.textSubtle }]}
          >
            {done}/{total}
            {complete ? ' ✓' : ''}
          </Text>
        ) : p.expanded ? (
          <Pressable onPress={p.onMenu} hitSlop={12}>
            <Ionicons name="ellipsis-horizontal" size={18} color={colors.textSubtle} />
          </Pressable>
        ) : (
          <Pressable onPressIn={drag} hitSlop={12}>
            <Ionicons name="reorder-three" size={22} color={colors.textSubtle} />
          </Pressable>
        )}
      </Pressable>

      {p.expanded ? (
        <View style={styles.body}>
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
            {live ? (
              <Pressable onPress={p.onMenu} hitSlop={12}>
                <Ionicons name="ellipsis-horizontal" size={18} color={colors.textSubtle} />
              </Pressable>
            ) : (
              <Pressable onPress={p.onRest} style={styles.rest} hitSlop={6}>
                <Text style={styles.restLabel}>DESCANSO</Text>
                <Text style={styles.restValue}>{formatClock(p.item.restS)}</Text>
              </Pressable>
            )}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const mono = 'DMMono_400Regular';

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.surface,
  },
  cardOpen: { borderColor: colors.primary },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headText: { flex: 1 },
  name: { fontFamily: 'DMSans_400Regular', fontSize: 16, color: colors.text },
  sub: { fontFamily: mono, fontSize: 12, letterSpacing: 1, color: colors.textSubtle, marginTop: 3 },
  progress: { fontFamily: mono, fontSize: 14, color: colors.text },
  body: { marginTop: spacing.sm },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm },
  addSet: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.textMuted },
  rest: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  restLabel: { fontFamily: mono, fontSize: 11, letterSpacing: 3, color: colors.textSubtle },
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
});
