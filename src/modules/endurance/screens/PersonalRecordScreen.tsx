import { Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, labelTag, spacing, typography } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';
import { BackButton } from '../../../core/components/BackButton';
import TableRow from '../../../core/components/TableRow';
import { formatDayLine, formatShortDay } from '../../../core/format/dayLine';
import { RECORD_LABEL, type RecordDistance } from '../domain/bestEfforts';
import { activityDayKey } from '../domain/calendar';
import { formatRecordPace, formatRecordTime } from '../domain/records';
import { useRecords } from '../data/records';

export type PersonalRecordParams = { PersonalRecord: { distance: RecordDistance } };

// Recorde de uma distância: o tempo atual e as vezes em que o recorde caiu. Toque numa marca abre a corrida.
export default function PersonalRecordScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<{ goBack: () => void; navigate: (n: 'ActivityDetail', p: { id: string }) => void }>();
  const { distance } = useRoute<RouteProp<PersonalRecordParams, 'PersonalRecord'>>().params;
  const records = useRecords();
  const current = records?.current[distance];
  const history = records?.history[distance] ?? [];

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <BackButton onPress={() => navigation.goBack()} />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxxl }}>
        <Text style={styles.title}>RECORDE {RECORD_LABEL[distance]}</Text>
        {current ? (
          <>
            <Text style={styles.big}>{formatRecordTime(current.effort.s)}</Text>
            <Text style={styles.sub}>
              {formatRecordPace(current.effort.s, distance)} /KM · {formatDayLine(activityDayKey(current.startTime, current.utcOffsetS))}
            </Text>
            <View style={styles.card}>
              <Text style={styles.cardLabel}>MARCAS</Text>
              {history.map((m, i) => (
                <Pressable
                  key={m.activityId}
                  onPress={() => navigation.navigate('ActivityDetail', { id: m.activityId })}
                  style={({ pressed }) => pressed && { opacity: 0.7 }}
                >
                  <TableRow index={i} bleed={spacing.lg} style={styles.row}>
                    <Text style={[styles.time, i === 0 && styles.best]}>{formatRecordTime(m.effort.s)}</Text>
                    <Text style={styles.name} numberOfLines={1}>
                      {m.name ?? 'Corrida'}
                    </Text>
                    <Text style={styles.day}>{formatShortDay(activityDayKey(m.startTime, m.utcOffsetS))}</Text>
                    <Text style={styles.chevron}>›</Text>
                  </TableRow>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const mono = 'DMMono_400Regular';

const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  title: headings.screenTitle,
  big: { fontFamily: mono, fontSize: 56, color: colors.highlightText, marginTop: spacing.md },
  sub: { ...headings.dayLine, marginBottom: spacing.xl },
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, paddingBottom: spacing.sm },
  cardLabel: { ...typography.tiny, fontFamily: mono, letterSpacing: 2, color: colors.primaryText, marginBottom: spacing.sm, ...labelTag },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md },
  time: { fontFamily: mono, fontSize: 17, color: colors.text, width: 88 },
  best: { color: colors.highlightText },
  name: { ...typography.small, color: colors.text, flex: 1 },
  day: { fontFamily: mono, fontSize: 12, color: colors.textSubtle, marginLeft: spacing.sm },
  chevron: { fontSize: 22, lineHeight: 24, color: colors.textSubtle, marginLeft: spacing.sm },
}));
