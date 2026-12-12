import { useEffect, useState } from 'react';
import { Pressable, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { colors, spacing, labelTag } from '../../../core/theme';
import { useActiveSession } from '../data/active';
import { formatClock } from '../domain/stats';
import { themedStyles } from '../../../core/theme/themedStyles';

// Faixa acima das abas enquanto há treino de força em andamento. Toque volta para o treino.
export default function ActiveSessionBanner({ bottom }: { bottom: number }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const navigation = useNavigation<any>();
  const s = useActiveSession();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!s) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [s]);
  if (!s) return null;
  const elapsed = s.startedAt ? (now - Date.parse(s.startedAt)) / 1000 : 0;
  return (
    <Pressable onPress={() => navigation.navigate('StrengthSession')} style={[styles.bar, { bottom }]}>
      <Text style={styles.label}>TREINANDO</Text>
      <Text style={styles.name} numberOfLines={1}>
        {s.name}
      </Text>
      <Text style={styles.clock}>{formatClock(elapsed)}</Text>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  bar: {
    position: 'absolute',
    left: spacing.screenHorizontal,
    right: spacing.screenHorizontal,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  label: { fontFamily: 'DMMono_400Regular', fontSize: 11, letterSpacing: 3, color: colors.primaryText, ...labelTag },
  name: { flex: 1, fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.text },
  clock: { fontFamily: 'DMMono_400Regular', fontSize: 16, color: colors.text },
}));
