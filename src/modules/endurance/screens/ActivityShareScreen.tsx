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
import ShareCard, { SHARE_LAYOUTS, type ShareLayout } from '../share/ShareCard';

// Gera a imagem de uma corrida em alguns layouts e abre o compartilhamento do sistema.
export default function ActivityShareScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { id } = useRoute<RouteProp<EnduranceStackParamList, 'ActivityShare'>>().params;
  const [activity, setActivity] = useState<ActivityDetail | null>(null);
  const [layout, setLayout] = useState<ShareLayout>('map');
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [busy, setBusy] = useState<'share' | 'copy' | null>(null);
  const [copied, setCopied] = useState(false);
  const cardRef = useRef<View>(null);

  useEffect(() => {
    fetchActivity(id).then(setActivity).catch((e) => console.warn('fetchActivity falhou', e));
  }, [id]);

  const hasRoute = (activity?.route.length ?? 0) >= 2;
  const layouts = SHARE_LAYOUTS.filter((l) => hasRoute || (l.key !== 'map' && l.key !== 'route'));
  const current = layouts.find((l) => l.key === layout) ?? layouts[0];
  const cardWidth = Math.floor(Math.min(area.w, area.h / 1.25));

  const capture = (result: 'tmpfile' | 'base64') => captureRef(cardRef, { format: 'png', quality: 1, result });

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
    <View style={[styles.container, { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.md }]}>
      <Pressable onPress={() => navigation.goBack()} hitSlop={16} style={styles.close} accessibilityLabel="Fechar">
        <Ionicons name="close" size={28} color={colors.text} />
      </Pressable>

      <View style={styles.area} onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {!activity || !cardWidth ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <View style={styles.preview}>
            {current.transparent && <Checker />}
            <ShareCard ref={cardRef} activity={activity} layout={current.key} width={cardWidth} />
          </View>
        )}
      </View>

      <View style={styles.chips}>
        {layouts.map((l) => {
          const active = l.key === current.key;
          return (
            <Pressable
              key={l.key}
              onPress={() => {
                Haptics.selectionAsync();
                setLayout(l.key);
              }}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{l.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={copy}
          disabled={!activity || !!busy}
          style={({ pressed }) => [styles.copy, pressed && styles.pressed]}
          accessibilityLabel="Copiar imagem"
        >
          {busy === 'copy' ? (
            <ActivityIndicator color={colors.text} />
          ) : (
            <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={22} color={copied ? colors.primary : colors.text} />
          )}
        </Pressable>
        <Pressable
          onPress={share}
          disabled={!activity || !!busy}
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
  );
}

/** Xadrez atrás dos layouts transparentes. */
function Checker() {
  return (
    <Svg style={StyleSheet.absoluteFill}>
      <Defs>
        <Pattern id="chk" width={16} height={16} patternUnits="userSpaceOnUse">
          <Rect width={16} height={16} fill="#161616" />
          <Rect width={8} height={8} fill="#222" />
          <Rect x={8} y={8} width={8} height={8} fill="#222" />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#chk)" />
    </Svg>
  );
}

const mono = 'DMMono_400Regular';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  close: { alignSelf: 'flex-start', paddingVertical: spacing.xs, marginBottom: spacing.sm },
  area: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  preview: { borderRadius: 12, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  chips: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.xl },
  chip: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primaryDim },
  chipText: { fontFamily: mono, fontSize: 12, letterSpacing: 1.5, color: colors.textMuted },
  chipTextActive: { color: colors.primary },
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
