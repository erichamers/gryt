import { useEffect, useState } from 'react';
import { track } from '../../../core/analytics';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Spinner } from '../../../core/components/Spinner';
import { colors, headings, spacing, labelTag } from '../../../core/theme';
import type { DaysSlot } from '../../../core/moduleSlots';
import { useFeature } from '../../../core/config/features';
import { LibraryGroupChips } from '../../../core/components/LibraryItemMenu';
import type { StudentRef } from '../../../core/coach';
import { fetchWorkouts } from '../data/workouts';
import type { Context, Workout } from '../domain/workout';
import WorkoutCard from './WorkoutCard';
import { themedStyles } from '../../../core/theme/themedStyles';
import { BottomSheet, SheetScrollView } from '../../../core/components/BottomSheet';

type Props = {
  visible: boolean;
  title: string;
  ctx: Context;
  onPick: (w: Workout) => void;
  onNew: () => void;
  onClose: () => void;
  /** Calendário de um aluno: a biblioteca do treinador abre em "Alunos"; no próprio, em "Meus". */
  forStudent?: boolean;
  /** Outro módulo (força): segmento Corrida | Força com a lista dele para o dia. */
  other?: { slot: DaysSlot; day: string; onPicked: () => void; onNew: () => void; student?: StudentRef };
};

// Folha para escolher um treino da biblioteca e agendar no dia.
export default function WorkoutPickerSheet({ visible, title, ctx, onPick, onNew, onClose, forStudent, other }: Props) {
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [showOther, setShowOther] = useState(false);
  // Larguras medidas: flex:1 deixava os segmentos desiguais.
  const [segWidth, setSegWidth] = useState(0);
  const onOther = !!other && showOther;
  const coach = useFeature('coach');
  const [students, setStudents] = useState(!!forStudent);
  const group = coach ? students : undefined;
  const shown = workouts?.filter((w) => group === undefined || !!w.forStudents === group) ?? null;

  useEffect(() => {
    if (!visible) return;
    setStudents(!!forStudent);
    track('day_picker_open');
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
    <BottomSheet
      visible={visible}
      onClose={() => {
        track('day_picker_close');
        onClose();
      }}
    >
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <Pressable
          onPress={() => {
            track('day_picker_new', { kind: onOther ? 'other' : 'run' });
            (onOther ? other!.onNew : onNew)();
          }}
          hitSlop={10}
        >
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
      {coach ? <LibraryGroupChips value={students} onChange={setStudents} /> : null}
      <SheetScrollView showsVerticalScrollIndicator={false}>
        {onOther ? (
          <other.slot.PickerList
            day={other!.day}
            onPicked={() => {
              track('day_picker_pick', { kind: 'other' });
              other!.onPicked();
            }}
            student={other!.student}
            group={group}
          />
        ) : shown === null ? (
          <Spinner mark color={colors.primaryText} style={{ marginVertical: spacing.xxxl }} />
        ) : shown.length === 0 ? (
          <Text style={styles.empty}>{failed ? 'Não foi possível carregar.' : 'Nenhum treino salvo.'}</Text>
        ) : (
          shown.map((w) => (
            <View key={w.id} style={{ marginBottom: spacing.md }}>
              <WorkoutCard
                workout={w}
                ctx={ctx}
                onPress={() => {
                  track('day_picker_pick', { kind: 'run' });
                  onPick(w);
                }}
                style={{ backgroundColor: colors.background }}
              />
            </View>
          ))
        )}
      </SheetScrollView>
    </BottomSheet>
  );
}

const styles = themedStyles(() => ({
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
  title: { fontFamily: 'DMMono_400Regular', fontSize: 12, letterSpacing: 3, color: colors.primaryText, ...labelTag },
  new: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.primaryText },
  empty: { ...headings.empty, marginTop: 0, marginVertical: spacing.lg },
}));
