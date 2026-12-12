import { Pressable, Text, View } from 'react-native';
import { colors, headings, spacing, typography } from '../../../core/theme';
import type { ActivitySummary } from '../data/activities';
import {
  formatActivityTime,
  formatDuration,
  formatInt,
  formatKm,
  formatPaceFromSpeed,
} from '../domain/format';
import { themedStyles } from '../../../core/theme/themedStyles';
import { formatDayLine } from '../../../core/format/dayLine';
import { activityDayKey } from '../domain/calendar';

// Card de uma atividade na lista do dia.
export default function ActivityRow({
  activity: a,
  onPress,
  showDate,
}: {
  activity: ActivitySummary;
  onPress: () => void;
  showDate?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}>
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.time}>
            {showDate
              ? formatDayLine(activityDayKey(a.startTime, a.utcOffsetS), formatActivityTime(a.startTime, a.utcOffsetS))
              : formatActivityTime(a.startTime, a.utcOffsetS)}
          </Text>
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
      <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
        {value}
      </Text>
      <Text style={styles.metricUnit}>{unit}</Text>
    </View>
  );
}

const mono = 'DMMono_400Regular';

const styles = themedStyles(() => ({
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg },
  cardPressed: { opacity: 0.7 },
  topRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  time: { ...headings.dayLine },
  name: { ...typography.label, color: colors.text },
  chevron: { fontSize: 26, lineHeight: 28, color: colors.textSubtle, marginLeft: spacing.sm },
  metrics: { flexDirection: 'row' },
  metric: { flex: 1, paddingRight: spacing.sm },
  metricValue: { fontFamily: mono, fontSize: 18, color: colors.text },
  metricUnit: { ...typography.tiny, fontFamily: mono, color: colors.textSubtle, marginTop: 2 },
}));
