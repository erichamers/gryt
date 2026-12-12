import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Text, TouchableOpacity, View } from 'react-native';
import { colors, spacing, typography, labelTag } from '../../../core/theme';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import {
  connectHealthConnect,
  disconnectHealthConnect,
  isHealthConnectAvailable,
  isHealthConnectConnected,
} from '../data/healthconnect';
import { themedStyles } from '../../../core/theme/themedStyles';

// Card do Android (lê do Health Connect: Samsung Health, Xiaomi, Amazfit, Polar...). Mesmo formato do Apple Watch.
export default function HealthConnectCard() {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const refresh = useCallback(async () => {
    setConnected(await isHealthConnectConnected().catch(() => false));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  if (!isHealthConnectAvailable()) return null;

  async function connect() {
    setBusy(true);
    setMessage(null);
    try {
      const n = await connectHealthConnect();
      if (n !== null) {
        setMessage({
          text: n === 1 ? '1 corrida importada.' : n > 1 ? `${n} corridas importadas.` : 'Samsung Health conectado.',
        });
      }
      await refresh();
    } catch {
      setMessage({ text: 'Não foi possível conectar.', error: true });
    } finally {
      setBusy(false);
    }
  }

  async function disconnect(deleteData: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      await disconnectHealthConnect(deleteData);
      setMessage({ text: deleteData ? 'Desconectado e dados apagados.' : 'Desconectado.' });
      await refresh();
    } catch {
      setMessage({ text: 'Não foi possível desconectar.', error: true });
    } finally {
      setBusy(false);
    }
  }

  function confirmDisconnect() {
    Alert.alert('Desconectar Samsung Health', 'O Gryt para de receber suas corridas deste celular.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Desconectar', onPress: () => disconnect(false) },
      { text: 'Desconectar e apagar dados', style: 'destructive', onPress: () => disconnect(true) },
    ]);
  }

  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>SAMSUNG HEALTH</Text>
      <Text style={styles.subtitle}>Xiaomi, Amazfit, Polar e outros</Text>
      {connected === null ? (
        <ActivityIndicator color={colors.primaryText} style={{ marginVertical: spacing.lg }} />
      ) : connected ? (
        <>
          <View style={styles.statusRow}>
            <View style={styles.dot} />
            <Text style={styles.status}>Conectado</Text>
          </View>
          <Text style={styles.detail}>✓ Receber corridas</Text>
          <TouchableOpacity style={styles.secondaryButton} onPress={confirmDisconnect} disabled={busy}>
            {busy ? <ActivityIndicator color={colors.text} /> : <Text style={styles.secondaryText}>Desconectar</Text>}
          </TouchableOpacity>
        </>
      ) : (
        <TouchableOpacity style={styles.button} onPress={connect} disabled={busy}>
          {busy ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <Text style={styles.buttonText}>Conectar Samsung Health</Text>
          )}
        </TouchableOpacity>
      )}
      {message && <Text style={[styles.message, message.error && styles.error]}>{message.text}</Text>}
    </View>
  );
}

const styles = themedStyles(() => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: spacing.lg,
    marginBottom: spacing.xxxl,
  },
  cardLabel: {
    ...typography.tiny,
    fontFamily: 'DMMono_400Regular',
    letterSpacing: 2,
    color: colors.primaryText,
    marginBottom: spacing.sm,
    ...labelTag,
  },
  subtitle: { ...typography.small, color: colors.textMuted, marginTop: -spacing.xs, marginBottom: spacing.sm },
  statusRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginRight: spacing.sm },
  status: { ...typography.label, color: colors.text },
  detail: { ...typography.small, color: colors.textMuted, lineHeight: 22 },
  button: { ...primaryButtonStyle, marginTop: spacing.lg },
  buttonText: primaryButtonText,
  secondaryButton: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  secondaryText: { ...typography.label, color: colors.text },
  message: { ...typography.small, color: colors.textMuted, marginTop: spacing.md },
  error: { color: colors.danger },
}));
