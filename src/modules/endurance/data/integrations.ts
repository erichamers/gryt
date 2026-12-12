import { connectGarmin, disconnectGarmin, fetchGarminConnection } from './garmin';
import { connectPolar, disconnectPolar, fetchPolarConnection } from './polar';
import { connectHealthKit, disconnectHealthKit, isHealthKitAvailable, isHealthKitConnected } from './healthkit';
import {
  canSendToAppleWatch,
  isWorkoutKitAvailable,
  removeAllFromAppleWatch,
  requestAppleWatchWorkouts,
  syncPlannedToAppleWatch,
} from './appleWatchWorkouts';
import {
  connectHealthConnect,
  disconnectHealthConnect,
  isHealthConnectAvailable,
  isHealthConnectConnected,
} from './healthconnect';
import { fetchPlannedBetween } from './workouts';
import { todayKey } from '../domain/calendar';

// Relógios e apps que mandam corridas ao Gryt. A tela "Relógios e apps" e a linha do Perfil leem daqui.
// Integração nova (Coros, Suunto...) = mais uma entrada nesta lista.

export type IntegrationKey = 'garmin' | 'polar' | 'applehealth' | 'healthconnect';

export type IntegrationStatus = {
  connected: boolean;
  // Conectado, mas o acesso venceu: pede para conectar de novo.
  expired?: boolean;
  permissions: { label: string; ok: boolean }[];
};

export type Integration = {
  key: IntegrationKey;
  name: string;
  subtitle?: string;
  // "Conectada" (a Garmin, a Polar) ou "Conectado" (o Apple Saúde).
  feminine: boolean;
  available: () => boolean;
  status: () => Promise<IntegrationStatus>;
  // Texto curto para mostrar depois de conectar; null se o usuário desistiu.
  connect: () => Promise<{ text: string; error?: boolean } | null>;
  disconnect: (deleteData: boolean) => Promise<void>;
  disconnectText: string;
  // O que a conexão faz, mostrado antes de conectar.
  offers: string[];
};

const RECEIVE_ACTIVITIES = 'Receber atividades';
const RECEIVE_RUNS = 'Receber corridas';

function oauthMessage(name: string, result: string): { text: string; error?: boolean } | null {
  if (result === 'connected') return { text: `${name} conectada. Suas próximas corridas vão aparecer no Gryt.` };
  if (result === 'denied') return { text: `Você não autorizou o acesso na ${name}.`, error: true };
  if (result === 'failed') return { text: 'Não foi possível conectar.', error: true };
  return null;
}

function importedMessage(n: number, fallback: string) {
  return { text: n === 1 ? '1 corrida importada.' : n > 1 ? `${n} corridas importadas.` : fallback };
}

export const INTEGRATIONS: Integration[] = [
  {
    key: 'garmin',
    name: 'Garmin',
    feminine: true,
    available: () => true,
    async status() {
      const c = await fetchGarminConnection();
      const perms = c?.permissions ?? [];
      return {
        connected: !!c,
        permissions: [
          { label: RECEIVE_ACTIVITIES, ok: perms.includes('ACTIVITY_EXPORT') },
          { label: 'Enviar treinos ao relógio', ok: perms.includes('WORKOUT_IMPORT') },
        ],
      };
    },
    connect: async () => oauthMessage('Garmin', await connectGarmin()),
    disconnect: disconnectGarmin,
    disconnectText: 'O Gryt para de receber suas atividades e não envia mais treinos ao relógio.',
    offers: [RECEIVE_ACTIVITIES, 'Enviar treinos ao relógio'],
  },
  {
    key: 'polar',
    name: 'Polar',
    feminine: true,
    available: () => true,
    async status() {
      const c = await fetchPolarConnection();
      const expired = !!c?.expiresAt && new Date(c.expiresAt).getTime() < Date.now();
      return { connected: !!c, expired, permissions: [{ label: RECEIVE_ACTIVITIES, ok: !expired }] };
    },
    connect: async () => oauthMessage('Polar', await connectPolar()),
    disconnect: disconnectPolar,
    disconnectText: 'O Gryt para de receber suas atividades.',
    offers: [RECEIVE_ACTIVITIES],
  },
  {
    key: 'applehealth',
    name: 'Apple Saúde',
    subtitle: 'Apple Watch, Amazfit e outros',
    feminine: false,
    available: isHealthKitAvailable,
    async status() {
      const connected = await isHealthKitConnected().catch(() => false);
      const permissions = [{ label: RECEIVE_RUNS, ok: true }];
      if (isWorkoutKitAvailable())
        permissions.push({ label: 'Enviar treinos ao Apple Watch', ok: await canSendToAppleWatch().catch(() => false) });
      return { connected, permissions };
    },
    async connect() {
      const n = await connectHealthKit();
      if (await requestAppleWatchWorkouts().catch(() => false)) {
        const until = new Date();
        until.setDate(until.getDate() + 60);
        void fetchPlannedBetween(todayKey(), until.toISOString().slice(0, 10))
          .then(syncPlannedToAppleWatch)
          .catch(() => {});
      }
      return importedMessage(n, 'Apple Saúde conectado.');
    },
    async disconnect(deleteData) {
      await disconnectHealthKit(deleteData);
      await removeAllFromAppleWatch();
    },
    disconnectText: 'O Gryt para de receber suas corridas e de enviar treinos ao relógio.',
    offers: isWorkoutKitAvailable() ? [RECEIVE_RUNS, 'Enviar treinos ao Apple Watch'] : [RECEIVE_RUNS],
  },
  {
    key: 'healthconnect',
    name: 'Samsung Health',
    subtitle: 'Xiaomi, Amazfit e outros',
    feminine: false,
    available: isHealthConnectAvailable,
    async status() {
      const connected = await isHealthConnectConnected().catch(() => false);
      return { connected, permissions: [{ label: RECEIVE_RUNS, ok: true }] };
    },
    async connect() {
      const n = await connectHealthConnect();
      return n === null ? null : importedMessage(n, 'Samsung Health conectado.');
    },
    disconnect: disconnectHealthConnect,
    disconnectText: 'O Gryt para de receber suas corridas deste celular.',
    offers: [RECEIVE_RUNS],
  },
];

export const availableIntegrations = () => INTEGRATIONS.filter((i) => i.available());

export const findIntegration = (key: IntegrationKey) => INTEGRATIONS.find((i) => i.key === key);

// Status de todas as disponíveis; uma que falhar conta como não conectada.
export async function fetchIntegrationStatuses(): Promise<Record<string, IntegrationStatus>> {
  const list = availableIntegrations();
  const statuses = await Promise.all(
    list.map((i) => i.status().catch((): IntegrationStatus => ({ connected: false, permissions: [] }))),
  );
  return Object.fromEntries(list.map((i, n) => [i.key, statuses[n]]));
}
