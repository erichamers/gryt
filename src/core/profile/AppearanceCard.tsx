import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { colors, labelTag, spacing, typography } from '../theme';
import { currentAppearancePref, setAppearancePref, type AppearancePref } from '../theme/appearance';
import { themedStyles } from '../theme/themedStyles';

const OPTIONS: { value: AppearancePref; label: string }[] = [
  { value: 'auto', label: 'Automático' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
];

// Perfil: tema do app. A troca acontece sem recarregar (src/core/theme/switcher.ts).
export default function AppearanceCard() {
  // Já carregada no início: a troca de tema remonta o card sem piscar a seleção.
  const [pref, setPref] = useState<AppearancePref>(currentAppearancePref);

  const choose = (value: AppearancePref) => {
    if (value === pref) return;
    setPref(value);
    // Espera a seleção nova desenhar antes da foto da tela que cobre a troca.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => setAppearancePref(value).catch(() => Alert.alert('Não foi possível mudar a aparência.'))),
    );
  };

  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>APARÊNCIA DO APP</Text>
      <View style={styles.seg}>
        {OPTIONS.map((o) => {
          const on = o.value === pref;
          return (
            <Pressable
              key={o.value}
              onPress={() => choose(o.value)}
              style={({ pressed }) => [styles.segItem, on && styles.segOn, pressed && !on && { opacity: 0.7 }]}
            >
              <Text style={[styles.segText, on && styles.segTextOn]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, marginBottom: spacing.md },
  cardLabel: {
    ...typography.tiny,
    fontFamily: 'DMMono_400Regular',
    letterSpacing: 2,
    color: colors.primaryText,
    marginBottom: spacing.sm,
    ...labelTag,
  },
  seg: { flexDirection: 'row', borderWidth: 1, borderColor: colors.border, borderRadius: 10, overflow: 'hidden', marginTop: spacing.xs },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: 9 },
  segOn: { backgroundColor: colors.primary },
  segText: { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.textMuted },
  segTextOn: { fontFamily: 'DMSans_500Medium', color: colors.onPrimary },
}));
