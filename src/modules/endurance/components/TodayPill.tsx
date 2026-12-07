import { Pressable, StyleSheet, Text } from 'react-native';
import { colors } from '../../../core/theme';

// Botão "HOJE": volta para o dia/semana de hoje. Só é mostrado quando a tela está fora de hoje.
export default function TodayPill({ onPress, small }: { onPress: () => void; small?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      style={({ pressed }) => [styles.pill, small && styles.pillSmall, pressed && { opacity: 0.5 }]}
    >
      <Text style={[styles.text, small && styles.textSmall]}>HOJE</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { borderWidth: 1, borderColor: colors.primary, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5 },
  pillSmall: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  text: { fontFamily: 'DMMono_400Regular', fontSize: 12, letterSpacing: 2, color: colors.primary },
  textSmall: { fontSize: 10, letterSpacing: 1.5 },
});
