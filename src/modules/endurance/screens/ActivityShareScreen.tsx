import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import Svg, { Defs, Pattern, Rect } from 'react-native-svg';
import { colors, spacing } from '../../../core/theme';
import { fetchActivity, type ActivityDetail } from '../data/activities';
import type { EnduranceStackParamList } from '../navigation/types';
import ShareCard, { availableLayouts, type ShareLayout } from '../share/ShareCard';

/** Largura de referência da imagem exportada (×3 no iPhone = 1080 px). */
const EXPORT_WIDTH = 360;
/** Altura máxima / largura de um layout (o Laps é o mais alto). */
const MAX_RATIO = 1.36;
const GAP = 12;
const CELL_PAD = 10;

// Mostra todos os layouts de uma vez; o escolhido é copiado ou compartilhado como PNG transparente.
export default function ActivityShareScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { id } = useRoute<RouteProp<EnduranceStackParamList, 'ActivityShare'>>().params;
  const [activity, setActivity] = useState<ActivityDetail | null>(null);
  const [selected, setSelected] = useState<ShareLayout | null>(null);
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [busy, setBusy] = useState<'share' | 'copy' | null>(null);
  const [copied, setCopied] = useState(false);
  const exportRef = useRef<View>(null);

  useEffect(() => {
    fetchActivity(id)
      .then(setActivity)
      .catch((e) => console.warn('fetchActivity falhou', e));
  }, [id]);

  const layouts = activity ? availableLayouts(activity) : [];
  const current = selected && layouts.includes(selected) ? selected : layouts[0];

  const rows = Math.ceil(layouts.length / 2);
  const cellW = (area.w - GAP) / 2;
  const cellH = Math.min(cellW * 1.45, (area.h - GAP * (rows - 1)) / Math.max(rows, 1));
  const cardW = Math.floor(Math.min(cellW - 2 * CELL_PAD, (cellH - 2 * CELL_PAD) / MAX_RATIO));

  const capture = (result: 'tmpfile' | 'base64') => captureRef(exportRef, { format: 'png', quality: 1, result });

  const share = async () => {
    setBusy('share');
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
      {activity && current && (
        <View style={styles.exportHost} pointerEvents="none">
          <ShareCard ref={exportRef} activity={activity} layout={current} width={EXPORT_WIDTH} />
        </View>
      )}

      <View
        style={[styles.container, { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.md }]}
      >
        <Pressable onPress={() => navigation.goBack()} hitSlop={16} style={styles.close} accessibilityLabel="Fechar">
          <Ionicons name="close" size={28} color={colors.text} />
        </Pressable>

        <View
          style={styles.area}
          onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        >
          {!activity || !area.w ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <View style={styles.grid}>
              {layouts.map((k) => {
                const on = k === current;
                return (
                  <Pressable
                    key={k}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setSelected(k);
                    }}
                    style={[styles.cell, { width: cellW, height: cellH }, on && styles.cellOn]}
                  >
                    <View style={styles.preview}>
                      <Checker />
                      <ShareCard activity={activity} layout={k} width={cardW} />
                    </View>
                    {on && (
                      <View style={styles.check}>
                        <Ionicons name="checkmark" size={15} color={colors.background} />
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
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
              <ActivityIndicator color={colors.text} />
            ) : (
              <Ionicons
                name={copied ? 'checkmark' : 'copy-outline'}
                size={22}
                color={copied ? colors.primary : colors.text}
              />
            )}
          </Pressable>
          <Pressable
            onPress={share}
            disabled={!current || !!busy}
            style={({ pressed }) => [styles.share, pressed && styles.pressed]}
          >
            {busy === 'share' ? (
              <ActivityIndicator color={colors.background} />
            ) : (
              <>
                <Ionicons name="share-outline" size={20} color={colors.background} />
                <Text style={styles.shareText}>COMPARTILHAR</Text>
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
          <Rect width={12} height={12} fill="#161616" />
          <Rect width={6} height={6} fill="#222" />
          <Rect x={6} y={6} width={6} height={6} fill="#222" />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#chk)" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  exportHost: { position: 'absolute', top: 0, left: 0 },
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  close: { alignSelf: 'flex-start', paddingVertical: spacing.xs, marginBottom: spacing.md },
  area: { flex: 1, justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: GAP },
  cell: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellOn: { borderWidth: 2, borderColor: colors.primary },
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
    width: 56,
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  share: {
    flex: 1,
    height: 56,
    borderRadius: 12,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  shareText: { fontFamily: 'DMMono_500Medium', fontSize: 15, letterSpacing: 2, color: colors.background },
  pressed: { opacity: 0.7 },
});
