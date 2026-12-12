import { Text, View } from 'react-native';
import type { ImportedStrength } from '../../../core/importedStrength';
import { colors, spacing } from '../../../core/theme';
import ExerciseThumb from './ExerciseThumb';
import { themedStyles } from '../../../core/theme/themedStyles';

const SIZE = 34;

// Conteúdo do card de força na revisão da importação: nome, miniaturas ("?" = exercício a escolher) e totais.
export default function ImportCardBody({ item }: { item: ImportedStrength }) {
  const n = item.exercises.length;
  const sets = item.exercises.reduce((a, e) => a + e.sets.length, 0);
  return (
    <View>
      <Text style={styles.name} numberOfLines={1}>
        {item.name}
      </Text>
      <View style={styles.thumbs}>
        {item.exercises.slice(0, 5).map((e) =>
          e.exerciseId ? (
            <ExerciseThumb key={e.key} id={e.exerciseId} size={SIZE} />
          ) : (
            <View key={e.key} style={styles.missing}>
              <Text style={styles.q}>?</Text>
            </View>
          ),
        )}
      </View>
      <Text style={styles.foot}>
        {n} {n === 1 ? 'EXERCÍCIO' : 'EXERCÍCIOS'} · {sets} {sets === 1 ? 'SÉRIE' : 'SÉRIES'}
      </Text>
    </View>
  );
}

const mono = 'DMMono_400Regular';

export const missingStyles = themedStyles(() => ({
  box: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  q: { fontFamily: mono, color: colors.textSubtle },
}));

const styles = themedStyles(() => ({
  name: { fontFamily: 'DMSans_400Regular', fontSize: 17, color: colors.text, marginTop: 2 },
  thumbs: { flexDirection: 'row', gap: 6, marginTop: spacing.sm, marginBottom: spacing.sm },
  missing: { ...missingStyles.box, width: SIZE, height: SIZE, borderRadius: SIZE * 0.2 },
  q: { ...missingStyles.q, fontSize: 14 },
  foot: { fontFamily: mono, fontSize: 11, letterSpacing: 2, color: colors.textSubtle },
}));
