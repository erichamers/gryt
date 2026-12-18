import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Spinner } from '../../../core/components/Spinner';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, spacing, typography } from '../../../core/theme';
import { fetchDeletedActivities, restoreActivity, type ActivitySummary } from '../data/activities';
import { notifyActivitiesChanged } from '../data/activityEvents';
import { formatActivityTime, formatDuration, formatInt, formatKm, formatPaceFromSpeed } from '../domain/format';
import { BackButton } from '../../../core/components/BackButton';
import { themedStyles } from '../../../core/theme/themedStyles';
import { formatDayLine } from '../../../core/format/dayLine';
import { activityDayKey } from '../domain/calendar';

// Corridas excluídas, com Restaurar.
export default function DeletedActivitiesScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [items, setItems] = useState<ActivitySummary[] | null>(null);
  const [restoring, setRestoring] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchDeletedActivities()
      .then(setItems)
      .catch((e) => {
        console.warn('fetchDeletedActivities falhou', e);
        setItems((prev) => prev ?? []);
      });
  }, []);

  useFocusEffect(load);

  async function restore(id: string) {
    setRestoring(id);
    try {
      await restoreActivity(id);
      setItems((prev) => (prev ?? []).filter((a) => a.id !== id));
      notifyActivitiesChanged();
    } catch (e) {
      console.warn('restoreActivity falhou', e);
      Alert.alert('Não foi possível restaurar a corrida.');
    } finally {
      setRestoring(null);
    }
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <BackButton onPress={() => navigation.goBack()} />
      <Text style={styles.title}>Corridas excluídas</Text>
      {items === null ? (
        <Spinner mark color={colors.primaryText} style={{ marginTop: spacing.xxxl }} />
      ) : items.length === 0 ? (
        <Text style={styles.empty}>Nenhuma corrida excluída.</Text>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxxl }}>
          {items.map((a) => (
            <View key={a.id} style={styles.card}>
              <View style={styles.topRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.date}>{formatDayLine(activityDayKey(a.startTime, a.utcOffsetS), formatActivityTime(a.startTime, a.utcOffsetS))}</Text>
                  <Text style={styles.name} numberOfLines={1}>
                    {a.name ?? 'Corrida'}
                  </Text>
                </View>
                <Pressable
                  onPress={() => restore(a.id)}
                  disabled={restoring !== null}
                  style={({ pressed }) => [styles.restore, (pressed || restoring === a.id) && { opacity: 0.7 }]}
                >
                  <Text style={styles.restoreText}>Restaurar</Text>
                </Pressable>
              </View>
              <View style={styles.metrics}>
                <Metric value={formatKm(a.distanceM)} unit="km" />
                <Metric value={formatDuration(a.durationS)} unit="tempo" />
                <Metric value={formatPaceFromSpeed(a.avgSpeedMps)} unit="/km" />
                <Metric value={formatInt(a.avgHr)} unit="bpm" />
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function Metric({ value, unit }: { value: string; unit: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.metricValue} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.metricUnit}>{unit}</Text>
    </View>
  );
}

const mono = 'DMMono_400Regular';

const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  title: { ...headings.screenTitle, marginBottom: spacing.lg },
  empty: headings.empty,
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, marginBottom: spacing.md },
  topRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  date: headings.dayLine,
  name: { ...typography.label, color: colors.text },
  restore: {
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: spacing.md,
    marginLeft: spacing.sm,
  },
  restoreText: { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.primaryText },
  metrics: { flexDirection: 'row' },
  metricValue: { fontFamily: mono, fontSize: 18, color: colors.text },
  metricUnit: { ...typography.tiny, fontFamily: mono, color: colors.textSubtle, marginTop: 2 },
}));
