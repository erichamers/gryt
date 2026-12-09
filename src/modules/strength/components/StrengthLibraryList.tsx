import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { colors, spacing } from '../../../core/theme';
import { fetchStrengthWorkouts } from '../data/workouts';
import { estimatedSeconds, formatClock, totalSets } from '../domain/stats';
import type { StrengthWorkout } from '../domain/types';
import ExerciseThumb from './ExerciseThumb';

// Lista de treinos de força da aba Treinos (segmento Força).
export default function StrengthLibraryList() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const navigation = useNavigation<any>();
  const [list, setList] = useState<StrengthWorkout[] | null>(null);
  const [failed, setFailed] = useState(false);

  useFocusEffect(
    useCallback(() => {
      fetchStrengthWorkouts()
        .then((w) => {
          setList(w);
          setFailed(false);
        })
        .catch(() => {
          setFailed(true);
          setList((prev) => prev ?? []);
        });
    }, []),
  );

  if (list === null) return <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xxxl }} />;
  if (list.length === 0)
    return <Text style={styles.empty}>{failed ? 'Não foi possível carregar.' : 'Nenhum treino salvo.'}</Text>;

  return (
    <View>
      {list.map((w) => (
        <Pressable
          key={w.id}
          onPress={() => navigation.navigate('StrengthBuilder', { id: w.id })}
          style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}
        >
          <View style={styles.row}>
            <Text style={styles.name} numberOfLines={1}>
              {w.name}
            </Text>
            <Text style={styles.time}>~{formatClock(estimatedSeconds(w.exercises))}</Text>
          </View>
          <View style={styles.thumbs}>
            {w.exercises.slice(0, 6).map((e) => (
              <ExerciseThumb key={e.key} id={e.exerciseId} size={40} />
            ))}
          </View>
          <Text style={styles.foot}>
            {w.exercises.length} {w.exercises.length === 1 ? 'EXERCÍCIO' : 'EXERCÍCIOS'} · {totalSets(w.exercises)} SÉRIES
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const mono = 'DMMono_400Regular';

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, marginBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { flex: 1, fontFamily: 'DMSans_400Regular', fontSize: 17, color: colors.text, marginRight: spacing.md },
  time: { fontFamily: mono, fontSize: 14, color: colors.textSubtle },
  thumbs: { flexDirection: 'row', gap: 6, marginTop: spacing.md, marginBottom: spacing.sm },
  foot: { fontFamily: mono, fontSize: 12, letterSpacing: 2, color: colors.textSubtle },
  empty: { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.textSubtle, marginTop: spacing.sm },
});
