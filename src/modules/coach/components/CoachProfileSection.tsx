import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { colors, spacing, labelTag } from '../../../core/theme';
import { fetchMyCoach, type Person } from '../../../core/coach';
import Avatar from '../../../core/components/Avatar';
import { themedStyles } from '../../../core/theme/themedStyles';

// Perfil do aluno: card TREINADOR (só com treinador). Toque abre o treinador (onde fica Sair do treinador).
export default function CoachProfileSection() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const navigation = useNavigation<any>();
  const [coach, setCoach] = useState<Person | null>(null);

  useFocusEffect(
    useCallback(() => {
      fetchMyCoach()
        .then(setCoach)
        .catch(() => {});
    }, []),
  );

  if (!coach) return null;
  return (
    <Pressable onPress={() => navigation.navigate('CoachDetail')} style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}>
      <Text style={styles.label}>TREINADOR</Text>
      <View style={styles.row}>
        <Avatar name={coach.name} url={coach.avatarUrl} />
        <Text style={styles.name} numberOfLines={1}>
          {coach.name}
        </Text>
        <Text style={styles.chevron}>›</Text>
      </View>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, marginBottom: spacing.xxxl },
  label: { fontFamily: 'DMMono_400Regular', fontSize: 13, letterSpacing: 2, color: colors.primaryText, marginBottom: spacing.md, ...labelTag },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { flex: 1, fontFamily: 'DMSans_400Regular', fontSize: 17, color: colors.text },
  chevron: { fontSize: 26, lineHeight: 28, color: colors.textSubtle },
}));
