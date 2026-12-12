import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Text, TouchableOpacity, View } from 'react-native';
import { colors, spacing, typography, labelTag } from '../../../core/theme';
import { connectPolar, disconnectPolar, fetchPolarConnection, type PolarConnection } from '../data/polar';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import { themedStyles } from '../../../core/theme/themedStyles';

// Card de conexão com a Polar: conectar, ver status, desconectar. Mesmo formato do card da Garmin.
// A Polar não recebe treinos (AccessLink só lê), então não há a linha de enviar treinos.
export default function PolarConnectionCard() {
  const [connection, setConnection] = useState<PolarConnection | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const refresh = useCallback(async () => {
    try {
      setConnection(await fetchPolarConnection());
    } catch {
      setConnection(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function connect() {
    setBusy(true);
    setMessage(null);
    try {
      const result = await connectPolar();
      if (result === 'connected')
        setMessage({ text: 'Polar conectada. Suas próximas corridas vão aparecer no Gryt.' });
      if (result === 'denied') setMessage({ text: 'Você não autorizou o acesso na Polar.', error: true });
      if (result === 'failed') setMessage({ text: 'Não foi possível conectar.', error: true });
      await refresh();
    } catch {
      setMessage({ text: 'A conexão com a Polar ainda não está disponível.', error: true });
    } finally {
      setBusy(false);
    }
  }

  async function disconnect(deleteData: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      await disconnectPolar(deleteData);
      setMessage({ text: deleteData ? 'Polar desconectada e dados apagados.' : 'Polar desconectada.' });
      await refresh();
    } catch {
      setMessage({ text: 'Não foi possível desconectar.', error: true });
    } finally {
      setBusy(false);
    }
  }

  function confirmDisconnect() {
    Alert.alert('Desconectar Polar', 'O Gryt para de receber suas atividades.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Desconectar', onPress: () => disconnect(false) },
      { text: 'Desconectar e apagar dados', style: 'destructive', onPress: () => disconnect(true) },
    ]);
  }

  const expired = !!connection?.expiresAt && new Date(connection.expiresAt).getTime() < Date.now();

  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>POLAR</Text>
      {loading ? (
        <ActivityIndicator color={colors.primaryText} style={{ marginVertical: spacing.lg }} />
      ) : connection ? (
        <>
          <View style={styles.statusRow}>
            <View style={styles.dot} />
            <Text style={styles.status}>Conectada</Text>
          </View>
          <Text style={styles.detail}>{expired ? '✕' : '✓'} Receber atividades</Text>
          {expired && (
            <TouchableOpacity style={styles.button} onPress={connect} disabled={busy}>
              <Text style={styles.buttonText}>Reconectar Polar</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.secondaryButton} onPress={confirmDisconnect} disabled={busy}>
            {busy ? <ActivityIndicator color={colors.text} /> : <Text style={styles.secondaryText}>Desconectar</Text>}
          </TouchableOpacity>
        </>
      ) : (
        <>
          <TouchableOpacity style={styles.button} onPress={connect} disabled={busy}>
            {busy ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text style={styles.buttonText}>Conectar Polar</Text>
            )}
          </TouchableOpacity>
        </>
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
