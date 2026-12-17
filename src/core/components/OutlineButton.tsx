import { ActivityIndicator, Pressable, Text, type StyleProp, type ViewStyle } from 'react-native';
import { colors, spacing } from '../theme';
import { themedStyles } from '../theme/themedStyles';

// Botão de contorno neutro no fim da página, acima do Excluir (ex.: Reagendar). Mesmo formato do DangerButton.
export function OutlineButton({
  label,
  onPress,
  busy,
  style,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => [styles.button, style, (pressed || busy) && { opacity: 0.7 }]}
    >
      {busy ? <ActivityIndicator color={colors.text} /> : <Text style={styles.text}>{label}</Text>}
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  button: {
    marginTop: spacing.xxxl,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.text },
}));
