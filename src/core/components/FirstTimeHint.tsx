import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { colors } from '../theme';
import { useTourBusy } from '../tour/tour';
import { themedStyles } from '../theme/themedStyles';

const KEY = (id: string) => `gryt.hint.${id}`;
// Lido do disco uma vez por dica enquanto o app está aberto.
const seenCache: Record<string, boolean> = {};

/**
 * Dica de primeira vez: aparece quando `ready` fica true e ainda não foi vista, e nunca mais volta.
 * Fica vista ao tocar nela, ao chamar dismiss() (ex.: tocou no alvo) ou ao sair da tela depois de aparecer.
 */
export function useFirstTimeHint(id: string, ready: boolean) {
  const [seen, setSeen] = useState<boolean | null>(seenCache[id] ?? null);
  const shown = useRef(false);

  useEffect(() => {
    if (seen !== null) return;
    AsyncStorage.getItem(KEY(id))
      .then((v) => {
        seenCache[id] = v === '1';
        setSeen(v === '1');
      })
      .catch(() => setSeen(true));
  }, [id, seen]);

  const dismiss = useCallback(() => {
    if (seenCache[id]) return;
    seenCache[id] = true;
    setSeen(true);
    AsyncStorage.setItem(KEY(id), '1').catch(() => {});
  }, [id]);

  // Enquanto a folha de boas-vindas ou o tour estão na tela, a dica espera.
  const tourBusy = useTourBusy();
  const show = seen === false && ready && !tourBusy;
  if (show) shown.current = true;

  useFocusEffect(
    useCallback(
      () => () => {
        if (shown.current) dismiss();
      },
      [dismiss],
    ),
  );

  return { show, dismiss };
}

type Props = {
  text: string;
  /** Seta em cima (dica abaixo do alvo) ou embaixo (dica acima do alvo). */
  arrow: 'up' | 'down';
  /** Distância da seta até a borda esquerda ou direita do balão. */
  arrowLeft?: number;
  arrowRight?: number;
  /** Posição absoluta do balão. */
  style: StyleProp<ViewStyle>;
  onPress: () => void;
};

// Balão verde da dica de primeira vez.
export function HintBubble({ text, arrow, arrowLeft, arrowRight, style, onPress }: Props) {
  const side = arrowRight !== undefined ? { right: arrowRight } : { left: arrowLeft ?? 20 };
  return (
    <Pressable onPress={onPress} style={[styles.bubble, style]}>
      <View style={[styles.arrow, arrow === 'up' ? { top: -6 } : { bottom: -6 }, side]} />
      <Text style={styles.text}>{text}</Text>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  bubble: {
    position: 'absolute',
    zIndex: 10,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    shadowColor: '#000',
    shadowOpacity: 0.6,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  arrow: {
    position: 'absolute',
    width: 14,
    height: 14,
    backgroundColor: colors.primary,
    transform: [{ rotate: '45deg' }],
  },
  text: { fontFamily: 'DMSans_500Medium', fontSize: 15, color: colors.onPrimary },
}));
