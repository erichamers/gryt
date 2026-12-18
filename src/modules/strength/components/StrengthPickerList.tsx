import { useEffect, useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Spinner } from '../../../core/components/Spinner';
import * as Crypto from 'expo-crypto';
import { colors, headings, spacing } from '../../../core/theme';
import { fetchStrengthWorkouts, saveStudentSession, scheduleStrengthWorkout } from '../data/workouts';
import type { StudentRef } from '../../../core/coach';
import type { LibraryGroup } from '../../../core/moduleSlots';
import type { StrengthWorkout } from '../domain/types';
import StrengthWorkoutCard from './StrengthWorkoutCard';
import { themedStyles } from '../../../core/theme/themedStyles';

// Treinos de força na folha do + do calendário: tocar agenda no dia.
// Com student: agenda no dia do aluno (o treinador escolhe da própria biblioteca).
export default function StrengthPickerList({
  day,
  onPicked,
  student,
  group,
}: {
  day: string;
  onPicked: () => void;
  student?: StudentRef;
  /** Treinador: só os treinos de "Meus" ou de "Alunos". */
  group: LibraryGroup;
}) {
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
      if (student)
        await saveStudentSession(student.id, { id: pending.current[key], day, name: w.name, exercises: w.exercises });
      else await scheduleStrengthWorkout(w, day, pending.current[key]);
      delete pending.current[key];
      onPicked();
    } catch {
      Alert.alert('Não foi possível agendar o treino.');
    }
  }

  const shown = list?.filter((w) => group === undefined || !!w.forStudents === group) ?? null;
  if (shown === null) return <Spinner mark color={colors.primaryText} style={{ marginVertical: spacing.xxxl }} />;
  if (shown.length === 0) return <Text style={styles.empty}>Nenhum treino salvo.</Text>;
  return (
    <View>
      {shown.map((w) => (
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

const styles = themedStyles(() => ({
  empty: { ...headings.empty, marginTop: 0, marginVertical: spacing.lg },
}));
