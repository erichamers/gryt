import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../../../core/theme';
import { fetchWorkouts } from '../data/workouts';
import type { Context, Workout } from '../domain/workout';
import WorkoutCard from './WorkoutCard';

type Props = {
  visible: boolean;
  title: string;
  ctx: Context;
  onPick: (w: Workout) => void;
  onNew: () => void;
  onClose: () => void;
};

// Folha para escolher um treino da biblioteca e agendar no dia.
export default function WorkoutPickerSheet({ visible, title, ctx, onPick, onNew, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [failed, setFailed] = useState(false);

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
            <Pressable onPress={onNew} hitSlop={10}>
              <Text style={styles.new}>+ Novo treino</Text>
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false}>
            {workouts === null ? (
              <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.xxxl }} />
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
  title: { fontFamily: 'DMMono_400Regular', fontSize: 12, letterSpacing: 3, color: colors.primary },
  new: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.primary },
  empty: { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.textSubtle, marginVertical: spacing.xl },
});
