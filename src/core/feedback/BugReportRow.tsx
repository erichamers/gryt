import { Pressable, StyleSheet, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { colors, spacing, typography } from '../theme';

// Linha do Perfil que abre a tela de reportar problema.
export default function BugReportRow() {
  const navigation = useNavigation<{ navigate: (name: 'BugReport') => void }>();
  return (
    <Pressable
      onPress={() => navigation.navigate('BugReport')}
      style={({ pressed }) => [styles.card, pressed && { backgroundColor: colors.surfaceAlt }]}
    >
      <Text style={styles.label}>REPORTAR PROBLEMA</Text>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
    marginBottom: spacing.xxxl,
    flexDirection: 'row',
    alignItems: 'center',
  },
  label: {
    ...typography.tiny,
    flex: 1,
    fontFamily: 'DMMono_400Regular',
    letterSpacing: 2,
    color: colors.primary,
  },
  chevron: { fontSize: 26, lineHeight: 28, color: colors.textSubtle, marginLeft: spacing.sm },
});
