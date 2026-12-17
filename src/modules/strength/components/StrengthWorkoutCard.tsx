import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, spacing } from '../../../core/theme';
import { estimatedSeconds, formatClock, totalSets } from '../domain/stats';
import type { WorkoutExercise } from '../domain/types';
import ExerciseThumb from './ExerciseThumb';
import { themedStyles } from '../../../core/theme/themedStyles';
import { CardMenuButton } from '../../../core/components/LibraryItemMenu';

type Props = {
  name: string;
  exercises: WorkoutExercise[];
  /** Tempo à direita; sem ele, o estimado. */
  time?: string;
  label?: string;
  done?: boolean;
  onPress?: () => void;
  /** Biblioteca: ☰ à direita, abre Agendar/Mover/Excluir. */
  onMenu?: () => void;
  style?: StyleProp<ViewStyle>;
};

// Card de treino de força (biblioteca, agendar, calendário e Home): nome, tempo, miniaturas e totais.
export default function StrengthWorkoutCard({ name, exercises, time, label, done, onPress, onMenu, style }: Props) {
  const n = exercises.length;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, style, pressed && { opacity: 0.7 }]}>
      <View style={styles.row}>
        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.time}>{time ?? formatClock(estimatedSeconds(exercises))}</Text>
        {onMenu ? <CardMenuButton onPress={onMenu} /> : null}
      </View>
      <View style={styles.thumbs}>
        {exercises.slice(0, 6).map((e) => (
          <ExerciseThumb key={e.key} id={e.exerciseId} size={38} />
        ))}
      </View>
      <View style={styles.row}>
        <Text style={styles.foot}>
          {n} {n === 1 ? 'EXERCÍCIO' : 'EXERCÍCIOS'} · {totalSets(exercises)} {totalSets(exercises) === 1 ? 'SÉRIE' : 'SÉRIES'}
        </Text>
        {done ? (
          <Text style={[styles.foot, { color: colors.primaryText }]}>✓ FEITO</Text>
        ) : label ? (
          <Text style={styles.foot}>{label}</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const mono = 'DMMono_400Regular';

const styles = themedStyles(() => ({
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, marginBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { flex: 1, fontFamily: 'DMSans_400Regular', fontSize: 17, color: colors.text, marginRight: spacing.md },
  time: { fontFamily: mono, fontSize: 14, color: colors.textSubtle },
  thumbs: { flexDirection: 'row', gap: 6, marginTop: spacing.md, marginBottom: spacing.sm },
  foot: { fontFamily: mono, fontSize: 12, letterSpacing: 2, color: colors.textSubtle },
}));
