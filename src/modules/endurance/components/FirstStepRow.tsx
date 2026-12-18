import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';

// Linha numerada dos primeiros passos (folha do fim do tour e card da Home).
// Feito: círculo cheio com ✓ e o texto riscado. waiting: relógio conectado, esperando a primeira corrida.
export default function FirstStepRow({
  n,
  title,
  subtitle,
  done,
  waiting,
  onPress,
  onCard,
}: {
  n: number;
  title: string;
  subtitle?: string | null;
  done?: boolean;
  waiting?: boolean;
  onPress?: () => void;
  /** Dentro de um card (fundo da tela); na folha, fundo um tom acima. */
  onCard?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={done || !onPress}
      style={({ pressed }) => [styles.row, onCard ? styles.rowOnCard : styles.rowOnSheet, pressed && { opacity: 0.7 }]}
    >
      <View style={[styles.circle, done && styles.circleDone, waiting && !done && styles.circleWait]}>
        {done ? (
          <Ionicons name="checkmark" size={18} color={colors.onPrimary} />
        ) : (
          <Text style={[styles.num, waiting && styles.numWait]}>{n}</Text>
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.title, done && styles.titleDone]}>{title}</Text>
        {!done && subtitle ? (
          <View style={styles.subRow}>
            {waiting ? <View style={styles.pulse} /> : null}
            <Text style={styles.subtitle}>{subtitle}</Text>
          </View>
        ) : null}
      </View>
      {!done && onPress ? <Text style={styles.chevron}>›</Text> : null}
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginTop: spacing.sm,
  },
  rowOnSheet: { backgroundColor: colors.surfaceAlt },
  rowOnCard: { backgroundColor: colors.background },
  circle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleDone: { backgroundColor: colors.primary, borderColor: colors.primary },
  circleWait: { borderColor: colors.textSubtle },
  num: { fontFamily: 'DMMono_400Regular', fontSize: 14, color: colors.primaryText },
  numWait: { color: colors.textSubtle },
  title: { fontFamily: 'DMSans_400Regular', fontSize: 17, color: colors.text },
  titleDone: { color: colors.textSubtle, textDecorationLine: 'line-through' },
  subRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 2 },
  subtitle: { flex: 1, fontFamily: 'DMSans_300Light', fontSize: 14, lineHeight: 19, color: colors.textMuted },
  // Ao lado da primeira linha quando o texto quebra.
  pulse: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginRight: 8, marginTop: 5.5 },
  chevron: { fontSize: 22, color: colors.textSubtle, marginLeft: spacing.sm },
}));
