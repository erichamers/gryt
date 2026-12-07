import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, typography } from '../../../core/theme';
import { fetchDeletedActivities, restoreActivity, type ActivitySummary } from '../data/activities';
import { notifyActivitiesChanged } from '../data/activityEvents';
import { formatActivityDate, formatDuration, formatInt, formatKm, formatPaceFromSpeed } from '../domain/format';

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
    <View style={[styles.container, { paddingTop: insets.top + spacing.sm }]}>
      <Pressable onPress={() => navigation.goBack()} hitSlop={16} style={styles.back}>
        <Text style={styles.backText}>‹</Text>
      </Pressable>
      <Text style={styles.title}>Corridas excluídas</Text>
      {items === null ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xxxl }} />
      ) : items.length === 0 ? (
        <Text style={styles.empty}>Nenhuma corrida excluída.</Text>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxxl }}>
          {items.map((a) => (
            <View key={a.id} style={styles.card}>
              <View style={styles.topRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.date}>{formatActivityDate(a.startTime, a.utcOffsetS)}</Text>
                  <Text style={styles.name} numberOfLines={1}>
                    {a.name ?? 'Corrida'}
                  </Text>
                </View>
                <Pressable
                  onPress={() => restore(a.id)}
                  disabled={restoring !== null}
                  style={[styles.restore, restoring === a.id && { opacity: 0.4 }]}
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  back: { alignSelf: 'flex-start', paddingVertical: spacing.xs, marginBottom: spacing.sm },
  backText: { fontSize: 36, lineHeight: 40, color: colors.text },
  title: { fontFamily: 'BebasNeue_400Regular', fontSize: 36, color: colors.text, marginBottom: spacing.lg },
  empty: { ...typography.small, color: colors.textSubtle },
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, marginBottom: spacing.md },
  topRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  date: { ...typography.tiny, fontFamily: mono, color: colors.textMuted, marginBottom: 2 },
  name: { ...typography.label, color: colors.text },
  restore: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: spacing.md,
    marginLeft: spacing.sm,
  },
  restoreText: { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.primary },
  metrics: { flexDirection: 'row' },
  metricValue: { fontFamily: mono, fontSize: 18, color: colors.text },
  metricUnit: { ...typography.tiny, fontFamily: mono, color: colors.textSubtle, marginTop: 2 },
});
