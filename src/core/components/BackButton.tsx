import { Pressable, StyleSheet, Text } from 'react-native';
import { colors } from '../theme';

// Voltar padrão do app: "‹" no canto superior esquerdo de toda tela, de qualquer módulo.
export function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={16}
      style={styles.back}
      accessibilityRole="button"
      accessibilityLabel="Voltar"
    >
      <Text style={styles.text}>‹</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  back: { width: 40, height: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  text: { fontSize: 36, lineHeight: 40, color: colors.text },
});
