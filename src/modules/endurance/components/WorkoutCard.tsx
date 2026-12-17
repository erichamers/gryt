import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, spacing } from '../../../core/theme';
import { formatClock, formatPlannedKm, totals, type Context, type Workout } from '../domain/workout';
import WorkoutChart from './WorkoutChart';
import RpTags from './RpTags';
import { useRecords } from '../data/records';
import { themedStyles } from '../../../core/theme/themedStyles';
import { CardMenuButton } from '../../../core/components/LibraryItemMenu';

type Props = {
  workout: Workout;
  ctx: Context;
  label?: string;
  done?: boolean;
  /** Corrida que cumpriu o treino: mostra os selos dos recordes que ela bateu. */
  activityId?: string;
  onPress?: () => void;
  /** Biblioteca: ☰ à direita, abre Agendar/Mover/Excluir. */
  onMenu?: () => void;
  style?: StyleProp<ViewStyle>;
};

// Card de treino da biblioteca, do calendário e da Home: nome, tempo, gráfico e distância estimada.
export default function WorkoutCard({ workout, ctx, label, done, activityId, onPress, onMenu, style }: Props) {
  const records = useRecords();
  const rps = (activityId && records?.byActivity[activityId]) || [];
  const t = totals(workout.steps, ctx);
  const time = t.hasSeconds ? `${t.secondsEstimated ? '~' : ''}${formatClock(t.seconds)}` : '';
  const dist = t.hasMeters && t.meters > 0 ? formatPlannedKm(t) : '';
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, style, pressed && { opacity: 0.7 }]}>
      <RpTags distances={rps.map((r) => r.distance)} style={styles.tags} />
      <View style={styles.row}>
        <Text style={styles.name} numberOfLines={1}>
          {workout.name}
        </Text>
        <Text style={styles.time}>{time}</Text>
        {onMenu ? <CardMenuButton onPress={onMenu} /> : null}
      </View>
      <View style={styles.chart}>
        <WorkoutChart steps={workout.steps} ctx={ctx} height={40} />
      </View>
      <View style={styles.row}>
        <Text style={styles.foot}>{dist.toUpperCase()}</Text>
        {done ? (
          <Text style={[styles.foot, styles.done]}>✓ FEITO</Text>
        ) : label ? (
          <Text style={styles.foot}>{label}</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const mono = 'DMMono_400Regular';

const styles = themedStyles(() => ({
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg },
  tags: { marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { flex: 1, fontFamily: 'DMSans_400Regular', fontSize: 17, color: colors.text, marginRight: spacing.md },
  time: { fontFamily: mono, fontSize: 14, color: colors.textSubtle },
  chart: { marginTop: spacing.md, marginBottom: spacing.sm },
  foot: { fontFamily: mono, fontSize: 12, letterSpacing: 2, color: colors.textSubtle },
  done: { color: colors.primaryText },
}));
