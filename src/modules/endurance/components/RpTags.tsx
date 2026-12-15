import { Text, View, type ViewStyle } from 'react-native';
import { colors } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';
import { RECORD_LABEL, type RecordDistance } from '../domain/bestEfforts';

// Selos "RP 5K", um por recorde batido na corrida: pequenos, retos, contorno laranja (cor de recorde).
export default function RpTags({ distances, style }: { distances: RecordDistance[]; style?: ViewStyle }) {
  if (!distances.length) return null;
  return (
    <View style={[styles.row, style]}>
      {distances.map((d) => (
        <View key={d} style={styles.tag}>
          <Text style={styles.text}>RP {RECORD_LABEL[d]}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() => ({
  row: { flexDirection: 'row', gap: 6 },
  tag: {
    borderWidth: 1,
    borderColor: colors.highlight,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  text: { fontFamily: 'DMMono_400Regular', fontSize: 11, lineHeight: 15, letterSpacing: 0.3, color: colors.highlightText },
}));
