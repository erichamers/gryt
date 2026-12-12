import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, Text } from 'react-native';
import { colors, spacing } from '../../../core/theme';
import { onUndoToast, type UndoToast } from '../data/activityEvents';
import { themedStyles } from '../../../core/theme/themedStyles';

const VISIBLE_MS = 5000;

// Aviso "Corrida excluída · Desfazer", acima da barra de abas. Montado uma vez no app (src/navigation).
export default function UndoToastHost({ bottom = 90 }: { bottom?: number }) {
  const [toast, setToast] = useState<UndoToast | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () =>
      onUndoToast((t) => {
        if (timer.current) clearTimeout(timer.current);
        setToast(t);
        if (!t) return;
        opacity.setValue(0);
        Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
        timer.current = setTimeout(() => hide(), VISIBLE_MS);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  function hide() {
    Animated.timing(opacity, { toValue: 0, duration: 150, useNativeDriver: true }).start(() => setToast(null));
  }

  if (!toast) return null;

  return (
    <Animated.View style={[styles.toast, { bottom, opacity }]}>
      <Text style={styles.text}>{toast.text}</Text>
      <Pressable
        hitSlop={12}
        onPress={async () => {
          if (timer.current) clearTimeout(timer.current);
          hide();
          await toast.onUndo();
        }}
      >
        <Text style={styles.undo}>Desfazer</Text>
      </Pressable>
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
  undo: { fontFamily: 'DMSans_500Medium', fontSize: 15, color: colors.primaryText },
}));
