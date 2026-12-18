import { Pressable, Text, type StyleProp, type ViewStyle } from 'react-native';
import { Spinner } from './Spinner';
import { colors, spacing } from '../theme';
import { themedStyles } from '../theme/themedStyles';

// Botão vermelho de contorno no fim da página (Excluir, Excluir treino, Desconectar, Sair do treinador,
// Excluir conta). Mesmo visual em todo módulo; a confirmação fica com quem chama.
export function DangerButton({
  label,
  onPress,
  busy,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [styles.button, style, (pressed || busy) && { opacity: 0.7 }]}
    >
      {busy ? <Spinner onFill color={colors.danger} /> : <Text style={styles.text}>{label}</Text>}
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  button: {
    marginTop: spacing.xxxl,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: 14,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.danger },
}));
