import { useEffect, useRef } from 'react';
import { Animated, Pressable, Text } from 'react-native';
import { colors, spacing } from '../theme';
import { themedStyles } from '../theme/themedStyles';

const VISIBLE_MS = 5000;

export type ToastMessage = { text: string; action?: string; onAction?: () => void };

type Props = { toast: ToastMessage | null; bottom: number; onHide: () => void };

// Aviso curto com uma ação à direita (ex.: "Agendado em 2 dias · Ver"). Some sozinho.
export default function ActionToast({ toast, bottom, onHide }: Props) {
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!toast) return;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    const t = setTimeout(hide, VISIBLE_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast]);

  function hide() {
    Animated.timing(opacity, { toValue: 0, duration: 150, useNativeDriver: true }).start(() => onHide());
  }

  if (!toast) return null;

  return (
    <Animated.View style={[styles.toast, { bottom, opacity }]}>
      <Text style={styles.text}>{toast.text}</Text>
      {toast.action ? (
        <Pressable
          hitSlop={12}
          onPress={() => {
            onHide();
            toast.onAction?.();
          }}
        >
          <Text style={styles.action}>{toast.action}</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  toast: {
    position: 'absolute',
    left: spacing.screenHorizontal,
    right: spacing.screenHorizontal,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
  },
  text: { flex: 1, fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.text },
  action: { fontFamily: 'DMSans_500Medium', fontSize: 15, color: colors.primaryText },
}));
