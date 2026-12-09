import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { colors, spacing } from '../../../core/theme';
import { fetchSessionsBetween } from '../data/workouts';
import { formatClock } from '../domain/stats';
import type { StrengthSession } from '../domain/types';
import ExerciseThumb from './ExerciseThumb';

// Sessões de força feitas no dia, como cards (calendário e Home). Toque abre o resumo.
export default function StrengthDayItems({ day, reloadKey }: { day: string; reloadKey: number }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const navigation = useNavigation<any>();
  const [list, setList] = useState<StrengthSession[]>([]);
  useEffect(() => {
    let alive = true;
    fetchSessionsBetween(day, day)
      .then((l) => alive && setList(l.filter((s) => s.status === 'done')))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [day, reloadKey]);

  return (
    <>
      {list.map((s) => {
        const duration = s.startedAt && s.endedAt ? (Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 1000 : 0;
        const sets = s.exercises.reduce((n, e) => n + e.sets.length, 0);
        return (
          <Pressable
            key={s.id}
            onPress={() => navigation.navigate('StrengthSummary', { id: s.id })}
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}
          >
            <View style={styles.row}>
              <Text style={styles.name} numberOfLines={1}>
                {s.name}
              </Text>
              <Text style={styles.time}>{formatClock(duration)}</Text>
            </View>
            <View style={styles.thumbs}>
              {s.exercises.slice(0, 6).map((e) => (
                <ExerciseThumb key={e.key} id={e.exerciseId} size={36} />
              ))}
            </View>
            <View style={styles.row}>
              <Text style={styles.foot}>{sets} SÉRIES</Text>
              <Text style={[styles.foot, { color: colors.primary }]}>FORÇA</Text>
            </View>
          </Pressable>
        );
      })}
    </>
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
});
