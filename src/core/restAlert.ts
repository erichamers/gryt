// Aviso local de fim do descanso (musculação): uma notificação com um toque, mesmo com o celular
// bloqueado. Agendada no aparelho, sem servidor. Some ao voltar para o app.
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

const ID = 'gryt-rest-end';
const CHANNEL = 'rest';
let channelReady = false;
let scheduledFor = '';

async function ensureChannel() {
  if (Platform.OS !== 'android' || channelReady) return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Descanso',
    importance: Notifications.AndroidImportance.HIGH,
    sound: 'default',
  });
  channelReady = true;
}

/** Pede a permissão de notificação (alerta do sistema, só uma vez). */
export async function askRestAlertPermission(): Promise<void> {
  try {
    await ensureChannel();
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted && perm.canAskAgain) await Notifications.requestPermissionsAsync();
  } catch (e) {
    console.warn('askRestAlertPermission', e);
  }
}

/** Agenda o aviso para endsAt (ms) com a próxima série no texto; null cancela. */
export async function syncRestAlert(endsAt: number | null, body: string): Promise<void> {
  const sig = endsAt ? `${endsAt}|${body}` : '';
  if (sig === scheduledFor) return;
  scheduledFor = sig;
  try {
    await Notifications.cancelScheduledNotificationAsync(ID);
    const seconds = endsAt ? Math.round((endsAt - Date.now()) / 1000) : 0;
    if (!endsAt || seconds < 1) return;
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;
    await ensureChannel();
    await Notifications.scheduleNotificationAsync({
      identifier: ID,
      content: {
        title: 'Descanso acabou',
        body,
        sound: 'default',
        data: { kind: 'rest' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds,
        channelId: CHANNEL,
      },
    });
  } catch (e) {
    console.warn('syncRestAlert', e);
  }
}

// Ao voltar para o app, tira o aviso da tela de bloqueio / central.
AppState.addEventListener('change', (state) => {
  if (state === 'active') Notifications.dismissNotificationAsync(ID).catch(() => {});
});
