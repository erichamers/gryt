import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { colors, spacing, typography, labelTag } from '../../../core/theme';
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
    <Pressable onPress={() => navigation.navigate('Integrations')} style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>RELÓGIOS E APPS</Text>
        <Text style={[styles.value, connected?.length === 0 && styles.none]} numberOfLines={1}>
          {connected === null ? ' ' : connected.length ? connected.join(', ') : 'Nenhum conectado'}
        </Text>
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
    marginBottom: spacing.sm,
    ...labelTag,
  },
  value: { ...typography.label, color: colors.text },
  none: { color: colors.textMuted },
  chevron: { fontSize: 26, lineHeight: 28, color: colors.textSubtle, marginLeft: spacing.sm },
}));
