import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Logo } from '../../../core/components/Logo';
import { colors, spacing, typography } from '../../../core/theme';
import { fetchActivities, type ActivitySummary } from '../data/activities';
import { formatActivityDate, formatDuration, formatInt, formatKm, formatPaceFromSpeed } from '../domain/format';
import type { EnduranceStackParamList } from '../navigation/types';

type Nav = NativeStackNavigationProp<EnduranceStackParamList, 'EnduranceHome'>;

// Aba Corrida: lista das atividades recebidas, da mais recente para a mais antiga.
export default function EnduranceHomeScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const [activities, setActivities] = useState<ActivitySummary[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setActivities(await fetchActivities());
      setFailed(false);
    } catch (e) {
      console.warn('fetchActivities falhou', e);
      setFailed(true);
      setActivities((prev) => prev ?? []);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.lg }]}>
      <View style={styles.header}>
        <Logo />
      </View>
      {activities === null ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xxxl }} />
      ) : (
        <FlatList
          data={activities}
          keyExtractor={(a) => a.id}
          contentContainerStyle={{ paddingBottom: spacing.xxxl }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}
          ListHeaderComponent={<Text style={styles.sectionLabel}>CORRIDAS</Text>}
          ListEmptyComponent={
            <Text style={styles.empty}>{failed ? 'Não foi possível carregar.' : 'Nenhuma corrida ainda.'}</Text>
          }
          ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
          renderItem={({ item }) => (
            <ActivityRow activity={item} onPress={() => navigation.navigate('ActivityDetail', { id: item.id })} />
          )}
        />
      )}
    </View>
  );
}

function ActivityRow({ activity: a, onPress }: { activity: ActivitySummary; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}>
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.date}>{formatActivityDate(a.startTime, a.utcOffsetS)}</Text>
          <Text style={styles.name} numberOfLines={1}>
            {a.name ?? 'Corrida'}
          </Text>
        </View>
        <Text style={styles.chevron}>›</Text>
      </View>
      <View style={styles.metrics}>
        <Metric value={formatKm(a.distanceM)} unit="km" />
        <Metric value={formatDuration(a.durationS)} unit="tempo" />
        <Metric value={formatPaceFromSpeed(a.avgSpeedMps)} unit="/km" />
        <Metric value={formatInt(a.avgHr)} unit="bpm" />
      </View>
    </Pressable>
  );
}

function Metric({ value, unit }: { value: string; unit: string }) {
  return (
    <View style={styles.metric}>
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
  header: { marginBottom: spacing.xl },
  sectionLabel: {
    ...typography.tiny,
    fontFamily: mono,
    letterSpacing: 2,
    color: colors.primary,
    marginBottom: spacing.md,
  },
  empty: { ...typography.small, color: colors.textSubtle, textAlign: 'center', marginTop: spacing.xxxl },
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg },
  cardPressed: { backgroundColor: colors.surfaceAlt },
  topRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  date: { ...typography.tiny, fontFamily: mono, color: colors.textMuted, marginBottom: 2 },
  name: { ...typography.label, color: colors.text },
  chevron: { fontSize: 26, color: colors.textSubtle, marginLeft: spacing.sm },
  metrics: { flexDirection: 'row' },
  metric: { flex: 1 },
  metricValue: { fontFamily: mono, fontSize: 18, color: colors.text },
  metricUnit: { ...typography.tiny, fontFamily: mono, color: colors.textSubtle, marginTop: 2 },
});
