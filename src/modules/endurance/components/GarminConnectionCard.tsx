import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors, spacing, typography } from '../../../core/theme';
import { connectGarmin, disconnectGarmin, fetchGarminConnection, type GarminConnection } from '../data/garmin';

// Card de conexão com a Garmin: conectar, ver status e permissões, desconectar.
export default function GarminConnectionCard() {
  const [connection, setConnection] = useState<GarminConnection | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const refresh = useCallback(async () => {
    try {
      setConnection(await fetchGarminConnection());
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
      const result = await connectGarmin();
      if (result === 'connected')
        setMessage({ text: 'Garmin conectada. Suas próximas corridas vão aparecer no Gryt.' });
      if (result === 'denied') setMessage({ text: 'Você não autorizou o acesso na Garmin.', error: true });
      if (result === 'failed') setMessage({ text: 'Não foi possível conectar. Tente de novo.', error: true });
      await refresh();
    } catch {
      setMessage({ text: 'A conexão com a Garmin ainda não está disponível.', error: true });
    } finally {
      setBusy(false);
    }
  }

  async function disconnect(deleteData: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      await disconnectGarmin(deleteData);
      setMessage({ text: deleteData ? 'Garmin desconectada e dados apagados.' : 'Garmin desconectada.' });
      await refresh();
    } catch {
      setMessage({ text: 'Não foi possível desconectar. Tente de novo.', error: true });
    } finally {
      setBusy(false);
    }
  }

  function confirmDisconnect() {
    Alert.alert('Desconectar Garmin', 'O Gryt para de receber suas atividades e não envia mais treinos ao relógio.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Desconectar', onPress: () => disconnect(false) },
      { text: 'Desconectar e apagar dados', style: 'destructive', onPress: () => disconnect(true) },
    ]);
  }

  const canSendWorkouts = connection?.permissions.includes('WORKOUT_IMPORT');
  const canReadActivities = connection?.permissions.includes('ACTIVITY_EXPORT');

  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>GARMIN</Text>
      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
      ) : connection ? (
        <>
          <View style={styles.statusRow}>
            <View style={styles.dot} />
            <Text style={styles.status}>Conectada</Text>
          </View>
          <Text style={styles.detail}>
            {canReadActivities ? '✓' : '✕'} Receber atividades{'\n'}
            {canSendWorkouts ? '✓' : '✕'} Enviar treinos ao relógio
          </Text>
          {(!canSendWorkouts || !canReadActivities) && (
            <Text style={styles.hint}>
              Para liberar o que falta, desconecte e conecte de novo marcando todas as permissões.
            </Text>
          )}
          <TouchableOpacity style={styles.secondaryButton} onPress={confirmDisconnect} disabled={busy}>
            {busy ? <ActivityIndicator color={colors.text} /> : <Text style={styles.secondaryText}>Desconectar</Text>}
          </TouchableOpacity>
        </>
      ) : (
        <>
          <Text style={styles.detail}>
            Conecte sua conta Garmin para receber suas corridas e enviar treinos ao relógio.
          </Text>
          <TouchableOpacity style={styles.button} onPress={connect} disabled={busy}>
            {busy ? (
              <ActivityIndicator color={colors.background} />
            ) : (
              <Text style={styles.buttonText}>Conectar Garmin</Text>
            )}
          </TouchableOpacity>
        </>
      )}
      {message && <Text style={[styles.message, message.error && styles.error]}>{message.text}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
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
    color: colors.primary,
    marginBottom: spacing.sm,
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginRight: spacing.sm },
  status: { ...typography.label, color: colors.text },
  detail: { ...typography.small, color: colors.textMuted, lineHeight: 22 },
  hint: { ...typography.tiny, color: colors.textSubtle, marginTop: spacing.sm },
  button: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  buttonText: { ...typography.label, color: colors.background },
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
});
