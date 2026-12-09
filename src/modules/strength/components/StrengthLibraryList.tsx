import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { colors, spacing } from '../../../core/theme';
import { fetchStrengthWorkouts } from '../data/workouts';
import type { StrengthWorkout } from '../domain/types';
import StrengthWorkoutCard from './StrengthWorkoutCard';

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
        <StrengthWorkoutCard
          key={w.id}
          name={w.name}
          exercises={w.exercises}
          onPress={() => navigation.navigate('StrengthBuilder', { id: w.id })}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.textSubtle, marginTop: spacing.sm },
});
