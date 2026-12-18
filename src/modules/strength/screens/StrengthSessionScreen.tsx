import { useCallback, useEffect, useRef, useState } from 'react';
import { track } from '../../../core/analytics';
import { listItemLayout } from '../../../core/animateLayout';
import { Alert, Keyboard, Pressable, Text, View } from 'react-native';
import { Spinner } from '../../../core/components/Spinner';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ReorderableList, { reorderItems } from 'react-native-reorderable-list';
import * as Haptics from 'expo-haptics';
import { colors, spacing } from '../../../core/theme';
import ExerciseCard from '../components/ExerciseCard';
import ExerciseViewer from '../components/ExerciseViewer';
import RestWheel from '../components/RestWheel';
// getCurrent: lê sempre o estado mais novo (evita fechar sobre uma versão velha da sessão).
import {
  getActive as getCurrent,
  setActive,
  setCurrentExercise,
  useActiveSession,
  type ActiveSession,
} from '../data/active';
import { takePicked } from '../data/pick';
import { fetchDoneSessions, upsertSession } from '../data/workouts';
import { doneSets, formatClock, newKey, newWorkoutExercise, previousSets, sessionLoad } from '../domain/stats';
import { exerciseById, GROUPS } from '../domain/catalog';
import type { StrengthSession, WorkoutExercise } from '../domain/types';
import type { StrengthStackParamList } from '../navigation/types';
import { builderStyles } from './StrengthBuilderScreen';
import { BackButton } from '../../../core/components/BackButton';
import { themedStyles } from '../../../core/theme/themedStyles';
import { DangerButton } from '../../../core/components/DangerButton';
import { askRestAlertPermission } from '../../../core/restAlert';

type Nav = NativeStackNavigationProp<StrengthStackParamList, 'StrengthSession'>;

const PICK_TARGET = 'session';
const SWAP_TARGET = 'session-swap';

// Treinando: todos os exercícios com o progresso; toque abre as séries de qualquer um, fora de ordem.
// Marcar a série começa o descanso. Segurar arrasta para mudar a ordem (só desta sessão).
export default function StrengthSessionScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const s = useActiveSession();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [history, setHistory] = useState<StrengthSession[]>([]);
  const [viewing, setViewing] = useState<string | null>(null);
  const [restFor, setRestFor] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [finishing, setFinishing] = useState(false);
  const opened = useRef(false);
  const restAlerted = useRef<number | null>(null);
  const swapping = useRef<string | null>(null);

  useEffect(() => setCurrentExercise(expanded), [expanded]);

  useEffect(() => {
    askRestAlertPermission();
    fetchDoneSessions()
      .then(setHistory)
      .catch(() => {});
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Abre o primeiro exercício ainda não terminado.
  useEffect(() => {
    if (!s || opened.current) return;
    opened.current = true;
    setExpanded(s.exercises.find((e) => e.sets.some((x) => !x.done))?.key ?? null);
  }, [s]);

  const update = useCallback((patch: Partial<ActiveSession>) => {
    const cur = getCurrent();
    if (cur) setActive({ ...cur, ...patch });
  }, []);

  useFocusEffect(
    useCallback(() => {
      // Volta da troca: o novo exercício fica com as séries que faltavam; as feitas ficam no antigo.
      const chosen = takePicked(SWAP_TARGET);
      const swapKey = swapping.current;
      swapping.current = null;
      const before = getCurrent();
      if (chosen.length && swapKey && before) {
        const old = before.exercises.find((x) => x.key === swapKey);
        if (!old || old.exerciseId === chosen[0]) return;
        const planned = before.plan.find((p) => p.key === swapKey)?.sets ?? [];
        const doneIdx = old.sets.map((x, i) => (x.done ? i : -1)).filter((i) => i >= 0);
        const left = old.sets.map((_, i) => i).filter((i) => !old.sets[i].done);
        // Tudo feito: o novo começa com uma série.
        const todo = left.length ? left : [old.sets.length - 1];
        const key = newKey();
        const fresh: WorkoutExercise = {
          ...old,
          key,
          exerciseId: chosen[0],
          label: undefined,
          sets: todo.map(() => ({ kg: null, reps: null })),
        };
        // Outro exercício: o peso planejado não vale; as reps sim.
        const freshPlan: WorkoutExercise = {
          ...fresh,
          sets: todo.map((i) => ({ kg: null, reps: planned[i]?.reps ?? null })),
        };
        const exercises = before.exercises.flatMap((x) => {
          if (x.key !== swapKey) return [x];
          if (!doneIdx.length) return [fresh];
          return [{ ...x, sets: x.sets.filter((y) => y.done) }, fresh];
        });
        const plan = before.plan.flatMap((p) => {
          if (p.key !== swapKey) return [p];
          if (!doneIdx.length) return [freshPlan];
          return [{ ...p, sets: doneIdx.map((i) => p.sets[i] ?? { kg: null, reps: null }) }, freshPlan];
        });
        setActive({ ...before, exercises, plan });
        setExpanded(key);
        return;
      }
      const ids = takePicked(PICK_TARGET);
      const cur = getCurrent();
      if (!ids.length || !cur) return;
      const added = ids.map(newWorkoutExercise);
      setActive({
        ...cur,
        plan: [...cur.plan, ...added],
        exercises: [
          ...cur.exercises,
          ...added.map((e) => ({
            ...e,
            sets: e.sets.map(() => ({ kg: null, reps: null })),
          })),
        ],
      });
      setExpanded(added[0].key);
    }, []),
  );

  // Fim do descanso: vibra uma vez.
  // Limita ao total: logo ao marcar a série, `now` ainda é do segundo anterior (mostraria 3:01).
  const restLeft = s?.restEndsAt ? Math.min(s.restTotalS, Math.ceil((s.restEndsAt - now) / 1000)) : null;
  useEffect(() => {
    if (!s?.restEndsAt || restLeft === null || restLeft > 0) return;
    if (restAlerted.current === s.restEndsAt) return;
    restAlerted.current = s.restEndsAt;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    update({ restEndsAt: null });
  }, [restLeft, s?.restEndsAt, update]);

  if (!s) {
    return (
      <View style={[builderStyles.container, { paddingTop: insets.top }]}>
        <Spinner mark color={colors.primaryText} style={{ marginTop: spacing.xxxl }} />
      </View>
    );
  }

  const elapsed = s.startedAt ? (now - Date.parse(s.startedAt)) / 1000 : 0;
  const restItem = restFor ? s.exercises.find((x) => x.key === restFor) : undefined;
  const planOf = (key: string) => s.plan.find((p) => p.key === key)?.sets;

  function changeItem(it: WorkoutExercise) {
    update({
      exercises: getCurrent()!.exercises.map((x) => (x.key === it.key ? it : x)),
    });
  }

  function onSetDone(it: WorkoutExercise, index: number) {
    const cur = getCurrent()!;
    const fresh = cur.exercises.find((x) => x.key === it.key)!;
    const restEndsAt = Date.now() + it.restS * 1000;
    update({ restEndsAt, restTotalS: it.restS, restKey: it.key });
    // Exercício completo: fecha e abre o próximo ainda não terminado.
    const sets = fresh.sets.map((x, j) => (j === index ? { ...x, done: true } : x));
    if (sets.every((x) => x.done)) {
      const list = cur.exercises;
      const i = list.findIndex((x) => x.key === it.key);
      const next = [...list.slice(i + 1), ...list.slice(0, i)].find((x) => x.sets.some((y) => !y.done));
      setExpanded(next?.key ?? null);
    }
  }

  // Descanso do exercício só nesta sessão. Se o descanso dele está correndo, o relógio muda junto
  // (e com ele o banner e o aviso de fim, que leem restEndsAt).
  function changeRest(key: string, restS: number) {
    const cur = getCurrent()!;
    const it = cur.exercises.find((x) => x.key === key);
    if (!it || it.restS === restS) return;
    const exercises = cur.exercises.map((x) => (x.key === key ? { ...x, restS } : x));
    if (cur.restEndsAt && cur.restKey === key && cur.restEndsAt > Date.now()) {
      const delta = (restS - it.restS) * 1000;
      const restEndsAt = cur.restEndsAt + delta;
      if (restEndsAt <= Date.now()) {
        update({ exercises, restEndsAt: null });
      } else {
        update({ exercises, restEndsAt, restTotalS: Math.max(1, cur.restTotalS + delta / 1000) });
      }
      return;
    }
    update({ exercises });
  }

  // Tira a série e o planejado dela (os placeholders das seguintes sobem junto).
  function removeSet(key: string, index: number) {
    const cur = getCurrent()!;
    const drop = <T,>(xs: T[]) => xs.filter((_, j) => j !== index);
    update({
      exercises: cur.exercises.map((x) => (x.key === key && x.sets.length > 1 ? { ...x, sets: drop(x.sets) } : x)),
      plan: cur.plan.map((x) => (x.key === key ? { ...x, sets: drop(x.sets) } : x)),
    });
  }

  function swapExercise(it: WorkoutExercise) {
    Keyboard.dismiss();
    swapping.current = it.key;
    const target = it.exerciseId ? exerciseById(it.exerciseId).target : null;
    const group = GROUPS.find((g) => target && g.muscles.includes(target))?.label;
    navigation.navigate('ExercisePicker', { target: SWAP_TARGET, swap: { group: group ?? '' } });
  }

  function removeExercise(it: WorkoutExercise) {
    Alert.alert('Remover exercício?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: () => update({ exercises: getCurrent()!.exercises.filter((x) => x.key !== it.key) }),
      },
    ]);
  }

  function discard() {
    Alert.alert('Descartar treino?', 'As séries marcadas não são salvas.', [
      { text: 'Continuar treino', style: 'cancel' },
      {
        text: 'Descartar',
        style: 'destructive',
        onPress: () => (track('strength_session_discard'), setActive(null), navigation.goBack()),
      },
    ]);
  }

  function finish() {
    Keyboard.dismiss();
    const cur = getCurrent()!;
    if (doneSets(cur.exercises).length === 0) {
      Alert.alert('Nenhuma série feita', undefined, [
        { text: 'Continuar', style: 'cancel' },
        {
          text: 'Descartar treino',
          style: 'destructive',
          onPress: () => (track('strength_session_discard'), setActive(null), navigation.goBack()),
        },
      ]);
      return;
    }
    const pending = cur.exercises.reduce((n, e) => n + e.sets.filter((x) => !x.done).length, 0);
    Alert.alert(
      'Finalizar treino?',
      pending > 0
        ? `${pending} ${pending === 1 ? 'série não marcada não entra' : 'séries não marcadas não entram'} no treino.`
        : undefined,
      [
        { text: 'Continuar treino', style: 'cancel' },
        { text: 'Salvar', onPress: () => void commit() },
        {
          text: 'Descartar treino',
          style: 'destructive',
          onPress: () => (track('strength_session_discard'), setActive(null), navigation.goBack()),
        },
      ],
    );
  }

  async function commit() {
    const cur = getCurrent()!;
    setFinishing(true);
    // Séries não marcadas não entram.
    const endedAt = new Date().toISOString();
    const seconds = cur.startedAt ? (Date.parse(endedAt) - Date.parse(cur.startedAt)) / 1000 : null;
    const exercises = cur.exercises
      .map((e) => ({ ...e, sets: e.sets.filter((x) => x.done) }))
      .filter((e) => e.sets.length > 0);
    const session: StrengthSession = {
      id: cur.id,
      workoutId: cur.workoutId,
      status: 'done',
      day: cur.day,
      name: cur.name,
      exercises,
      startedAt: cur.startedAt,
      endedAt,
      load: sessionLoad(exercises, null, seconds),
      rpe: null,
    };
    try {
      await upsertSession(session);
      setActive(null);
      track('strength_session_done', { exercises: exercises.length });
      navigation.replace('StrengthSummary', { id: session.id, finished: true });
    } catch {
      setFinishing(false);
      Alert.alert('Não foi possível salvar o treino.');
    }
  }

  return (
    <View style={[builderStyles.container, { paddingTop: insets.top }]}>
      <View style={builderStyles.topBar}>
        <BackButton onPress={() => navigation.goBack()} />
        <View style={builderStyles.topRight}>
          <Pressable onPress={finish} disabled={finishing} hitSlop={12}>
            {finishing ? (
              <Spinner color={colors.primaryText} />
            ) : (
              <Text style={builderStyles.save}>Finalizar</Text>
            )}
          </Pressable>
        </View>
      </View>

      <ReorderableList
        itemLayoutAnimation={listItemLayout}
        data={s.exercises}
        keyExtractor={(it) => it.key}
        onReorder={({ from, to }) => update({ exercises: reorderItems(getCurrent()!.exercises, from, to) })}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
        ListHeaderComponent={
          <View style={{ marginBottom: spacing.lg }}>
            <Text style={styles.clock}>{formatClock(elapsed)}</Text>
            <Text style={builderStyles.name}>{s.name.toUpperCase()}</Text>
          </View>
        }
        renderItem={({ item }) => (
          <ExerciseCard
            item={item}
            mode="live"
            expanded={expanded === item.key}
            onToggle={() => setExpanded(expanded === item.key ? null : item.key)}
            onChange={changeItem}
            onRemove={() => removeExercise(item)}
            onSwap={() => swapExercise(item)}
            onThumb={() => setViewing(item.exerciseId)}
            onRest={() => {
              Keyboard.dismiss();
              setRestFor(item.key);
            }}
            planned={planOf(item.key)}
            previous={previousSets(item.exerciseId, history, s.id)}
            onSetDone={(i) => onSetDone(item, i)}
            onRemoveSet={(i) => removeSet(item.key, i)}
          />
        )}
        ListFooterComponent={
          <View>
            <Pressable
              style={({ pressed }) => [builderStyles.addBtn, pressed && { opacity: 0.7 }]}
              onPress={() => {
                Keyboard.dismiss();
                navigation.navigate('ExercisePicker', { target: PICK_TARGET });
              }}
            >
              <Text style={builderStyles.addText}>+ Exercício</Text>
            </Pressable>
            <DangerButton label="Descartar treino" onPress={discard} />
          </View>
        }
      />


      {restLeft !== null && restLeft > 0 ? (
        <View style={[styles.rest, { bottom: insets.bottom + spacing.md }]}>
          <Text style={styles.restLabel}>DESCANSO</Text>
          <Pressable onPress={() => update({ restEndsAt: null })} hitSlop={8}>
            <Text style={styles.restClock}>{formatClock(restLeft)}</Text>
          </Pressable>
          <View style={styles.restBtns}>
            <Pressable
              onPress={() =>
                update({
                  restEndsAt: Math.max(Date.now(), (s.restEndsAt ?? 0) - 15000),
                })
              }
              hitSlop={8}
            >
              <Text style={styles.restBtn}>−15</Text>
            </Pressable>
            <Pressable
              onPress={() => update({ restEndsAt: (s.restEndsAt ?? Date.now()) + 15000, restTotalS: s.restTotalS + 15 })}
              hitSlop={8}
            >
              <Text style={styles.restBtn}>+15</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <ExerciseViewer id={viewing} onClose={() => setViewing(null)} />
      <RestWheel
        visible={!!restItem}
        seconds={restItem?.restS ?? 90}
        onChange={(sec) => restItem && changeRest(restItem.key, sec)}
        onClose={() => setRestFor(null)}
      />
    </View>
  );
}

const mono = 'DMMono_400Regular';

const styles = themedStyles(() => ({
  clock: {
    fontFamily: mono,
    fontSize: 20,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  rest: {
    position: 'absolute',
    left: spacing.screenHorizontal,
    right: spacing.screenHorizontal,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  restLabel: {
    fontFamily: mono,
    fontSize: 12,
    letterSpacing: 3,
    color: colors.primaryText,
  },
  restClock: { fontFamily: mono, fontSize: 30, color: colors.text },
  restBtns: { flexDirection: 'row', gap: spacing.lg },
  restBtn: { fontFamily: mono, fontSize: 16, color: colors.textMuted },
}));
