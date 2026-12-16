import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView, type GestureType } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  scrollTo,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type AnimatedRef,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../theme';
import { themedStyles } from '../theme/themedStyles';

// Folha de baixo (bottom sheet) de todo o app: alça no topo, fundo escuro que fecha ao tocar,
// fecha ao deslizar para baixo e com o voltar do Android. Conteúdo que rola usa SheetScrollView,
// que só deixa a folha descer quando a lista está no topo.

type Ctx = {
  translateY: SharedValue<number>;
  scrollY: SharedValue<number>;
  scrollRef: AnimatedRef<Animated.ScrollView>;
  hasScroll: SharedValue<boolean>;
  makePan: (scroll?: GestureType) => GestureType;
};

const SheetContext = createContext<Ctx | null>(null);

const OPEN_MS = 280;
const CLOSE_MS = 220;

export function BottomSheet({
  visible,
  onClose,
  children,
  style,
  bare,
  avoidKeyboard,
  dragOnlyFromTop,
  clearBackdrop,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Estilo extra da folha (ex.: paddingBottom quando o teclado está aberto). */
  style?: StyleProp<ViewStyle>;
  /** Sem fundo, alça e margens padrão (ex.: painel de rodinhas, que imita o teclado). */
  bare?: boolean;
  /** Folha com campo de texto: sobe com o teclado e nunca passa da área segura do topo. */
  avoidKeyboard?: boolean;
  /** Só arrasta pelo topo (SheetDragArea), para conteúdo que já usa o gesto vertical (rodinhas). */
  dragOnlyFromTop?: boolean;
  /** Fundo sem escurecer (painel que imita o teclado). Tocar fora continua fechando. */
  clearBackdrop?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { height: windowH } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const translateY = useSharedValue(windowH);
  const sheetH = useSharedValue(windowH);
  const scrollY = useSharedValue(0);
  const hasScroll = useSharedValue(false);
  const anchor = useSharedValue(0);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const closedByUser = useRef(false);

  const springBack = useCallback(() => {
    translateY.value = withSpring(0, { damping: 30, stiffness: 300 });
  }, [translateY]);

  // Folha já desceu (toque fora, deslizar, voltar): avisa a tela. Se a tela não fechar
  // (ex.: confirmação), a folha volta.
  const finishUserClose = useCallback(() => {
    closedByUser.current = true;
    onCloseRef.current();
    setTimeout(() => {
      if (visibleRef.current && closedByUser.current) {
        closedByUser.current = false;
        springBack();
      }
    }, 60);
  }, [springBack]);

  const dismiss = useCallback(() => {
    translateY.value = withTiming(sheetH.value + 40, { duration: CLOSE_MS, easing: Easing.in(Easing.quad) }, (done) => {
      if (done) runOnJS(finishUserClose)();
    });
  }, [translateY, sheetH, finishUserClose]);

  useEffect(() => {
    if (visible) {
      closedByUser.current = false;
      scrollY.value = 0;
      translateY.value = windowH;
      setMounted(true);
      translateY.value = withTiming(0, { duration: OPEN_MS, easing: Easing.out(Easing.cubic) });
    } else if (mounted) {
      if (closedByUser.current) {
        closedByUser.current = false;
        setMounted(false);
      } else {
        translateY.value = withTiming(sheetH.value + 40, { duration: CLOSE_MS, easing: Easing.in(Easing.quad) }, (done) => {
          if (done) runOnJS(setMounted)(false);
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const makePan = useCallback(
    (scroll?: GestureType) => {
      let pan = Gesture.Pan()
        .activeOffsetY(10)
        .failOffsetX([-14, 14])
        .onBegin(() => {
          anchor.value = 0;
        })
        .onUpdate((e) => {
          // Lista rolada: primeiro ela volta ao topo, depois a folha desce.
          if (hasScroll.value && scrollY.value > 0.5 && translateY.value <= 0) {
            anchor.value = e.translationY;
            return;
          }
          const next = Math.max(0, e.translationY - anchor.value);
          translateY.value = next;
          if (hasScroll.value && next > 0) scrollTo(scrollRef, 0, 0, false);
        })
        .onEnd((e) => {
          const t = translateY.value;
          if (t > Math.min(sheetH.value * 0.25, 160) || (t > 20 && e.velocityY > 700)) {
            runOnJS(dismiss)();
          } else {
            translateY.value = withSpring(0, { damping: 30, stiffness: 300 });
          }
        });
      if (scroll) pan = pan.simultaneousWithExternalGesture(scroll);
      return pan;
    },
    [anchor, hasScroll, scrollY, translateY, scrollRef, sheetH, dismiss],
  );

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateY.value, [0, Math.max(sheetH.value, 1)], [1, 0], 'clamp'),
  }));

  const androidKeyboard = useAndroidKeyboardHeight(avoidKeyboard && mounted);

  if (!mounted) return null;

  const ctx: Ctx = { translateY, scrollY, scrollRef, hasScroll, makePan };

  const sheet = (
    <Animated.View
      onLayout={(e) => {
        sheetH.value = e.nativeEvent.layout.height;
      }}
      style={[
        !bare && styles.sheet,
        !bare && { paddingBottom: insets.bottom + spacing.lg },
        style,
        sheetStyle,
      ]}
    >
      {!bare && <View style={styles.handle} />}
      {children}
    </Animated.View>
  );

  const body = (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, !clearBackdrop && styles.backdrop, backdropStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} />
      </Animated.View>
      {dragOnlyFromTop ? sheet : <SheetGesture>{sheet}</SheetGesture>}
    </>
  );

  return (
    <Modal visible transparent animationType="none" onRequestClose={dismiss}>
      <SheetContext.Provider value={ctx}>
        <GestureHandlerRootView style={styles.fill}>
          {avoidKeyboard ? (
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              // Android (edge-to-edge): a janela não encolhe com o teclado dentro do Modal; sobe a folha à mão.
              style={[styles.fill, { paddingTop: insets.top + spacing.md, paddingBottom: androidKeyboard ? androidKeyboard + insets.bottom : 0 }]}
            >
              {body}
            </KeyboardAvoidingView>
          ) : (
            <View style={styles.fill}>{body}</View>
          )}
        </GestureHandlerRootView>
      </SheetContext.Provider>
    </Modal>
  );
}

/** Altura do teclado no Android, sem a barra de navegação (0 no iOS, onde o KeyboardAvoidingView resolve). */
function useAndroidKeyboardHeight(active: boolean | undefined): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'android' || !active) {
      setHeight(0);
      return;
    }
    const show = Keyboard.addListener('keyboardDidShow', (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [active]);
  return height;
}

/** Arrasta a folha a partir deste trecho (com dragOnlyFromTop). */
export function SheetDragArea({ children }: { children: ReactNode }) {
  return <SheetGesture>{children}</SheetGesture>;
}

function SheetGesture({ children }: { children: ReactNode }) {
  const ctx = useContext(SheetContext)!;
  const [native] = useState(() => Gesture.Native());
  // Com SheetScrollView dentro, o arrasto da folha roda junto com a rolagem da lista.
  const [pan] = useState(() => ctx.makePan(native));
  return (
    <SheetNativeContext.Provider value={native}>
      <GestureDetector gesture={pan}>{children}</GestureDetector>
    </SheetNativeContext.Provider>
  );
}

const SheetNativeContext = createContext<GestureType | null>(null);

/** ScrollView de dentro da folha: a folha só desce quando a lista está no topo. */
export function SheetScrollView(props: ScrollViewProps) {
  const ctx = useContext(SheetContext)!;
  const native = useContext(SheetNativeContext);
  useEffect(() => {
    ctx.hasScroll.value = true;
    return () => {
      ctx.hasScroll.value = false;
    };
  }, [ctx.hasScroll]);
  const onScroll = useAnimatedScrollHandler((e) => {
    ctx.scrollY.value = e.contentOffset.y;
  });
  const scroll = (
    <Animated.ScrollView
      {...props}
      ref={ctx.scrollRef}
      onScroll={onScroll}
      scrollEventThrottle={16}
      bounces={false}
      overScrollMode="never"
    />
  );
  return native ? <GestureDetector gesture={native}>{scroll}</GestureDetector> : scroll;
}

const styles = themedStyles(() => ({
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.screenHorizontal,
    paddingTop: spacing.md,
    maxHeight: '85%',
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
}));
