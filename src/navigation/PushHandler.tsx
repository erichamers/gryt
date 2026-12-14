import { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { registerPush } from '../core/push';
import { hasWatchConnection } from '../modules/endurance';

// Registra o aparelho para notificações e abre a corrida ao tocar numa notificação.
// Quem já tem Garmin ou Polar conectado vê o pedido de permissão ao abrir o app;
// quem conecta depois vê logo após conectar (ver data/garmin.ts e data/polar.ts).
export default function PushHandler() {
  const navigation = useNavigation<any>();
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    hasWatchConnection()
      .then((connected) => registerPush(connected))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const id = response?.notification.request.content.data?.activityId;
    if (typeof id !== 'string') return;
    Notifications.clearLastNotificationResponseAsync().catch(() => {});
    navigation.navigate('Tabs', {
      screen: 'TodayTab',
      params: { screen: 'ActivityDetail', params: { id }, initial: false },
    });
  }, [response]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
