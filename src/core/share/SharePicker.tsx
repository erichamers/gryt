import { useEffect, useRef, useState, type ReactNode } from 'react';
import { track } from '../analytics';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Spinner } from '../components/Spinner';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import Svg, { Defs, Pattern, Rect } from 'react-native-svg';
import { colors, isLight, spacing } from '../theme';
import { BackButton } from '../components/BackButton';
import { PRIMARY_BUTTON_HEIGHT } from '../components/PrimaryButton';
import { themedStyles } from '../theme/themedStyles';

/** Largura de referência da imagem exportada (×3 no iPhone = 1080 px). */
const EXPORT_WIDTH = 360;
const GAP = 12;
const CELL_PAD = 10;

type Props<K extends string> = {
  /** Layouts disponíveis; vazio enquanto carrega. */
  layouts: K[];
  /** Altura máxima / largura entre os layouts (para caber na grade). */
  maxRatio: number;
  /** Desenha o layout na largura pedida (360 é a referência). */
  render: (layout: K, width: number) => ReactNode;
};

// Tela de compartilhar (corrida e força): mostra todos os layouts de uma vez; o escolhido é copiado ou
// compartilhado como PNG transparente.
export default function SharePicker<K extends string>({ layouts, maxRatio, render }: Props<K>) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [selected, setSelected] = useState<K | null>(null);
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [busy, setBusy] = useState<'share' | 'copy' | null>(null);
  const [copied, setCopied] = useState(false);
  const exportRef = useRef<View>(null);

  const current = selected && layouts.includes(selected) ? selected : layouts[0];

  const rows = Math.ceil(layouts.length / 2);
  const cellW = (area.w - GAP) / 2;
  // Cabendo tudo, a grade ocupa a área; com muitos layouts as células ficam num tamanho bom e a grade rola.
  const fitH = (area.h - GAP * (rows - 1)) / Math.max(rows, 1);
  const scrolls = fitH < cellW * 1.2;
  const cellH = scrolls ? cellW * 1.3 : Math.min(cellW * 1.45, fitH);
  const cardW = Math.floor(Math.min(cellW - 2 * CELL_PAD, (cellH - 2 * CELL_PAD) / maxRatio));

  const capture = (result: 'tmpfile' | 'base64') => captureRef(exportRef, { format: 'png', quality: 1, result });

  useEffect(() => {
    track('share_open');
  }, []);

  const share = async () => {
    setBusy('share');
    track('share_tap', { layout: current ?? null, action: 'share' });
    try {
      const uri = await capture('tmpfile');
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
    } catch (e) {
      console.warn('compartilhar falhou', e);
    } finally {
      setBusy(null);
    }
  };

  const copy = async () => {
    setBusy('copy');
    track('share_tap', { layout: current ?? null, action: 'copy' });
    try {
      await Clipboard.setImageAsync(await capture('base64'));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch (e) {
      console.warn('copiar falhou', e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.root}>
      {/* Versão em tamanho cheio do layout escolhido, só para exportar; fica coberta pela tela. */}
      {current && (
        <View style={styles.exportHost} pointerEvents="none">
          <View ref={exportRef} collapsable={false}>
            {render(current, EXPORT_WIDTH)}
          </View>
        </View>
      )}

      <View
        style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.md }]}
      >
        <View style={styles.close}>
          <BackButton onPress={() => navigation.goBack()} />
        </View>

        <View
          style={styles.area}
          onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        >
          {!layouts.length || !area.w ? (
            <Spinner color={colors.primaryText} />
          ) : (
            <ScrollView
              scrollEnabled={scrolls}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scroll}
            >
              <View style={styles.grid}>
              {layouts.map((k) => {
                const on = k === current;
                return (
                  <Pressable
                    key={k}
                    onPress={() => {
                      Haptics.selectionAsync();
                      if (k !== current) track('share_layout', { layout: k });
                      setSelected(k);
                    }}
                    style={[styles.cell, { width: cellW, height: cellH }, on && styles.cellOn]}
                  >
                    <View style={styles.preview}>
                      <Checker />
                      {render(k, cardW)}
                    </View>
                    {on && (
                      <View style={styles.check}>
                        <Ionicons name="checkmark" size={15} color={colors.onPrimary} />
                      </View>
                    )}
                  </Pressable>
                );
              })}
              </View>
            </ScrollView>
          )}
        </View>

        <View style={styles.actions}>
          <Pressable
            onPress={copy}
            disabled={!current || !!busy}
            style={({ pressed }) => [styles.copy, pressed && styles.pressed]}
            accessibilityLabel="Copiar imagem"
          >
            {busy === 'copy' ? (
              <Spinner color={colors.text} />
            ) : (
              <Ionicons
                name={copied ? 'checkmark' : 'copy-outline'}
                size={22}
                color={copied ? colors.primaryText : colors.text}
              />
            )}
          </Pressable>
          <Pressable
            onPress={share}
            disabled={!current || !!busy}
            style={({ pressed }) => [styles.share, pressed && styles.pressed]}
          >
            {busy === 'share' ? (
              <Spinner onFill color={colors.onPrimary} />
            ) : (
              <>
                <Ionicons name="share-outline" size={20} color={colors.onPrimary} />
                <Text style={styles.shareText}>Compartilhar</Text>
              </>
            )}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/** Xadrez atrás das prévias, para indicar o fundo transparente. */
function Checker() {
  return (
    <Svg style={StyleSheet.absoluteFill}>
      <Defs>
        <Pattern id="chk" width={12} height={12} patternUnits="userSpaceOnUse">
          <Rect width={12} height={12} fill={isLight() ? '#D9D9D9' : '#161616'} />
          <Rect width={6} height={6} fill={isLight() ? '#C4C4C4' : '#222'} />
          <Rect x={6} y={6} width={6} height={6} fill={isLight() ? '#C4C4C4' : '#222'} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#chk)" />
    </Svg>
  );
}

const styles = themedStyles(() => ({
  root: { flex: 1, backgroundColor: colors.background },
  exportHost: { position: 'absolute', top: 0, left: 0 },
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  close: { marginBottom: spacing.md },
  area: { flex: 1, justifyContent: 'center' },
  scroll: { flexGrow: 1, justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: GAP },
  cell: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellOn: { borderWidth: 2, borderColor: colors.primaryBorder },
  preview: { borderRadius: 6, overflow: 'hidden' },
  check: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xl },
  copy: {
    width: PRIMARY_BUTTON_HEIGHT,
    height: PRIMARY_BUTTON_HEIGHT,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  share: {
    flex: 1,
    height: PRIMARY_BUTTON_HEIGHT,
    borderRadius: 14,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  shareText: { fontFamily: 'DMSans_500Medium', fontSize: 17, color: colors.onPrimary },
  pressed: { opacity: 0.7 },
}));
