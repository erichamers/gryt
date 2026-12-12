import type { ReactNode } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, labelTag, spacing, typography } from '../theme';
import { themedStyles } from '../theme/themedStyles';

// Linha de card do Perfil que abre outra tela: rótulo verde, valor opcional embaixo e "›".
// Usada por Relógios e apps, Corridas excluídas, Ver tour e Reportar problema.
export function ProfileRow({
  label,
  value,
  onPress,
  style,
}: {
  label: string;
  value?: ReactNode;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, value === undefined && styles.single, style, pressed && { opacity: 0.7 }]}
    >
      <View style={styles.body}>
        <Text style={[styles.label, value !== undefined && styles.labelWithValue]}>{label}</Text>
        {value}
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: spacing.lg,
    marginBottom: spacing.xxxl,
    flexDirection: 'row',
    alignItems: 'center',
  },
  // Só o rótulo: mais respiro para a linha ter a altura de um card com valor.
  single: { paddingVertical: spacing.xl },
  body: { flex: 1 },
  label: {
    ...typography.tiny,
    fontFamily: 'DMMono_400Regular',
    letterSpacing: 2,
    color: colors.primaryText,
    ...labelTag,
  },
  labelWithValue: { marginBottom: spacing.sm },
  chevron: { fontSize: 26, lineHeight: 28, color: colors.textSubtle, marginLeft: spacing.sm },
}));
