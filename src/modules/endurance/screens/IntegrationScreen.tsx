import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Spinner } from '../../../core/components/Spinner';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, labelTag, spacing, typography } from '../../../core/theme';
import { BackButton } from '../../../core/components/BackButton';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import { findIntegration, type IntegrationKey, type IntegrationStatus } from '../data/integrations';
import { themedStyles } from '../../../core/theme/themedStyles';
import { DangerButton } from '../../../core/components/DangerButton';
import { track } from '../../../core/analytics';

// Tela de uma integração: não conectada = permissões que pede + "Conectar" verde embaixo;
// conectada = status, permissões e "Desconectar" vermelho no fim (como o excluir).
export default function IntegrationScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { key } = useRoute().params as { key: IntegrationKey };
  const integration = findIntegration(key)!;
  const [status, setStatus] = useState<IntegrationStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string } | null>(null);

  const refresh = useCallback(async () => {
    const st = await integration.status().catch((): IntegrationStatus => ({ connected: false, permissions: [] }));
    setStatus(st);
    return st;
  }, [integration]);

  useEffect(() => {
    refresh().then((st) => track('watch_open', { key, connected: st.connected }));
  }, [refresh]);

  async function connect() {
    setBusy(true);
    setMessage(null);
    track('watch_connect_tap', { key });
    try {
      const result = await integration.connect();
      // Erro é alerta, como no resto do app; sucesso fica escrito embaixo das permissões.
      if (result?.error) Alert.alert(result.text);
      else setMessage(result);
      const st = await refresh();
      track('watch_connect_result', { key, connected: st.connected, error: !!result?.error });
    } catch {
      track('watch_connect_result', { key, connected: false, error: true });
      Alert.alert('Não foi possível conectar.');
    } finally {
      setBusy(false);
    }
  }

  async function disconnect(deleteData: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      await integration.disconnect(deleteData);
      track('watch_disconnect', { key, deleteData });
      await refresh();
    } catch {
      Alert.alert('Não foi possível desconectar.');
    } finally {
      setBusy(false);
    }
  }

  function confirmDisconnect() {
    Alert.alert(`Desconectar ${integration.name}?`, integration.disconnectText, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Desconectar', onPress: () => disconnect(false) },
      { text: 'Desconectar e apagar dados', style: 'destructive', onPress: () => disconnect(true) },
    ]);
  }

  const connected = !!status?.connected;
  // Conectar (ou reconectar, quando o acesso venceu) é o botão verde fixo embaixo.
  const showConnect = status !== null && (!connected || status.expired);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <BackButton onPress={() => navigation.goBack()} />
      <Text style={styles.title}>{integration.name}</Text>
      {status === null ? (
        <Spinner mark color={colors.primaryText} style={{ marginTop: spacing.xxxl }} />
      ) : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: spacing.xxxl }}>
          {connected && (
            <View style={styles.statusRow}>
              <View style={[styles.dot, status.expired && styles.dotOff]} />
              <Text style={styles.status}>{status.expired ? 'Conexão expirada' : 'Conectado'}</Text>
            </View>
          )}
          <View style={styles.card}>
            <Text style={styles.cardLabel}>PERMISSÕES</Text>
            {/* Antes de conectar: só o que a conexão pede, com bolinha cinza. Depois: ✓ liberado, ✕ não liberado. */}
            {connected
              ? status.permissions.map((p) => (
                  <View key={p.label} style={styles.perm}>
                    <Text style={[styles.mark, !p.ok && styles.markOff]}>{p.ok ? '✓' : '✕'}</Text>
                    <Text style={styles.permText}>{p.label}</Text>
                  </View>
                ))
              : integration.offers.map((label) => (
                  <View key={label} style={styles.perm}>
                    <View style={styles.bulletBox}>
                      <View style={styles.bullet} />
                    </View>
                    <Text style={styles.permText}>{label}</Text>
                  </View>
                ))}
          </View>
          {message && <Text style={styles.message}>{message.text}</Text>}
          {connected && (
            <DangerButton
              label="Desconectar"
              onPress={confirmDisconnect}
              busy={busy && !showConnect}
              disabled={busy}
            />
          )}
        </ScrollView>
      )}
      {showConnect && (
        <Pressable
          onPress={connect}
          disabled={busy}
          style={({ pressed }) => [styles.button, pressed && { opacity: 0.7 }, { marginBottom: insets.bottom + spacing.md }]}
        >
          {busy ? (
            <Spinner onFill color={colors.onPrimary} />
          ) : (
            <Text style={styles.buttonText}>
              {connected ? 'Reconectar' : 'Conectar'} {integration.name}
            </Text>
          )}
        </Pressable>
      )}
    </View>
  );
}

const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  title: { ...headings.screenTitle, marginBottom: spacing.lg },
  statusRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.primary, marginRight: spacing.sm },
  dotOff: { backgroundColor: colors.danger },
  status: { fontFamily: 'DMSans_400Regular', fontSize: 17, color: colors.text },
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg },
  cardLabel: {
    ...typography.tiny,
    fontFamily: 'DMMono_400Regular',
    letterSpacing: 2,
    color: colors.primaryText,
    marginBottom: spacing.sm,
    ...labelTag,
  },
  perm: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  mark: { width: 22, fontSize: 15, color: colors.primaryText },
  markOff: { color: colors.textSubtle },
  bulletBox: { width: 22, justifyContent: 'center' },
  bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.textMuted, marginLeft: 3 },
  permText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.textMuted },
  message: { ...typography.small, color: colors.textMuted, marginTop: spacing.md },
  button: primaryButtonStyle,
  buttonText: primaryButtonText,
}));
