// Notificações no celular (Expo Push). O servidor avisa quando uma corrida chega da Garmin ou da Polar.
// O token do aparelho fica em push_tokens; o pedido de permissão é o alerta do sistema, sem tela nossa.
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { supabase } from './supabase';

let channelReady = false;

/** Android só recebe push a partir do versionCode 7 (primeiro build com o Firebase/google-services.json). */
function buildSupportsPush(): boolean {
  if (Platform.OS !== 'android' || __DEV__) return true;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return Number(require('expo-application').nativeBuildVersion) >= 7;
  } catch {
    return false;
  }
}

async function ensureChannel() {
  if (Platform.OS !== 'android' || channelReady) return;
  await Notifications.setNotificationChannelAsync('runs', {
    name: 'Corridas',
    importance: Notifications.AndroidImportance.HIGH,
  });
  channelReady = true;
}

/**
 * Guarda o token deste aparelho. Com ask=true pede a permissão se ainda não foi pedida
 * (o sistema só mostra o alerta uma vez; depois disso só pelos Ajustes).
 */
export async function registerPush(ask: boolean): Promise<void> {
  if (!buildSupportsPush()) return;
  try {
    await ensureChannel();
    let perm = await Notifications.getPermissionsAsync();
    if (!perm.granted && ask && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync();
    if (!perm.granted) return;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await supabase.rpc('save_push_token', { p_token: token, p_platform: Platform.OS });
  } catch (e) {
    // Build sem credencial de push, simulador etc.: segue sem notificação.
    console.warn('registerPush', e);
  }
}

/** Tira o token deste aparelho (ao sair da conta). */
export async function unregisterPush(): Promise<void> {
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await supabase.from('push_tokens').delete().eq('token', token);
  } catch (e) {
    console.warn('unregisterPush', e);
  }
}

// Com o app aberto, a notificação também aparece no topo.
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    // Fim do descanso com o app aberto: a tela do treino já avisa.
    const rest = n.request.content.data?.kind === 'rest';
    return {
      shouldShowBanner: !rest,
      shouldShowList: !rest,
      shouldPlaySound: false,
      shouldSetBadge: false,
    };
  },
});
