import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Logo } from '../../../core/components/Logo';
import { colors, spacing, typography } from '../../../core/theme';

// Tela inicial do módulo de endurance. Esqueleto: as features da V1 entram aqui.
export default function EnduranceHomeScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.lg }]}>
      <Logo />
      <View style={styles.empty}>
        <Text style={styles.title}>Corrida</Text>
        <Text style={styles.subtitle}>Em construção</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.screenHorizontal,
  },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  title: { ...typography.appTitle, color: colors.text, marginBottom: spacing.sm },
  subtitle: { ...typography.small, color: colors.textSubtle },
});
