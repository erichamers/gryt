import AsyncStorage from '@react-native-async-storage/async-storage';
import { Appearance, DevSettings } from 'react-native';
import * as Updates from 'expo-updates';
import { scheme, type Scheme } from './colors';

/** Escolha do usuário no Perfil ("Aparência do app"). */
export type AppearancePref = 'auto' | 'light' | 'dark';

const KEY = 'gryt.appearance';

/**
 * "Automático" só segue o celular em builds com userInterfaceStyle "automatic" (a partir da 1.6.0).
 * Até a 1.5.0 o app nativo trava o modo claro do sistema, então o automático fica no escuro de sempre.
 */
function autoSupported(): boolean {
  const [maj, min] = (Updates.runtimeVersion ?? '0.0.0').split('.').map((n) => parseInt(n, 10) || 0);
  return maj > 1 || (maj === 1 && min >= 6);
}

export function resolveScheme(pref: AppearancePref): Scheme {
  if (pref === 'light' || pref === 'dark') return pref;
  if (!autoSupported()) return 'dark';
  return Appearance.getColorScheme() === 'light' ? 'light' : 'dark';
}

export async function loadAppearancePref(): Promise<AppearancePref> {
  try {
    const v = await AsyncStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

/** Salva a escolha e recarrega o app se o tema mudar (os estilos são montados na carga). */
export async function setAppearancePref(pref: AppearancePref) {
  await AsyncStorage.setItem(KEY, pref);
  if (resolveScheme(pref) !== scheme) await reloadApp();
}

async function reloadApp() {
  try {
    await Updates.reloadAsync();
  } catch {
    DevSettings.reload();
  }
}

/** No automático, recarrega quando o celular troca entre claro e escuro. */
export function watchSystemScheme(pref: AppearancePref) {
  if (pref !== 'auto' || !autoSupported()) return () => {};
  const sub = Appearance.addChangeListener(() => {
    if (resolveScheme('auto') !== scheme) reloadApp();
  });
  return () => sub.remove();
}
