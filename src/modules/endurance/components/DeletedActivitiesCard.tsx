import { useCallback, useEffect, useState } from 'react';
import { Text } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { colors } from '../../../core/theme';
import { ProfileRow } from '../../../core/components/ProfileRow';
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
    <ProfileRow
      label="CORRIDAS EXCLUÍDAS"
      value={<Text style={styles.count}>{count}</Text>}
      onPress={() => navigation.navigate('DeletedActivities')}
    />
  );
}

const styles = themedStyles(() => ({
  count: { fontFamily: 'DMMono_400Regular', fontSize: 15, color: colors.textMuted },
}));
