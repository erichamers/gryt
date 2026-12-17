import { AppState, Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { supabase } from './supabase';

/**
 * Registro de eventos do app (tabela app_events) para medir onde as pessoas param nos fluxos.
 * Guarda só o nome do passo, a tela e campos técnicos; nunca conteúdo de treino ou de corrida.
 * Vai em lotes; falha de rede só adia o envio. Nunca lança erro para quem chama.
 */

type Props = Record<string, string | number | boolean | null | undefined>;
type Row = { name: string; screen: string | null; props: Props | null; created_at: string };

const queue: Row[] = [];
const MAX_QUEUE = 300;
const FLUSH_MS = 15000;
const sessionId = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
let currentScreen: string | null = null;
let flushing = false;
let started = false;

const meta = () => ({
  app_version: Updates.runtimeVersion ?? null,
  platform: Platform.OS,
  session_id: sessionId,
});

/** Registra um passo de fluxo, ex.: track('import_sent', { source: 'photo' }). */
export function track(name: string, props?: Props): void {
  try {
    start();
    if (queue.length >= MAX_QUEUE) queue.shift();
    queue.push({ name, screen: currentScreen, props: clean(props), created_at: new Date().toISOString() });
  } catch {
    // nunca atrapalha o app
  }
}

/** Chamado a cada troca de tela pela navegação. */
export function trackScreen(screen: string | undefined): void {
  if (!screen || screen === currentScreen) return;
  currentScreen = screen;
  track('screen_view');
}

export async function flushEvents(): Promise<void> {
  if (flushing || queue.length === 0) return;
  flushing = true;
  const batch = queue.splice(0, queue.length);
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      queue.unshift(...batch);
      return;
    }
    const m = meta();
    const { error } = await supabase.from('app_events').insert(batch.map((r) => ({ ...r, ...m })));
    if (error) queue.unshift(...batch.slice(-(MAX_QUEUE - queue.length)));
  } catch {
    queue.unshift(...batch.slice(-(MAX_QUEUE - queue.length)));
  } finally {
    flushing = false;
  }
}

function start() {
  if (started) return;
  started = true;
  setInterval(() => void flushEvents(), FLUSH_MS);
  // Volta do fundo conta como abertura; puxar a Central de Controle (inactive -> active) não.
  let wasBackground = false;
  AppState.addEventListener('change', (s) => {
    if (s === 'background') {
      wasBackground = true;
      void flushEvents();
    } else if (s === 'active' && wasBackground) {
      wasBackground = false;
      track('app_open');
    }
  });
}

function clean(props?: Props): Props | null {
  if (!props) return null;
  const out: Props = {};
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined) continue;
    out[k] = typeof v === 'string' ? v.slice(0, 60) : v;
  }
  return Object.keys(out).length ? out : null;
}

