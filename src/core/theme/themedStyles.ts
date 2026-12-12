import { StyleSheet } from 'react-native';
import { themeVersion } from './colors';

/**
 * Igual a StyleSheet.create, mas refeito quando o tema troca (claro/escuro), sem recarregar o app.
 * A função monta os estilos lendo `colors` na hora; o resultado fica guardado até o próximo tema.
 */
export function themedStyles<T extends StyleSheet.NamedStyles<T> | StyleSheet.NamedStyles<any>>(
  factory: () => T & StyleSheet.NamedStyles<any>,
): T {
  let cache: T | null = null;
  let builtFor = -1;
  const current = (): T => {
    if (!cache || builtFor !== themeVersion()) {
      cache = StyleSheet.create(factory());
      builtFor = themeVersion();
    }
    return cache;
  };
  return new Proxy({} as T, {
    get: (_t, key) => (current() as Record<string | symbol, unknown>)[key],
    has: (_t, key) => key in (current() as object),
    ownKeys: () => Reflect.ownKeys(current() as object),
    getOwnPropertyDescriptor: (_t, key) => {
      const d = Object.getOwnPropertyDescriptor(current() as object, key);
      return d ? { ...d, configurable: true } : undefined;
    },
  });
}
