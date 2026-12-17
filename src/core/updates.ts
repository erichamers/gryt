import { AppState } from 'react-native';
import * as Updates from 'expo-updates';

// Atualização por OTA aplicada na hora: sem isso o expo-updates baixa em segundo plano e só usa na abertura seguinte.
// Na abertura (com a tela preta do boot ainda na frente) e ao voltar depois de muito tempo fora, procura atualização;
// se houver, baixa e recarrega. Limites curtos para não segurar o app sem internet: estourou, segue com o que tem
// (o que já baixou fica para a próxima abertura, como antes).

const CHECK_MS = 4000;
const FETCH_MS = 12000;
/** Só recarrega ao voltar ao app depois desse tempo fora (troca rápida de app, seletor de foto etc. não recarrega). */
const BACKGROUND_MS = 30 * 60 * 1000;

function within<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

let busy = false;

/** Procura, baixa e aplica. Resolve false quando não recarregou (sem atualização, sem rede, tempo esgotado). */
async function applyIfAvailable(): Promise<boolean> {
  if (__DEV__ || !Updates.isEnabled || busy) return false;
  busy = true;
  try {
    const check = await within(Updates.checkForUpdateAsync(), CHECK_MS);
    if (!check?.isAvailable) return false;
    const fetched = await within(Updates.fetchUpdateAsync(), FETCH_MS);
    if (!fetched?.isNew) return false;
    // Tela de recarga preta e sem nada, igual à tela de abertura (a padrão é branca).
    await Updates.reloadAsync({ reloadScreenOptions: { backgroundColor: '#000000', spinner: { enabled: false }, fade: true } });
    return true;
  } catch {
    return false;
  } finally {
    busy = false;
  }
}

/** Chamado no boot, antes de montar o app. */
export function applyUpdateOnLaunch(): Promise<boolean> {
  return applyIfAvailable();
}

/** Ao voltar ao app depois de BACKGROUND_MS fora, aplica atualização nova (a tela recarrega do início). */
export function watchUpdatesOnForeground(): () => void {
  let leftAt: number | null = null;
  const sub = AppState.addEventListener('change', (s) => {
    if (s === 'background') leftAt = Date.now();
    else if (s === 'active' && leftAt !== null) {
      const away = Date.now() - leftAt;
      leftAt = null;
      if (away >= BACKGROUND_MS) applyIfAvailable();
    }
  });
  return () => sub.remove();
}
