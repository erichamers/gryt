import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Spinner } from '../../../core/components/Spinner';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, labelTag, spacing, typography } from '../../../core/theme';
import { BackButton } from '../../../core/components/BackButton';
import {
  availableIntegrations,
  fetchIntegrationStatuses,
  type Integration,
  type IntegrationKey,
  type IntegrationStatus,
} from '../data/integrations';
import { themedStyles } from '../../../core/theme/themedStyles';

// Relógios e apps: conectados em cima, disponíveis embaixo. Cada linha abre a tela da integração.
export default function IntegrationsScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<{ goBack: () => void; navigate: (name: 'Integration', p: { key: IntegrationKey }) => void }>();
  const [statuses, setStatuses] = useState<Record<string, IntegrationStatus> | null>(null);

  useFocusEffect(
    useCallback(() => {
      fetchIntegrationStatuses()
        .then(setStatuses)
        .catch(() => setStatuses((prev) => prev ?? {}));
    }, []),
  );

  const list = availableIntegrations();
  const connected = list.filter((i) => statuses?.[i.key]?.connected);
  const others = list.filter((i) => !statuses?.[i.key]?.connected);

  const row = (i: Integration) => {
    const s = statuses?.[i.key];
    return (
      <Pressable
        key={i.key}
        onPress={() => navigation.navigate('Integration', { key: i.key })}
        style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{i.name}</Text>
          {i.subtitle && <Text style={styles.subtitle}>{i.subtitle}</Text>}
        </View>
        {s?.connected &&
          (s.expired ? (
            <Text style={styles.expired}>RECONECTAR</Text>
          ) : (
            <View style={styles.status}>
              <View style={styles.dot} />
              <Text style={styles.statusText}>CONECTADO</Text>
            </View>
          ))}
        <Text style={styles.chevron}>›</Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <BackButton onPress={() => navigation.goBack()} />
      <Text style={styles.title}>Relógios e apps</Text>
      {statuses === null ? (
        <Spinner mark color={colors.primaryText} style={{ marginTop: spacing.xxxl }} />
      ) : (
        // Folga de 6 dos lados: a etiqueta do rótulo no tema claro avança 6 à esquerda.
        <ScrollView
          style={{ marginHorizontal: -6 }}
          contentContainerStyle={{ paddingHorizontal: 6, paddingBottom: spacing.xxxl + insets.bottom }}
        >
          {connected.length > 0 && (
            <>
              <Text style={styles.section}>CONECTADOS</Text>
              {connected.map(row)}
            </>
          )}
          {others.length > 0 && (
            <>
              <Text style={[styles.section, connected.length > 0 && { marginTop: spacing.xl }]}>DISPONÍVEIS</Text>
              {others.map(row)}
            </>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  title: { ...headings.screenTitle, marginBottom: spacing.lg },
  // Igual aos rótulos de seção da Home (ÚLTIMA CORRIDA).
  section: {
    ...typography.tiny,
    fontFamily: 'DMMono_400Regular',
    letterSpacing: 2,
    color: colors.primaryText,
    marginBottom: spacing.md,
    ...labelTag,
  },
  row: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
  },
  name: { fontFamily: 'DMSans_400Regular', fontSize: 17, color: colors.text },
  subtitle: { ...typography.tiny, color: colors.textSubtle, marginTop: 2 },
  status: { flexDirection: 'row', alignItems: 'center', marginLeft: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginRight: 6 },
  statusText: { fontFamily: 'DMMono_400Regular', fontSize: 12, letterSpacing: 1, color: colors.primaryText },
  expired: { fontFamily: 'DMMono_400Regular', fontSize: 12, letterSpacing: 1, color: colors.danger, marginLeft: spacing.sm },
  chevron: { fontSize: 26, lineHeight: 28, color: colors.textSubtle, marginLeft: spacing.sm },
}));
