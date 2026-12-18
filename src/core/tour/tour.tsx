import { useCallback, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../supabase';
import { track } from '../analytics';

// Tour do primeiro acesso: folha de boas-vindas e passos que destacam partes do app.
// O estado fica aqui (base comum); os passos e as abas são definidos em src/navigation.

const DONE_KEY = 'gryt.tour.done';
// Só contas novas veem o tour sozinhas; quem já usava o app revê pelo Perfil.
const NEW_ACCOUNT_MS = 3 * 24 * 60 * 60 * 1000;

export type Rect = { x: number; y: number; width: number; height: number };
type Phase = 'checking' | 'welcome' | 'running' | 'off';
type State = { phase: Phase; step: number; targets: Record<string, Rect>; nonce: number };

let state: State = { phase: 'checking', step: 0, targets: {}, nonce: 0 };
const listeners = new Set<() => void>();
function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const snapshot = () => state;

export function useTourState() {
  return useSyncExternalStore(subscribe, snapshot);
}

/** True enquanto a folha ou o tour estão na tela (ou ainda não se sabe): as dicas de primeira vez esperam. */
export function useTourBusy() {
  return useTourState().phase !== 'off';
}

let checked = false;
/** Decide uma vez por abertura do app se a folha de boas-vindas aparece. */
export function checkTour() {
  if (checked) return;
  checked = true;
  Promise.all([AsyncStorage.getItem(DONE_KEY), supabase.auth.getUser()])
    .then(([done, { data }]) => {
      const created = data.user?.created_at ? Date.parse(data.user.created_at) : 0;
      const fresh = Date.now() - created < NEW_ACCOUNT_MS;
      if (done === '1' || !fresh) {
        if (done !== '1') AsyncStorage.setItem(DONE_KEY, '1').catch(() => {});
        set({ phase: 'off' });
      } else {
        set({ phase: 'welcome' });
        track('tour_welcome');
      }
    })
    .catch(() => set({ phase: 'off' }));
}

// Ao trocar de passo, as medidas antigas saem: cada alvo mede de novo na posição atual.
export function startTour() {
  track('tour_start');
  set({ phase: 'running', step: 0, targets: {} });
}

export function goToStep(step: number) {
  track('tour_step', { step });
  set({ step, targets: {} });
}

/** Último passo concluído. */
export function finishTour() {
  track('tour_done');
  scrollAllToTop();
  set({ phase: 'off', step: 0 });
  AsyncStorage.setItem(DONE_KEY, '1').catch(() => {});
}

/** Fecha a folha ou o tour de vez (Agora não, Sair do tour, Concluir). */
export function endTour() {
  if (state.phase === 'welcome') track('tour_not_now');
  else if (state.phase === 'running') track('tour_exit', { step: state.step });
  if (state.phase === 'running') scrollAllToTop();
  AsyncStorage.setItem(DONE_KEY, '1').catch(() => {});
  set({ phase: 'off', step: 0 });
}

// Telas com rolagem registram aqui como rolar, para o tour trazer um alvo para a vista.
const scrollers: Record<string, (dy: number) => void> = {};

// O tour rola as abas para mostrar os alvos: ao terminar, volta todas ao topo (a Home não fica rolada,
// escondendo o card dos primeiros passos).
function scrollAllToTop() {
  Object.values(scrollers).forEach((s) => s(-100000));
}

/** Dono de um ScrollView: passe ref e onScroll ao ScrollView para o tour poder rolar a tela. */
export function useTourScroll(key: string) {
  const ref = useRef<ScrollView>(null);
  const offset = useRef(0);
  useEffect(() => {
    scrollers[key] = (dy) => ref.current?.scrollTo({ y: Math.max(offset.current + dy, 0), animated: true });
    return () => {
      delete scrollers[key];
    };
  }, [key]);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = e.nativeEvent.contentOffset.y;
  }, []);
  return { ref, onScroll, scrollEventThrottle: 16 };
}

/** Rola a tela registrada e pede nova medida dos alvos depois da animação. */
export function tourScroll(key: string, dy: number) {
  const s = scrollers[key];
  if (!s) return false;
  s(dy);
  set({ targets: {} });
  setTimeout(() => set({ nonce: state.nonce + 1 }), 350);
  return true;
}

function setTarget(id: string, rect: Rect | null) {
  const old = state.targets[id];
  if (rect && old && old.x === rect.x && old.y === rect.y && old.width === rect.width && old.height === rect.height) return;
  if (!rect && !old) return;
  const targets = { ...state.targets };
  if (rect) targets[id] = rect;
  else delete targets[id];
  set({ targets });
}

/**
 * Parte da tela que um passo do tour destaca. Mede a posição na janela quando o tour está
 * nesse passo (depois de trocar de aba, a tela pode ter rolado).
 */
export function TourTarget({
  id,
  style,
  trimBottom = 0,
  children,
}: {
  id: string;
  style?: StyleProp<ViewStyle>;
  /** Margem de baixo do último card, que não entra no destaque. */
  trimBottom?: number;
  children: ReactNode;
}) {
  const ref = useRef<View>(null);
  const { phase, step, nonce } = useTourState();
  const active = phase === 'running';

  const measure = useCallback(() => {
    ref.current?.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > trimBottom) setTarget(id, { x, y, width, height: height - trimBottom });
    });
  }, [id, trimBottom]);

  useEffect(() => {
    if (!active) return;
    // A aba acabou de aparecer: mede quando o layout assenta e continua medindo enquanto o tour está aberto.
    // Coisas que carregam depois (aviso de versão, cards, recordes) ou a troca de aba no aparelho podem mover
    // o alvo sem disparar onLayout dele; a medida só atualiza o destaque quando muda.
    const t = setTimeout(measure, 60);
    const i = setInterval(measure, 250);
    return () => {
      clearTimeout(t);
      clearInterval(i);
    };
  }, [active, step, nonce, measure]);

  useEffect(() => () => setTarget(id, null), [id]);

  return (
    <View ref={ref} collapsable={false} style={style} onLayout={active ? measure : undefined}>
      {children}
    </View>
  );
}
