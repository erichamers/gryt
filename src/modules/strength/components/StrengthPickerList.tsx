import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { colors, spacing } from '../../../core/theme';
import { fetchStrengthWorkouts, scheduleStrengthWorkout } from '../data/workouts';
import type { StrengthWorkout } from '../domain/types';
import StrengthWorkoutCard from './StrengthWorkoutCard';

// Treinos de força na folha do + do calendário: tocar agenda no dia.
export default function StrengthPickerList({ day, onPicked }: { day: string; onPicked: () => void }) {
  const [list, setList] = useState<StrengthWorkout[] | null>(null);
  // Mesmo treino no mesmo dia reaproveita o id: tentar de novo depois de erro não duplica.
  const pending = useRef<Record<string, string>>({});

  useEffect(() => {
    fetchStrengthWorkouts()
      .then(setList)
      .catch(() => setList([]));
  }, []);

  async function pick(w: StrengthWorkout) {
    const key = `${w.id}|${day}`;
    pending.current[key] ??= Crypto.randomUUID();
    try {
      await scheduleStrengthWorkout(w, day, pending.current[key]);
      delete pending.current[key];
      onPicked();
    } catch {
      Alert.alert('Não foi possível agendar o treino.');
    }
  }

  if (list === null) return <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.xxxl }} />;
  if (list.length === 0) return <Text style={styles.empty}>Nenhum treino salvo.</Text>;
  return (
    <View>
      {list.map((w) => (
        <StrengthWorkoutCard
          key={w.id}
          name={w.name}
          exercises={w.exercises}
          onPress={() => pick(w)}
          style={{ backgroundColor: colors.background }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.textSubtle, marginVertical: spacing.lg },
});
