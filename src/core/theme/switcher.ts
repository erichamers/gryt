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

// Telas que precisam de um instante depois da troca (ex.: o Perfil voltando à rolagem) seguram o fade.
let switching = false;
const holds = new Set<symbol>();
let onRelease: (() => void) | null = null;

export const isSchemeSwitching = () => switching;
export function setSchemeSwitching(v: boolean) {
  switching = v;
  if (!v) holds.clear();
}

/** Segura o fim da troca de tema até chamar a função devolvida. */
export function holdSchemeFade(): () => void {
  const id = Symbol('hold');
  holds.add(id);
  return () => {
    holds.delete(id);
    if (holds.size === 0) onRelease?.();
  };
}

/** Espera as telas soltarem o fade (no máximo `maxMs`). */
export function waitSchemeHolds(maxMs: number): Promise<void> {
  if (holds.size === 0) return Promise.resolve();
  return new Promise((resolve) => {
    const t = setTimeout(finish, maxMs);
    function finish() {
      clearTimeout(t);
      onRelease = null;
      resolve();
    }
    onRelease = finish;
  });
}
