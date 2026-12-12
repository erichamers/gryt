import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { colors, spacing, typography, labelTag } from '../../../core/theme';
import { countDeletedActivities } from '../data/activities';
import { onActivitiesChanged } from '../data/activityEvents';
import { themedStyles } from '../../../core/theme/themedStyles';

// Linha do Perfil que leva às corridas excluídas. Some quando não há nenhuma.
export default function DeletedActivitiesCard() {
  const navigation = useNavigation<{ navigate: (name: 'DeletedActivities') => void }>();
  const [count, setCount] = useState(0);

  const load = useCallback(() => {
    countDeletedActivities()
      .then(setCount)
      .catch((e) => console.warn('countDeletedActivities falhou', e));
  }, []);

  useFocusEffect(load);
  useEffect(() => onActivitiesChanged(load), [load]);

  if (count === 0) return null;

  return (
    <Pressable
      onPress={() => navigation.navigate('DeletedActivities')}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}
    >
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>CORRIDAS EXCLUÍDAS</Text>
        <Text style={styles.count}>{count}</Text>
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
  label: {
    ...typography.tiny,
    fontFamily: 'DMMono_400Regular',
    letterSpacing: 2,
    color: colors.primaryText,
    marginBottom: 4,
    ...labelTag,
  },
  count: { fontFamily: 'DMMono_400Regular', fontSize: 15, color: colors.textMuted },
  chevron: { fontSize: 26, color: colors.textSubtle, marginLeft: spacing.sm },
}));
