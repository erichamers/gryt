import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, spacing } from '../../../core/theme';
import { formatClock, formatDistance, totals, type Context, type Workout } from '../domain/workout';
import WorkoutChart from './WorkoutChart';

type Props = { workout: Workout; ctx: Context; label?: string; onPress?: () => void; style?: StyleProp<ViewStyle> };

// Card de treino da biblioteca, do calendário e da Home: nome, tempo, gráfico e distância estimada.
export default function WorkoutCard({ workout, ctx, label, onPress, style }: Props) {
  const t = totals(workout.steps, ctx);
  const time = t.hasSeconds ? `${t.secondsEstimated ? '~' : ''}${formatClock(t.seconds)}` : '';
  const dist = t.hasMeters && t.meters > 0 ? `${t.metersEstimated ? '~' : ''}${formatDistance(t.meters)}` : '';
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, style, pressed && { opacity: 0.7 }]}>
      <View style={styles.row}>
        <Text style={styles.name} numberOfLines={1}>
          {workout.name}
        </Text>
        <Text style={styles.time}>{time}</Text>
      </View>
      <View style={styles.chart}>
        <WorkoutChart steps={workout.steps} ctx={ctx} height={40} />
      </View>
      <View style={styles.row}>
        <Text style={styles.foot}>{dist.toUpperCase()}</Text>
        {label ? <Text style={styles.foot}>{label}</Text> : null}
      </View>
    </Pressable>
  );
}

const mono = 'DMMono_400Regular';

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { flex: 1, fontFamily: 'DMSans_400Regular', fontSize: 17, color: colors.text, marginRight: spacing.md },
  time: { fontFamily: mono, fontSize: 14, color: colors.textSubtle },
  chart: { marginTop: spacing.md, marginBottom: spacing.sm },
  foot: { fontFamily: mono, fontSize: 12, letterSpacing: 2, color: colors.textSubtle },
});
