import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Spinner } from '../../../core/components/Spinner';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, headings, spacing } from '../../../core/theme';
import { useModuleSlots } from '../../../core/moduleSlots';
import WorkoutCard from '../components/WorkoutCard';
import { HintBubble, useFirstTimeHint } from '../../../core/components/FirstTimeHint';
import { TourTarget, useTourScroll, useTourState } from '../../../core/tour/tour';
import { deleteWorkout, fetchWorkouts, scheduleWorkoutOnDays, setWorkoutForStudents } from '../data/workouts';
import { useFeature } from '../../../core/config/features';
import { LibraryGroupChips, LibraryItemSheet } from '../../../core/components/LibraryItemMenu';
import ActionToast, { type ToastMessage } from '../../../core/components/ActionToast';
import { formatDayText } from '../../../core/format/dayLine';
import type { Workout } from '../domain/workout';
import { useTrainingContext } from '../hooks/useTrainingContext';
import type { EnduranceStackParamList } from '../navigation/types';
import { themedStyles } from '../../../core/theme/themedStyles';
import { BottomSheet } from '../../../core/components/BottomSheet';

type Nav = NativeStackNavigationProp<EnduranceStackParamList, 'WorkoutLibrary'>;

// Segmento e grupo escolhidos por último (valem enquanto o app está aberto).
let lastShowOther = false;
let lastStudents = false;

// Aba Treinos: biblioteca de treinos salvos.
export default function WorkoutLibraryScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const ctx = useTrainingContext();
  const tourScroll = useTourScroll('library');
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [adding, setAdding] = useState(false);
  // Outro módulo (força) pode ter sua própria biblioteca: segmento Corrida | Força.
  const { library: other } = useModuleSlots();
  const [showOther, setShowOther] = useState(lastShowOther);
  // Larguras medidas: flex:1 deixava os segmentos desiguais.
  const [segWidth, setSegWidth] = useState(0);

  // Treinador: biblioteca em dois grupos, "Meus" e "Alunos" (treinos montados ou importados para aluno).
  const coach = useFeature('coach');
  const [students, setStudents] = useState(lastStudents);
  const group = coach ? students : undefined;
  const shown = workouts?.filter((w) => group === undefined || !!w.forStudents === group) ?? null;
  const [menu, setMenu] = useState<Workout | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Dica de primeira vez: depois do primeiro treino salvo, mostra que é pelo ☰ do card que se agenda.
  const hint = useFirstTimeHint('library-menu', !showOther && !!shown?.length);

  // Tour: o passo dos planos destaca um card que só existe no segmento Corrida.
  const tourRunning = useTourState().phase === 'running';
  useEffect(() => {
    if (tourRunning && showOther) {
      lastShowOther = false;
      setShowOther(false);
    }
  }, [tourRunning, showOther]);

  const load = useCallback(async () => {
    try {
      setWorkouts(await fetchWorkouts());
      setFailed(false);
    } catch (e) {
      console.warn('fetchWorkouts falhou', e);
      setFailed(true);
      setWorkouts((prev) => prev ?? []);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <ScrollView
        {...tourScroll}
        contentContainerStyle={{ paddingTop: spacing.lg, paddingBottom: spacing.xxxl }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primaryText} />}
      >
        <TourTarget id="library-add" trimBottom={spacing.lg}>
        <View style={styles.header}>
          <Text style={styles.title}>TREINOS</Text>
          <Pressable
            style={styles.plus}
            onPress={() => (other && showOther ? other.onAdd(navigation, group) : setAdding(true))}
            hitSlop={8}
          >
            <Ionicons name="add" size={26} color={colors.onPrimary} />
          </Pressable>
        </View>

        {other ? (
          <View style={styles.seg} onLayout={(e) => setSegWidth(e.nativeEvent.layout.width)}>
            {[false, true].map((o) => (
              <Pressable
                key={String(o)}
                style={[styles.segItem, { width: segWidth / 2 }, showOther === o && styles.segOn]}
                onPress={() => {
                  lastShowOther = o;
                  setShowOther(o);
                }}
              >
                <Text numberOfLines={1} style={[styles.segText, showOther === o && styles.segTextOn]}>{o ? other.label : 'Corrida'}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {coach ? (
          <LibraryGroupChips
            value={students}
            onChange={(g) => {
              lastStudents = g;
              setStudents(g);
            }}
          />
        ) : null}
        </TourTarget>

        {!(other && showOther) && !group ? (
          <TourTarget id="library-plans" trimBottom={spacing.xl}>
            <Pressable
              onPress={() => navigation.navigate('Plans')}
              style={({ pressed }) => [styles.plans, pressed && { opacity: 0.7 }]}
            >
              <Text style={[styles.plansTitle, { flex: 1 }]}>PLANOS PRONTOS</Text>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          </TourTarget>
        ) : null}

        {other && showOther ? (
          <other.List group={group} onToast={setToast} />
        ) : shown === null ? (
          <Spinner mark color={colors.primaryText} style={{ marginTop: spacing.xxxl }} />
        ) : shown.length === 0 ? (
          <Text style={styles.empty}>{failed ? 'Não foi possível carregar.' : 'Nenhum treino salvo.'}</Text>
        ) : (
          shown.map((w, i) => (
            <View key={w.id} style={{ marginBottom: spacing.md, zIndex: i === 0 ? 1 : 0 }}>
              <WorkoutCard
                workout={w}
                ctx={ctx}
                onPress={() => navigation.navigate('WorkoutBuilder', { id: w.id })}
                onMenu={() => {
                  hint.dismiss();
                  setMenu(w);
                }}
              />
              {i === 0 && hint.show ? (
                <HintBubble
                  text="Agende pelo ☰"
                  arrow="up"
                  arrowRight={14}
                  style={{ top: 44, right: 0 }}
                  onPress={hint.dismiss}
                />
              ) : null}
            </View>
          ))
        )}
      </ScrollView>

      <ActionToast toast={toast} bottom={spacing.lg} onHide={() => setToast(null)} />
      <LibraryItemSheet
        item={menu}
        canMove={coach}
        onClose={() => setMenu(null)}
        onSchedule={async (w, days) => {
          await scheduleWorkoutOnDays({ templateId: w.id, name: w.name, steps: w.steps }, days);
          setToast({
            text: days.length > 1 ? `Agendado em ${days.length} dias` : `Agendado: ${formatDayText(days[0])}`,
            action: 'Ver',
            onAction: () => navigation.getParent()?.navigate('CalendarTab', { screen: 'Calendar', params: { day: days[0] } }),
          });
        }}
        onMove={async (w) => {
          await setWorkoutForStudents(w.id, !w.forStudents);
          await load();
        }}
        onDelete={async (w) => {
          await deleteWorkout(w.id);
          await load();
        }}
      />

      <BottomSheet visible={adding} onClose={() => setAdding(false)}>
        <AddOption
          icon="add"
          label="Novo treino"
          onPress={() => {
            setAdding(false);
            navigation.navigate('WorkoutBuilder', { forStudents: group });
          }}
        />
        <View style={styles.divider} />
        <AddOption
          icon="download-outline"
          label="Importar"
          accent
          onPress={() => {
            setAdding(false);
            navigation.navigate('Import');
          }}
        />
      </BottomSheet>
    </View>
  );
}

function AddOption({
  icon,
  label,
  accent,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  accent?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.option, pressed && { opacity: 0.7 }]}>
      <View style={styles.optionIcon}>
        <Ionicons name={icon} size={22} color={accent ? colors.primaryText : colors.text} />
      </View>
      <Text style={styles.optionText}>{label}</Text>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.lg },
  optionIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.background,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: { fontFamily: 'DMSans_400Regular', fontSize: 18, color: colors.text },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
  title: headings.tabTitle,
  plus: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seg: {
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: spacing.lg,
  },
  segItem: { paddingVertical: 9, alignItems: 'center' },
  segOn: { backgroundColor: colors.primary },
  segText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.textMuted },
  segTextOn: { fontFamily: 'DMSans_500Medium', color: colors.onPrimary },
  empty: headings.empty,
  plans: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: spacing.lg,
    marginBottom: spacing.xl,
  },
  // Bebas tem a caixa da linha alta em cima: o padding desce o texto para o centro óptico do card.
  plansTitle: { fontFamily: 'BebasNeue_400Regular', fontSize: 30, letterSpacing: 1, color: colors.text, lineHeight: 32, paddingTop: 7 },
  chevron: { fontSize: 30, lineHeight: 34, color: colors.textSubtle, fontWeight: '300', marginTop: -4 },
}));
