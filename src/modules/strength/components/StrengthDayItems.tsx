import { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { fetchSessionsBetween } from '../data/workouts';
import { formatClock } from '../domain/stats';
import type { StrengthSession } from '../domain/types';
import StrengthWorkoutCard from './StrengthWorkoutCard';

// Sessões de força do dia (calendário e Home). Agendada abre o treino do dia; feita abre o resumo.
export default function StrengthDayItems({ day, reloadKey }: { day: string; reloadKey: number }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const navigation = useNavigation<any>();
  const [list, setList] = useState<StrengthSession[]>([]);
  useEffect(() => {
    let alive = true;
    fetchSessionsBetween(day, day)
      .then((l) => alive && setList(l))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [day, reloadKey]);

  return (
    <>
      {list.map((s) => {
        const done = s.status === 'done';
        const duration = s.startedAt && s.endedAt ? (Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 1000 : 0;
        return (
          <StrengthWorkoutCard
            key={s.id}
            name={s.name}
            exercises={s.exercises}
            time={done ? formatClock(duration) : undefined}
            label="PLANEJADO"
            done={done}
            onPress={() =>
              done
                ? navigation.navigate('StrengthSummary', { id: s.id })
                : navigation.navigate('StrengthBuilder', { plannedId: s.id })
            }
          />
        );
      })}
    </>
  );
}
