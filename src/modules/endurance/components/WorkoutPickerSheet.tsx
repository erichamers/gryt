import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, spacing, labelTag } from '../../../core/theme';
import type { DaysSlot } from '../../../core/moduleSlots';
import type { StudentRef } from '../../../core/coach';
import { fetchWorkouts } from '../data/workouts';
import type { Context, Workout } from '../domain/workout';
import WorkoutCard from './WorkoutCard';
import { themedStyles } from '../../../core/theme/themedStyles';

type Props = {
  visible: boolean;
  title: string;
  ctx: Context;
  onPick: (w: Workout) => void;
  onNew: () => void;
  onClose: () => void;
  /** Outro módulo (força): segmento Corrida | Força com a lista dele para o dia. */
  other?: { slot: DaysSlot; day: string; onPicked: () => void; onNew: () => void; student?: StudentRef };
};

// Folha para escolher um treino da biblioteca e agendar no dia.
export default function WorkoutPickerSheet({ visible, title, ctx, onPick, onNew, onClose, other }: Props) {
  const insets = useSafeAreaInsets();
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [showOther, setShowOther] = useState(false);
  // Larguras medidas: flex:1 deixava os segmentos desiguais.
  const [segWidth, setSegWidth] = useState(0);
  const onOther = !!other && showOther;

  useEffect(() => {
    if (!visible) return;
    fetchWorkouts()
      .then((w) => {
        setWorkouts(w);
        setFailed(false);
      })
      .catch((e) => {
        console.warn('fetchWorkouts falhou', e);
        setFailed(true);
        setWorkouts((prev) => prev ?? []);
      });
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.fill}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Pressable onPress={onOther ? other!.onNew : onNew} hitSlop={10}>
              <Text style={styles.new}>+ Novo treino</Text>
            </Pressable>
          </View>
          {other ? (
            <View style={styles.seg} onLayout={(e) => setSegWidth(e.nativeEvent.layout.width)}>
              {[false, true].map((o) => (
                <Pressable
                  key={String(o)}
                  style={[styles.segItem, { width: segWidth / 2 }, showOther === o && styles.segOn]}
                  onPress={() => setShowOther(o)}
                >
                  <Text numberOfLines={1} style={[styles.segText, showOther === o && styles.segTextOn]}>
                    {o ? other.slot.label : 'Corrida'}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <ScrollView showsVerticalScrollIndicator={false}>
            {onOther ? (
              <other.slot.PickerList day={other!.day} onPicked={other!.onPicked} student={other!.student} />
            ) : workouts === null ? (
              <ActivityIndicator color={colors.primaryText} style={{ marginVertical: spacing.xxxl }} />
            ) : workouts.length === 0 ? (
              <Text style={styles.empty}>{failed ? 'Não foi possível carregar.' : 'Nenhum treino salvo.'}</Text>
            ) : (
              workouts.map((w) => (
                <View key={w.id} style={{ marginBottom: spacing.md }}>
                  <WorkoutCard
                    workout={w}
                    ctx={ctx}
                    onPress={() => onPick(w)}
                    style={{ backgroundColor: colors.background }}
                  />
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  fill: { flex: 1, justifyContent: 'flex-end' },
  seg: {
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: spacing.md,
  },
  segItem: { paddingVertical: 9, alignItems: 'center' },
  segOn: { backgroundColor: colors.primary },
  segText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.textMuted },
  segTextOn: { fontFamily: 'DMSans_500Medium', color: colors.onPrimary },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.overlay },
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
  title: { fontFamily: 'DMMono_400Regular', fontSize: 12, letterSpacing: 3, color: colors.primaryText, ...labelTag },
  new: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.primaryText },
  empty: { ...headings.empty, marginTop: 0, marginVertical: spacing.lg },
}));
