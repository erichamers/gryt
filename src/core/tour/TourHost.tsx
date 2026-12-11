import { useEffect, useState } from 'react';
import { BackHandler, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, spacing } from '../theme';
import { primaryButtonStyle, primaryButtonText } from '../components/PrimaryButton';
import { checkTour, endTour, goToStep, startTour, useTourState } from './tour';

export type TourStep = {
  /** id do TourTarget destacado. */
  target: string;
  text: string;
};

type Props = {
  steps: TourStep[];
  /** Leva o app até a tela do passo (troca de aba). */
  onShowStep: (index: number) => void;
};

const PAD = 6; // folga do destaque em volta do alvo
const DIM = 'rgba(0,0,0,0.74)';
const RING = 2000; // borda enorme que escurece tudo em volta do buraco
const RADIUS = 14;
const TAB_BAR = 49;

// Folha de boas-vindas e o tour por cima das abas (montado em src/navigation/RootTabs).
export default function TourHost({ steps, onShowStep }: Props) {
  const { phase, step, targets } = useTourState();

  useEffect(() => {
    checkTour();
  }, []);

  useEffect(() => {
    if (phase === 'running') onShowStep(step);
  }, [phase, step]);

  // Voltar do Android sai do tour.
  useEffect(() => {
    if (phase !== 'running') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      endTour();
      return true;
    });
    return () => sub.remove();
  }, [phase]);

  if (phase === 'welcome') return <WelcomeSheet steps={steps.length} />;
  if (phase !== 'running') return null;
  const current = steps[step];
  return (
    <Spotlight
      key={step}
      rect={current ? targets[current.target] : undefined}
      text={current?.text ?? ''}
      index={step}
      total={steps.length}
      onNext={() => (step + 1 < steps.length ? goToStep(step + 1) : endTour())}
    />
  );
}

function WelcomeSheet({ steps }: { steps: number }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={endTour}>
      <View style={styles.fill}>
        <Pressable style={styles.backdrop} onPress={endTour} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.handle} />
          <Text style={styles.label}>TOUR · {steps} PASSOS</Text>
          <Text style={styles.title}>BEM-VINDO AO GRYT</Text>
          <Text style={styles.welcomeText}>
            Monte seus treinos, agende no calendário, mande para o relógio e veja o resultado aqui.
          </Text>
          <Pressable
            style={({ pressed }) => [primaryButtonStyle, { marginTop: spacing.xl }, pressed && { opacity: 0.7 }]}
            onPress={startTour}
          >
            <Text style={primaryButtonText}>Fazer o tour</Text>
          </Pressable>
          <Pressable onPress={endTour} hitSlop={8} style={({ pressed }) => [styles.notNow, pressed && { opacity: 0.7 }]}>
            <Text style={styles.notNowText}>Agora não</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

type SpotlightProps = {
  rect: { x: number; y: number; width: number; height: number } | undefined;
  text: string;
  index: number;
  total: number;
  onNext: () => void;
};

function Spotlight({ rect, text, index, total, onNext }: SpotlightProps) {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [bubbleH, setBubbleH] = useState(0);
  const last = index + 1 === total;

  // Se o alvo não aparecer (tela ainda carregando, erro), o balão vem sozinho no pé da tela.
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGaveUp(true), 1500);
    return () => clearTimeout(t);
  }, []);

  // Toques fora do balão não fazem nada: o tour só anda pelos botões.
  const blocker = <View style={StyleSheet.absoluteFill} onStartShouldSetResponder={() => true} />;

  // Destaque limitado à parte visível (o alvo do Perfil pode passar da tela).
  const visBottom = H - insets.bottom - TAB_BAR;
  const hole = rect
    ? (() => {
        const x = Math.max(rect.x - PAD, 8);
        const y = Math.max(rect.y - PAD, insets.top);
        const w = Math.min(rect.x + rect.width + PAD, W - 8) - x;
        const h = Math.max(Math.min(rect.y + rect.height + PAD, visBottom) - y, 0);
        return { x, y, w, h };
      })()
    : null;

  // Balão embaixo do alvo se couber; senão em cima; senão por cima do alvo, no pé da tela.
  const gap = 12;
  let top = visBottom - bubbleH - spacing.lg;
  let arrow: 'up' | 'down' | null = null;
  if (hole && bubbleH) {
    if (H - insets.bottom - (hole.y + hole.h) - gap >= bubbleH + 8) {
      top = hole.y + hole.h + gap;
      arrow = 'up';
    } else if (hole.y - insets.top - gap >= bubbleH + 8) {
      top = hole.y - gap - bubbleH;
      arrow = 'down';
    }
  }
  const bubbleLeft = spacing.screenHorizontal;
  const bubbleW = W - bubbleLeft * 2;
  const arrowX = hole ? Math.min(Math.max(hole.x + hole.w / 2 - bubbleLeft - 7, 20), bubbleW - 34) : 0;
  const showBubble = !!bubbleH && (!!hole || gaveUp);

  return (
    <View style={StyleSheet.absoluteFill}>
      {blocker}
      {hole ? (
        <>
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: hole.x - RING,
              top: hole.y - RING,
              width: hole.w + RING * 2,
              height: hole.h + RING * 2,
              borderWidth: RING,
              borderRadius: RING + RADIUS,
              borderColor: DIM,
            }}
          />
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: hole.x,
              top: hole.y,
              width: hole.w,
              height: hole.h,
              borderRadius: RADIUS,
              borderWidth: 2,
              borderColor: colors.primary,
            }}
          />
        </>
      ) : (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: DIM }]} />
      )}
      <View
        style={[styles.bubble, { left: bubbleLeft, width: bubbleW, top }, !showBubble && { opacity: 0 }]}
        onLayout={(e) => setBubbleH(e.nativeEvent.layout.height)}
      >
        {arrow ? <View style={[styles.arrow, arrow === 'up' ? { top: -6 } : { bottom: -6 }, { left: arrowX }]} /> : null}
        <Text style={styles.bubbleText}>{text}</Text>
        <View style={styles.bubbleRow}>
          <Text style={styles.count}>
            {index + 1}/{total}
          </Text>
          {!last ? (
            <Pressable onPress={endTour} hitSlop={8} style={({ pressed }) => [styles.skip, pressed && { opacity: 0.7 }]}>
              <Text style={styles.skipText}>Sair do tour</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={onNext} hitSlop={6} style={({ pressed }) => [styles.next, last && { marginLeft: 'auto' }, pressed && { opacity: 0.7 }]}>
            <Text style={styles.nextText}>{last ? 'Concluir' : 'Próximo'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const mono = 'DMMono_400Regular';

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.screenHorizontal,
    paddingTop: spacing.md,
  },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, alignSelf: 'center', marginBottom: spacing.lg },
  label: { fontFamily: mono, fontSize: 12, letterSpacing: 3, color: colors.primary },
  title: { ...headings.screenTitle, marginTop: spacing.xs },
  welcomeText: { fontFamily: 'DMSans_300Light', fontSize: 16, lineHeight: 23, color: colors.textMuted, marginTop: spacing.sm },
  notNow: { alignSelf: 'center', paddingVertical: spacing.md, marginTop: spacing.sm },
  notNowText: { fontFamily: 'DMSans_400Regular', fontSize: 16, color: colors.textMuted },
  bubble: {
    position: 'absolute',
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingTop: 14,
    paddingBottom: 12,
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOpacity: 0.6,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  arrow: { position: 'absolute', width: 14, height: 14, backgroundColor: colors.primary, transform: [{ rotate: '45deg' }] },
  bubbleText: { fontFamily: 'DMSans_500Medium', fontSize: 16, lineHeight: 22, color: colors.background },
  bubbleRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  count: { fontFamily: mono, fontSize: 13, letterSpacing: 1, color: colors.background },
  skip: { marginLeft: 'auto', marginRight: spacing.lg },
  skipText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: 'rgba(0,0,0,0.6)' },
  next: { backgroundColor: colors.background, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 14 },
  nextText: { fontFamily: 'DMSans_500Medium', fontSize: 15, color: colors.primary },
});
