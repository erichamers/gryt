import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../../../core/theme';

const RPE_LABELS: Record<number, string> = {
  1: 'Muito leve',
  2: 'Leve',
  3: 'Moderado',
  4: 'Um pouco difícil',
  5: 'Difícil',
  6: 'Difícil+',
  7: 'Muito difícil',
  8: 'Muito difícil+',
  9: 'Máximo quase',
  10: 'Máximo absoluto',
};

type Props = {
  visible: boolean;
  initial: number | null;
  action: string;
  onSave: (rpe: number) => void;
  /** Sem nota (só no Finalizar). */
  onSkip?: () => void;
  onClose: () => void;
};

// Esforço da sessão (RPE 1–10). Folha de baixo no padrão do app: alça, fundo fecha, ação verde larga.
export default function RpeSheet({ visible, initial, action, onSave, onSkip, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [rpe, setRpe] = useState(initial ?? 5);
  useEffect(() => {
    if (visible) setRpe(initial ?? 5);
  }, [visible, initial]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.fill}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.handle} />
          <Text style={styles.label}>COMO FOI O TREINO?</Text>
          <Text style={styles.value}>{rpe}</Text>
          <Text style={styles.word}>{RPE_LABELS[rpe]}</Text>
          <Slider
            style={styles.slider}
            minimumValue={1}
            maximumValue={10}
            step={1}
            value={rpe}
            onValueChange={(v) => setRpe(Math.round(v))}
            minimumTrackTintColor={colors.primary}
            maximumTrackTintColor={colors.border}
            thumbTintColor={colors.primary}
          />
          <View style={styles.ends}>
            <Text style={styles.end}>LEVE</Text>
            <Text style={styles.end}>MÁXIMO</Text>
          </View>
          <Pressable style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]} onPress={() => onSave(rpe)}>
            <Text style={styles.btnText}>{action}</Text>
          </Pressable>
          {onSkip ? (
            <Pressable style={styles.skip} onPress={onSkip} hitSlop={8}>
              <Text style={styles.skipText}>Pular</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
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
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  label: { fontFamily: mono, fontSize: 12, letterSpacing: 3, color: colors.primary },
  value: { fontFamily: mono, fontSize: 64, color: colors.primary, textAlign: 'center', marginTop: spacing.md },
  word: { fontFamily: 'DMSans_400Regular', fontSize: 16, color: colors.textMuted, textAlign: 'center' },
  slider: { width: '100%', height: 40, marginTop: spacing.lg },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.xl },
  end: { fontFamily: mono, fontSize: 11, letterSpacing: 2, color: colors.textSubtle },
  btn: { backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  btnText: { fontFamily: 'DMSans_500Medium', fontSize: 17, color: colors.background },
  skip: { alignItems: 'center', paddingVertical: spacing.lg },
  skipText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.textSubtle },
});
