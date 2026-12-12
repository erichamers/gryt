import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { colors, typography } from '../../../core/theme';
import { ProfileRow } from '../../../core/components/ProfileRow';
import { availableIntegrations, fetchIntegrationStatuses } from '../data/integrations';
import { themedStyles } from '../../../core/theme/themedStyles';

// Linha do Perfil que abre "Relógios e apps". Mostra quem está conectado.
export default function IntegrationsRow() {
  const navigation = useNavigation<{ navigate: (name: 'Integrations') => void }>();
  const [connected, setConnected] = useState<string[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      fetchIntegrationStatuses()
        .then((s) => setConnected(availableIntegrations().filter((i) => s[i.key]?.connected).map((i) => i.name)))
        .catch(() => setConnected([]));
    }, []),
  );

  return (
    <ProfileRow
      label="RELÓGIOS E APPS"
      value={
        <Text style={[styles.value, connected?.length === 0 && styles.none]} numberOfLines={1}>
          {connected === null ? ' ' : connected.length ? connected.join(', ') : 'Nenhum conectado'}
        </Text>
      }
      onPress={() => navigation.navigate('Integrations')}
    />
  );
}

const styles = themedStyles(() => ({
  value: { ...typography.label, color: colors.text },
  none: { color: colors.textMuted },
}));
