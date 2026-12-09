import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import * as Updates from 'expo-updates';
import { supabase } from '../supabase';

export type BugImage = { uri: string; data: string; mediaType: string };

// expo-device só existe a partir do próximo build nativo; nos builds antigos o modelo fica de fora.
const ExpoDevice = requireOptionalNativeModule<{ modelName?: string | null; modelId?: string | null }>('ExpoDevice');

export type DeviceMeta = {
  appVersion: string;
  updateId: string | null;
  platform: string;
  osVersion: string;
  model: string | null;
};

export function deviceMeta(): DeviceMeta {
  const androidModel = Platform.OS === 'android' ? ((Platform.constants as { Model?: string }).Model ?? null) : null;
  return {
    appVersion: Updates.runtimeVersion ?? '—',
    updateId: Updates.isEmbeddedLaunch ? null : (Updates.updateId ?? null),
    platform: Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : Platform.OS,
    osVersion: String(Platform.Version),
    model: ExpoDevice?.modelName ?? ExpoDevice?.modelId ?? androidModel,
  };
}

/** Linha curta para mostrar na tela: "v1.4.0 · iPhone 15 · iOS 26.1". */
export function metaLabel(m: DeviceMeta): string {
  return [`v${m.appVersion}`, m.model, `${m.platform} ${m.osVersion}`].filter(Boolean).join(' · ');
}

export async function sendBugReport(message: string, images: BugImage[]): Promise<void> {
  const { error } = await supabase.functions.invoke('report-bug', {
    body: {
      message,
      images: images.map((i) => ({ data: i.data, mediaType: i.mediaType })),
      meta: deviceMeta(),
    },
  });
  if (error) throw error;
}

// Aviso para o Perfil mostrar "Problema enviado" depois que a tela fecha.
type Listener = () => void;
const listeners = new Set<Listener>();
export function onBugReported(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function notifyBugReported() {
  listeners.forEach((fn) => fn());
}
