import { Pressable, Text } from 'react-native';
import { colors, spacing, typography } from '../theme';
import { startTour } from './tour';
import { themedStyles } from '../theme/themedStyles';

// Linha do Perfil que começa o tour de novo, pela Home.
export default function TourRow() {
  return (
    <Pressable onPress={startTour} style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}>
      <Text style={styles.label}>VER TOUR</Text>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

// Mesmo visual da linha Reportar problema.
const styles = themedStyles(() => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
    marginBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
  },
  label: {
    ...typography.tiny,
    flex: 1,
    fontFamily: 'DMMono_400Regular',
    letterSpacing: 2,
    color: colors.primaryText,
  },
  chevron: { fontSize: 26, lineHeight: 28, color: colors.textSubtle, marginLeft: spacing.sm },
}));
