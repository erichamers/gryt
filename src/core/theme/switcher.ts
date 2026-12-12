import { applyScheme, scheme, type Scheme } from './colors';

// Troca de tema sem recarregar o app: o App registra aqui quem faz a troca (foto da tela, troca, cross-fade).
type Switcher = (s: Scheme) => Promise<void>;
let switcher: Switcher | null = null;

export function registerSchemeSwitcher(fn: Switcher) {
  switcher = fn;
  return () => {
    if (switcher === fn) switcher = null;
  };
}

export async function switchScheme(s: Scheme) {
  if (s === scheme) return;
  if (switcher) await switcher(s);
  else applyScheme(s);
}
