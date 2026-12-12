import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Text, TouchableOpacity, View } from 'react-native';
import { colors, spacing, typography, labelTag } from '../../../core/theme';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import {
  connectHealthKit,
  disconnectHealthKit,
  isHealthKitAvailable,
  isHealthKitConnected,
} from '../data/healthkit';
import {
  canSendToAppleWatch,
  isWorkoutKitAvailable,
  removeAllFromAppleWatch,
  requestAppleWatchWorkouts,
  syncPlannedToAppleWatch,
} from '../data/appleWatchWorkouts';
import { fetchPlannedBetween } from '../data/workouts';
import { todayKey } from '../domain/calendar';
import { themedStyles } from '../../../core/theme/themedStyles';

// Card do Apple Saúde (lê do app Saúde: Apple Watch, Amazfit, Polar...): conectar, ver status, desconectar. Mesmo formato do card da Garmin.
export default function AppleWatchCard() {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [canSend, setCanSend] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const refresh = useCallback(async () => {
    setConnected(await isHealthKitConnected().catch(() => false));
    setCanSend(await canSendToAppleWatch().catch(() => false));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  if (!isHealthKitAvailable()) return null;

  async function connect() {
    setBusy(true);
    setMessage(null);
    try {
      const n = await connectHealthKit();
      if (await requestAppleWatchWorkouts().catch(() => false)) {
        const today = todayKey();
        const until = new Date();
        until.setDate(until.getDate() + 60);
        const to = until.toISOString().slice(0, 10);
        void fetchPlannedBetween(today, to)
          .then(syncPlannedToAppleWatch)
          .catch(() => {});
      }
      setMessage({
        text: n === 1 ? '1 corrida importada.' : n > 1 ? `${n} corridas importadas.` : 'Apple Saúde conectado.',
      });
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
      await disconnectHealthKit(deleteData);
      await removeAllFromAppleWatch();
      setMessage({ text: deleteData ? 'Apple Saúde desconectado e dados apagados.' : 'Apple Saúde desconectado.' });
      await refresh();
    } catch {
      setMessage({ text: 'Não foi possível desconectar.', error: true });
    } finally {
      setBusy(false);
    }
  }

  function confirmDisconnect() {
    Alert.alert('Desconectar Apple Saúde', 'O Gryt para de receber suas corridas e de enviar treinos ao relógio.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Desconectar', onPress: () => disconnect(false) },
      { text: 'Desconectar e apagar dados', style: 'destructive', onPress: () => disconnect(true) },
    ]);
  }

  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>APPLE SAÚDE</Text>
      <Text style={styles.subtitle}>Apple Watch, Amazfit, Polar e outros</Text>
      {connected === null ? (
        <ActivityIndicator color={colors.primaryText} style={{ marginVertical: spacing.lg }} />
      ) : connected ? (
        <>
          <View style={styles.statusRow}>
            <View style={styles.dot} />
            <Text style={styles.status}>Conectado</Text>
          </View>
          <Text style={styles.detail}>
            ✓ Receber corridas
            {isWorkoutKitAvailable() ? `\n${canSend ? '✓' : '✕'} Enviar treinos ao Apple Watch` : ''}
          </Text>
          <TouchableOpacity style={styles.secondaryButton} onPress={confirmDisconnect} disabled={busy}>
            {busy ? <ActivityIndicator color={colors.text} /> : <Text style={styles.secondaryText}>Desconectar</Text>}
          </TouchableOpacity>
        </>
      ) : (
        <TouchableOpacity style={styles.button} onPress={connect} disabled={busy}>
          {busy ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <Text style={styles.buttonText}>Conectar Apple Saúde</Text>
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
