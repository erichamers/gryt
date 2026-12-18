import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { Spinner } from '../../../core/components/Spinner';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import * as Crypto from 'expo-crypto';
import { colors, headings, spacing } from '../../../core/theme';
import type { LibraryGroup } from '../../../core/moduleSlots';
import type { ToastMessage } from '../../../core/components/ActionToast';
import { LibraryItemSheet } from '../../../core/components/LibraryItemMenu';
import { formatDayText } from '../../../core/format/dayLine';
import {
  deleteStrengthWorkout,
  fetchStrengthWorkouts,
  scheduleStrengthWorkout,
  setStrengthWorkoutForStudents,
} from '../data/workouts';
import type { StrengthWorkout } from '../domain/types';
import StrengthWorkoutCard from './StrengthWorkoutCard';
import { themedStyles } from '../../../core/theme/themedStyles';

// Lista de treinos de força da aba Treinos (segmento Força). group: "Meus"/"Alunos" do treinador.
export default function StrengthLibraryList({
  group,
  onToast,
}: {
  group: LibraryGroup;
  onToast: (t: ToastMessage) => void;
}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const navigation = useNavigation<any>();
  const [list, setList] = useState<StrengthWorkout[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [menu, setMenu] = useState<StrengthWorkout | null>(null);

  const load = useCallback(() => {
    fetchStrengthWorkouts()
      .then((w) => {
        setList(w);
        setFailed(false);
      })
      .catch(() => {
        setFailed(true);
        setList((prev) => prev ?? []);
      });
  }, []);

  useFocusEffect(load);

  async function schedule(w: StrengthWorkout, days: string[]) {
    for (const day of days) await scheduleStrengthWorkout(w, day, Crypto.randomUUID());
    onToast({
      text: days.length > 1 ? `Agendado em ${days.length} dias` : `Agendado: ${formatDayText(days[0])}`,
      action: 'Ver',
      onAction: () => navigation.getParent()?.navigate('CalendarTab', { screen: 'Calendar', params: { day: days[0] } }),
    });
  }

  const shown = list?.filter((w) => group === undefined || !!w.forStudents === group) ?? null;

  if (shown === null) return <Spinner mark color={colors.primaryText} style={{ marginTop: spacing.xxxl }} />;

  return (
    <View>
      {shown.length === 0 ? (
        <Text style={styles.empty}>{failed ? 'Não foi possível carregar.' : 'Nenhum treino salvo.'}</Text>
      ) : (
        shown.map((w) => (
          <StrengthWorkoutCard
            key={w.id}
            name={w.name}
            exercises={w.exercises}
            onPress={() => navigation.navigate('StrengthBuilder', { id: w.id })}
            onMenu={() => setMenu(w)}
          />
        ))
      )}
      <LibraryItemSheet
        item={menu}
        canMove={group !== undefined}
        onClose={() => setMenu(null)}
        onSchedule={schedule}
        onMove={async (w) => {
          await setStrengthWorkoutForStudents(w.id, !w.forStudents);
          load();
        }}
        onDelete={async (w) => {
          await deleteStrengthWorkout(w.id);
          load();
        }}
      />
    </View>
  );
}

const styles = themedStyles(() => ({
  empty: headings.empty,
}));
