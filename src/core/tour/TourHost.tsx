import { useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, darkColors, headings, spacing, labelTag } from '../theme';
import { primaryButtonStyle, primaryButtonText } from '../components/PrimaryButton';
import { checkTour, endTour, finishTour, goToStep, startTour, tourScroll, useTourState } from './tour';
import { themedStyles } from '../theme/themedStyles';
import { BottomSheet } from '../components/BottomSheet';

export type TourStep = {
  /** id do TourTarget destacado. */
  target: string;
  text: string;
  /** Tela com rolagem (useTourScroll) onde o alvo pode estar fora da vista. */
  scroll?: string;
};

type Props = {
  steps: TourStep[];
  /** Leva o app até a tela do passo (troca de aba). */
  onShowStep: (index: number) => void;
  /** Depois do Concluir do último passo (não no Sair do tour). */
  onFinish?: () => void;
};

const PAD = 6; // folga do contorno em volta do alvo
const DIM = 'rgba(0,0,0,0.74)';
const RADIUS = 12; // canto dos cards: o escuro chega até a borda do card, com o canto arredondado
const CORNER_B = 16; // espessura do escuro desenhado nos cantos
const TAB_BAR = 49;

// Folha de boas-vindas e o tour por cima das abas (montado em src/navigation/RootTabs).
export default function TourHost({ steps, onShowStep, onFinish }: Props) {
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
      step={step}
      scroll={current?.scroll}
      rect={current ? targets[current.target] : undefined}
      text={current?.text ?? ''}
      index={step}
      total={steps.length}
      onNext={() => {
        if (step + 1 < steps.length) goToStep(step + 1);
        else {
          finishTour();
          onFinish?.();
        }
      }}
    />
  );
}

function WelcomeSheet({ steps }: { steps: number }) {
  const insets = useSafeAreaInsets();
  return (
    <BottomSheet visible onClose={endTour}>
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
    </BottomSheet>
  );
}

type SpotlightProps = {
  step: number;
  scroll?: string;
  rect: { x: number; y: number; width: number; height: number } | undefined;
  text: string;
  index: number;
  total: number;
  onNext: () => void;
};

function Spotlight({ step, scroll, rect: rawRect, text, index, total, onNext }: SpotlightProps) {
  const win = useWindowDimensions();
  // Os alvos medem com measureInWindow. No Android (edge-to-edge) a origem dessa medida não é o topo desta
  // camada nem a altura é a da janela: mede a própria camada do mesmo jeito e desenha relativo a ela.
  const rootRef = useRef<View>(null);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const measureBox = () =>
    rootRef.current?.measureInWindow((x, y, w, h) => {
      if (w > 0 && h > 0) setBox((b) => (b && b.x === x && b.y === y && b.w === w && b.h === h ? b : { x, y, w, h }));
    });
  useEffect(() => {
    const t = setTimeout(measureBox, 60);
    return () => clearTimeout(t);
  }, [step]);
  const W = box?.w ?? win.width;
  const H = box?.h ?? win.height;
  const rect = rawRect && box ? { ...rawRect, x: rawRect.x - box.x, y: rawRect.y - box.y } : box ? undefined : rawRect;
  const insets = useSafeAreaInsets();
  const [bubbleH, setBubbleH] = useState(0);
  const last = index + 1 === total;

  // Se o alvo não aparecer (tela ainda carregando, erro), o balão vem sozinho no pé da tela.
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    setGaveUp(false);
    const t = setTimeout(() => setGaveUp(true), 1500);
    return () => clearTimeout(t);
  }, [step]);

  // Alvo fora da vista (cards de relógio no Perfil, ou Perfil já rolado): rola uma vez para ele ficar logo abaixo do topo,
  // com espaço para o balão em cima.
  const scrolled = useRef(-1);
  useEffect(() => {
    if (!rect || !scroll || !bubbleH || scrolled.current === step) return;
    const visBottomNow = H - insets.bottom - TAB_BAR;
    const g = 12 + PAD;
    // Alvo visível: só rola se o balão não cabe nem embaixo nem em cima (Home com o aviso de versão nova).
    if (rect.y >= insets.top && rect.y + Math.min(rect.height, 200) <= visBottomNow - 8) {
      const below = rect.y + rect.height + g + bubbleH + 8 - visBottomNow;
      // Alvo que passa do pé da tela não leva balão em cima (o desenho manda o balão para o pé, por cima do alvo).
      const fitsAbove = rect.y + rect.height <= visBottomNow && rect.y - insets.top - g >= bubbleH + 8;
      if (below <= 0 || fitsAbove) return;
      // Sobe o alvo só o bastante para o balão caber embaixo, sem tirar o topo do alvo da tela.
      if (below > rect.y - insets.top) return;
      scrolled.current = step;
      // Folga de 4 pt: sem ela o arredondamento deixa o balão sem caber por pouco e ele cai no pé da tela, sem seta.
      tourScroll(scroll, below + 4);
      return;
    }
    scrolled.current = step;
    // Topo do alvo logo abaixo do balão.
    tourScroll(scroll, rect.y - (insets.top + bubbleH + 32));
  }, [rect, scroll, step, bubbleH]);

  // Toques fora do balão não fazem nada: o tour só anda pelos botões.
  const blocker = <View style={StyleSheet.absoluteFill} onStartShouldSetResponder={() => true} />;

  // Destaque limitado à parte visível (o alvo do Perfil pode passar da tela).
  const visBottom = H - insets.bottom - TAB_BAR;
  // Buraco no escuro = o próprio alvo (o escuro encosta no card, sem moldura do fundo da tela);
  // o contorno fica PAD para fora. Limitado à parte visível (o alvo do Perfil pode passar da tela).
  const hole = rect
    ? (() => {
        const x = Math.max(rect.x, 8);
        const y = Math.max(rect.y, insets.top);
        const w = Math.min(rect.x + rect.width, W - 8) - x;
        const h = Math.max(Math.min(rect.y + rect.height, visBottom) - y, 0);
        return { x, y, w, h };
      })()
    : null;
  // Alvo pequeno (botão "+" redondo): recorte em círculo; card: canto do card.
  const radius = hole ? (Math.max(hole.w, hole.h) <= 64 ? Math.min(hole.w, hole.h) / 2 : RADIUS) : RADIUS;

  // Balão embaixo do alvo se couber; senão em cima; senão por cima do alvo, no pé da tela.
  const gap = 12 + PAD; // do contorno, que fica PAD para fora do buraco
  let top = visBottom - bubbleH - spacing.lg;
  let arrow: 'up' | 'down' | null = null;
  if (hole && bubbleH) {
    if (visBottom - (hole.y + hole.h) - gap >= bubbleH + 8) {
      top = hole.y + hole.h + gap;
      arrow = 'up';
    } else if (rect && rect.y + rect.height <= visBottom && hole.y - insets.top - gap >= bubbleH + 8) {
      // Alvo que passa do pé da tela não leva balão em cima (cobriria o título): fica no pé, por cima do alvo.
      top = hole.y - gap - bubbleH;
      arrow = 'down';
    }
  }
  const bubbleLeft = spacing.screenHorizontal;
  const bubbleW = W - bubbleLeft * 2;
  const arrowX = hole ? Math.min(Math.max(hole.x + hole.w / 2 - bubbleLeft - 7, 20), bubbleW - 24) : 0;
  const showBubble = !!bubbleH && (!!hole || gaveUp);

  return (
    <View ref={rootRef} collapsable={false} style={StyleSheet.absoluteFill} onLayout={measureBox}>
      {blocker}
      {hole ? (
        <>
          {/* Escuro em volta do buraco: quatro faixas (borda gigante com canto não desenha no iOS). */}
          <View pointerEvents="none" style={[styles.dim, { left: 0, right: 0, top: 0, height: hole.y }]} />
          <View pointerEvents="none" style={[styles.dim, { left: 0, right: 0, top: hole.y + hole.h, bottom: 0 }]} />
          <View pointerEvents="none" style={[styles.dim, { left: 0, width: hole.x, top: hole.y, height: hole.h }]} />
          <View pointerEvents="none" style={[styles.dim, { left: hole.x + hole.w, right: 0, top: hole.y, height: hole.h }]} />
          {/* Cantos arredondados do buraco: escuro por fora de um quarto de círculo em cada canto. */}
          {(['tl', 'tr', 'bl', 'br'] as const).map((c) => (
            <View
              key={c}
              pointerEvents="none"
              style={{
                position: 'absolute',
                overflow: 'hidden',
                width: radius,
                height: radius,
                left: c[1] === 'l' ? hole.x : hole.x + hole.w - radius,
                top: c[0] === 't' ? hole.y : hole.y + hole.h - radius,
              }}
            >
              <View
                style={{
                  position: 'absolute',
                  width: 2 * (radius + CORNER_B),
                  height: 2 * (radius + CORNER_B),
                  borderRadius: radius + CORNER_B,
                  borderWidth: CORNER_B,
                  borderColor: DIM,
                  left: c[1] === 'l' ? -CORNER_B : -radius - CORNER_B,
                  top: c[0] === 't' ? -CORNER_B : -radius - CORNER_B,
                }}
              />
            </View>
          ))}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: hole.x - PAD,
              top: hole.y - PAD,
              width: hole.w + 2 * PAD,
              height: hole.h + 2 * PAD,
              borderRadius: radius + PAD,
              borderWidth: 2,
              // Sobre o escuro: verde neon nos dois temas.
              borderColor: darkColors.primary,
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

const styles = themedStyles(() => ({
  dim: { position: 'absolute', backgroundColor: DIM },
  label: { fontFamily: mono, fontSize: 12, letterSpacing: 3, color: colors.primaryText, ...labelTag },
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
  bubbleText: { fontFamily: 'DMSans_500Medium', fontSize: 16, lineHeight: 22, color: colors.onPrimary },
  bubbleRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  count: { fontFamily: mono, fontSize: 13, letterSpacing: 1, color: colors.onPrimary },
  skip: { marginLeft: 'auto', marginRight: spacing.lg },
  skipText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: 'rgba(0,0,0,0.6)' },
  next: { backgroundColor: colors.background, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 14 },
  nextText: { fontFamily: 'DMSans_500Medium', fontSize: 15, color: colors.primaryText },
}));
