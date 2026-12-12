import AsyncStorage from '@react-native-async-storage/async-storage';
import { Appearance } from 'react-native';
import * as Updates from 'expo-updates';
import { type Scheme } from './colors';
import { switchScheme } from './switcher';

/** Escolha do usuário no Perfil ("Aparência do app"). */
export type AppearancePref = 'auto' | 'light' | 'dark';

const KEY = 'gryt.appearance';

let current: AppearancePref = 'auto';

/** Escolha em uso (já carregada no início do app). */
export const currentAppearancePref = () => current;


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
    current = v === 'light' || v === 'dark' ? v : 'auto';
    return current;
  } catch {
    return 'auto';
  }
}


/** Salva a escolha e troca o tema na hora, sem sair da tela. */
export async function setAppearancePref(pref: AppearancePref) {
  current = pref;
  await AsyncStorage.setItem(KEY, pref);
  await switchScheme(resolveScheme(pref));
}

/** No automático, acompanha o celular quando ele troca entre claro e escuro. */
export function watchSystemScheme(pref: AppearancePref) {
  current = pref;
  if (!autoSupported()) return () => {};
  const sub = Appearance.addChangeListener(() => {
    if (current === 'auto') switchScheme(resolveScheme('auto'));
  });
  return () => sub.remove();
}
