import { Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { colors, labelTag, spacing, typography } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';
import { formatShortDay } from '../../../core/format/dayLine';
import { RECORD_DISTANCES, RECORD_LABEL, type RecordDistance } from '../domain/bestEfforts';
import { activityDayKey } from '../domain/calendar';
import { formatRecordTime, isRecent } from '../domain/records';
import { useRecords } from '../data/records';

// Card RECORDES do Perfil: melhor tempo em 1K, 5K, 10K, 21K e 42K. Toque abre a distância.
// Tempo em laranja nos 7 dias depois de bater o recorde.
export default function RecordsCard() {
  const records = useRecords();
  const navigation = useNavigation<{ navigate: (name: 'PersonalRecord', p: { distance: RecordDistance }) => void }>();

  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>RECORDES</Text>
      {RECORD_DISTANCES.map((d, i) => {
        const m = records?.current[d];
        const row = (
          <>
            <Text style={styles.dist}>{RECORD_LABEL[d]}</Text>
            <Text style={[styles.time, !m && styles.none, m && isRecent(m.startTime) && styles.recent]}>
              {m ? formatRecordTime(m.effort.s) : '—'}
            </Text>
            {m ? (
              <>
                <Text style={styles.day}>{formatShortDay(activityDayKey(m.startTime, m.utcOffsetS))}</Text>
                <Text style={styles.chevron}>›</Text>
              </>
            ) : null}
          </>
        );
        return m ? (
          <Pressable
            key={d}
            style={({ pressed }) => [styles.row, i > 0 && styles.border, pressed && { opacity: 0.7 }]}
            onPress={() => navigation.navigate('PersonalRecord', { distance: d })}
          >
            {row}
          </Pressable>
        ) : (
          <View key={d} style={[styles.row, i > 0 && styles.border]}>
            {row}
          </View>
        );
      })}
    </View>
  );
}

const mono = 'DMMono_400Regular';

const styles = themedStyles(() => ({
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, paddingBottom: spacing.sm, marginBottom: spacing.xxxl },
  cardLabel: { ...typography.tiny, fontFamily: mono, letterSpacing: 2, color: colors.primaryText, marginBottom: spacing.xs, ...labelTag },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md },
  border: { borderTopWidth: 0.5, borderTopColor: colors.border },
  dist: { fontFamily: 'BebasNeue_400Regular', fontSize: 24, letterSpacing: 1, color: colors.text, width: 56 },
  time: { fontFamily: mono, fontSize: 20, color: colors.text },
  recent: { color: colors.highlightText },
  none: { color: colors.textSubtle },
  day: { fontFamily: mono, fontSize: 12, letterSpacing: 1, color: colors.textSubtle, marginLeft: 'auto' },
  chevron: { fontSize: 22, lineHeight: 24, color: colors.textSubtle, marginLeft: spacing.sm },
}));
