import { useCallback, useEffect, useRef, useState } from 'react';
import { track } from '../../../core/analytics';
import { listItemLayout } from '../../../core/animateLayout';
import { ActivityIndicator, Alert, Keyboard, Pressable, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ReorderableList, { reorderItems } from 'react-native-reorderable-list';
import * as Crypto from 'expo-crypto';
import { colors, headings, spacing, actionText } from '../../../core/theme';
import ExerciseCard from '../components/ExerciseCard';
import ExerciseViewer from '../components/ExerciseViewer';
import RestWheel from '../components/RestWheel';
import { getActive, setActive } from '../data/active';
import { takePicked } from '../data/pick';
import { getStrengthDraft, updateStrengthDraft } from '../../../core/importedStrength';
import { toImportedExercises, toWorkoutExercises } from '../data/imported';
import { missingStyles } from '../components/ImportCardBody';
import {
  deleteSession,
  deleteStrengthWorkout,
  deleteStudentSession,
  fetchSession,
  movePlannedSession,
  moveStudentSession,
  fetchStudentSessions,
  saveStudentSession,
  fetchStrengthWorkout,
  saveStrengthWorkout,
  scheduleStrengthWorkout,
  updatePlannedSession,
} from '../data/workouts';
import { localDayKey } from '../domain/day';
import { formatDayLine, formatDayText } from '../../../core/format/dayLine';
import { searchExercises } from '../domain/catalog';
import { estimatedSeconds, formatClock, newWorkoutExercise, previousSets, totalSets } from '../domain/stats';
import type { StrengthSession, WorkoutExercise } from '../domain/types';
import type { StrengthStackParamList } from '../navigation/types';
import { BackButton } from '../../../core/components/BackButton';
import ScheduleSheet from '../../../core/components/ScheduleSheet';
import ActionToast, { type ToastMessage } from '../../../core/components/ActionToast';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import { themedStyles } from '../../../core/theme/themedStyles';
import { DangerButton } from '../../../core/components/DangerButton';
import { OutlineButton } from '../../../core/components/OutlineButton';

type Nav = NativeStackNavigationProp<StrengthStackParamList, 'StrengthBuilder'>;
type Route = RouteProp<StrengthStackParamList, 'StrengthBuilder'>;

const PICK_TARGET = 'builder';

/** Busca inicial do Escolher: o texto importado sem números e sem palavras curtas; se não achar nada, a palavra mais longa que ache. */
function searchFor(label = ''): string {
  const words = label
    .split(/[^\p{L}]+/u)
    .filter((w) => w.length >= 3 && !/^(com|sem|para|por)$/i.test(w));
  const tries = [words.join(' '), ...[...words].sort((a, b) => b.length - a.length)];
  return tries.find((q) => q && searchExercises(q, null).length > 0) ?? '';
}
const REPLACE_TARGET = 'builder-replace';

// Montar treino de força: nome, totais e exercícios (toque abre as séries, segurar arrasta).
export default function StrengthBuilderScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const [id, setId] = useState<string | undefined>(params?.id);
  const [name, setName] = useState('');
  const [items, setItems] = useState<WorkoutExercise[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  // Duas visões: treino da biblioteca (id) ou cópia agendada num dia (plannedId), independentes.
  const plannedId = params?.plannedId;
  const [plannedDay, setPlannedDay] = useState<string | null>(null);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!params?.id || !!plannedId);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  // Espelho do dirty para o aviso de sair (o listener não enxerga o estado novo).
  const dirtyRef = useRef(false);
  const leaving = useRef(false);
  const markDirty = (v: boolean) => {
    dirtyRef.current = v;
    setDirty(v);
  };
  const [viewing, setViewing] = useState<string | null>(null);
  const [restFor, setRestFor] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState(false);
  const [moving, setMoving] = useState(false);
  const [plannedStatus, setPlannedStatus] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const nameRef = useRef<TextInput>(null);
  // Rascunho da importação: abre preenchido e salva de volta no rascunho (a revisão agenda tudo junto).
  const importKey = params?.importKey;
  const replacing = useRef<string | null>(null);
  // Treinador montando para um aluno: grava no calendário dele e mostra o ANTERIOR dele.
  const student = params?.student;
  const [history, setHistory] = useState<StrengthSession[] | null>(null);

  useEffect(() => {
    if (!student) return;
    fetchStudentSessions(student.id, '2000-01-01', localDayKey())
      .then((l) =>
        setHistory(
          l.filter((x) => x.status === 'done').sort((a, b) => (b.endedAt ?? b.day).localeCompare(a.endedAt ?? a.day)),
        ),
      )
      .catch(() => setHistory([]));
  }, [student?.id]);

  useEffect(() => {
    if (!importKey) return;
    const d = getStrengthDraft(importKey);
    if (d) {
      setName(d.name);
      setItems(toWorkoutExercises(d.exercises));
    }
  }, [importKey]);

  useEffect(() => {
    if (!plannedId) return;
    const load = student && params?.day
      ? fetchStudentSessions(student.id, params.day, params.day).then((l) => l.find((x) => x.id === plannedId) ?? null)
      : fetchSession(plannedId);
    load
      .then((s) => {
        if (s) {
          setName(s.name);
          setItems(s.exercises);
          setPlannedDay(s.day);
          setPlannedStatus(s.status);
          setTemplateId(s.workoutId);
        }
      })
      .catch(() => Alert.alert('Não foi possível carregar.'))
      .finally(() => setLoading(false));
  }, [plannedId]);

  useEffect(() => {
    if (!params?.id) return;
    fetchStrengthWorkout(params.id)
      .then((w) => {
        if (w) {
          setName(w.name);
          setItems(w.exercises);
        }
      })
      .catch(() => Alert.alert('Não foi possível carregar.'))
      .finally(() => setLoading(false));
  }, [params?.id]);

  // Volta da escolha de exercícios: adiciona no fim e abre o primeiro novo.
  useFocusEffect(
    useCallback(() => {
      // "Escolher" de um exercício importado que a IA não achou no catálogo.
      const chosen = takePicked(REPLACE_TARGET);
      if (chosen.length && replacing.current) {
        const key = replacing.current;
        replacing.current = null;
        setItems((prev) => prev.map((x) => (x.key === key ? { ...x, exerciseId: chosen[0], label: undefined } : x)));
        markDirty(true);
        return;
      }
      const ids = takePicked(PICK_TARGET);
      if (!ids.length) return;
      const added = ids.map(newWorkoutExercise);
      setItems((prev) => [...prev, ...added]);
      setExpanded(added[0].key);
      markDirty(true);
    }, []),
  );

  const change = (next: WorkoutExercise[]) => {
    setItems(next);
    markDirty(true);
  };
  const updateItem = (it: WorkoutExercise) => change(items.map((x) => (x.key === it.key ? it : x)));

  const canSave = items.length > 0 && !saving;
  // Treino da biblioteca (salvo ou recém-montado) tem Agendar; a cópia do dia não.
  const canSchedule = !plannedId && !params?.day && !student;

  /** Salva sem sair da tela (Iniciar e Agendar usam). Retorna o id, ou null se falhou. */
  async function persist(): Promise<string | null> {
    if (!canSave) return null;
    track('strength_builder_save', { mode: strengthMode(), exercises: items.length });
    Keyboard.dismiss();
    setSaving(true);
    const finalName = name.trim() || 'Treino de força';
    try {
      if (importKey) {
        updateStrengthDraft(importKey, { name: finalName, exercises: toImportedExercises(items) });
        markDirty(false);
        return importKey;
      }
      if (student) {
        const day = plannedDay ?? params?.day;
        if (!day) throw new Error('Sem dia');
        // Treino novo montado para o aluno também fica na biblioteca do treinador, como no próprio calendário.
        if (!plannedId) await saveStrengthWorkout({ name: finalName, exercises: items });
        const sid = plannedId ?? Crypto.randomUUID();
        await saveStudentSession(student.id, { id: sid, day, name: finalName, exercises: items });
        markDirty(false);
        return sid;
      }
      if (plannedId) {
        await updatePlannedSession(plannedId, finalName, items);
        markDirty(false);
        return plannedId;
      }
      const newId = await saveStrengthWorkout({ id, name: finalName, exercises: items });
      // Treino novo criado pelo + de um dia do calendário: também fica agendado nesse dia.
      if (!id && params?.day) {
        await scheduleStrengthWorkout(
          { id: newId, name: finalName, exercises: items },
          params.day,
          Crypto.randomUUID(),
        );
      }
      setId(newId);
      markDirty(false);
      return newId;
    } catch {
      Alert.alert('Não foi possível salvar.');
      return null;
    } finally {
      setSaving(false);
    }
  }

  function strengthMode() {
    return student ? 'student' : importKey ? 'draft' : plannedId ? 'planned' : params?.id ? 'library' : 'new';
  }

  useEffect(() => {
    track('strength_builder_open', { mode: strengthMode(), fromDay: !!params?.day });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Salvar no topo grava e volta para a tela anterior, igual ao montador da corrida.
  async function save() {
    if (await persist()) {
      leaving.current = true;
      navigation.goBack();
    }
  }

  async function start() {
    track('strength_start_tap', { mode: strengthMode() });
    const saved = dirty || (!id && !plannedId) ? await persist() : (plannedId ?? id);
    if (!saved) return;
    const go = () => {
      setActive({
        // Agendada: a sessão feita substitui a agendada (mesmo id).
        id: plannedId ?? Crypto.randomUUID(),
        workoutId: plannedId ? templateId : saved,
        status: 'done',
        day: localDayKey(),
        name: name.trim() || 'Treino de força',
        // Sessão começa com as séries vazias; o planejado vira placeholder.
        exercises: items.map((e) => ({
          ...e,
          sets: e.sets.map(() => ({ kg: null, reps: null })),
        })),
        startedAt: new Date().toISOString(),
        endedAt: null,
        load: null,
        rpe: null,
        restEndsAt: null,
        restTotalS: 0,
        plan: items,
      });
      track('strength_session_start');
      navigation.navigate('StrengthSession');
    };
    if (getActive()) {
      Alert.alert('Já tem um treino em andamento', undefined, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Descartar e começar', style: 'destructive', onPress: go },
      ]);
    } else go();
  }

  // Agendar pelo treino da biblioteca: cópia independente em cada dia escolhido.
  async function scheduleOn(days: string[]) {
    const saved = id;
    if (!saved) return;
    try {
      const finalName = name.trim() || 'Treino de força';
      for (const day of days)
        await scheduleStrengthWorkout({ id: saved, name: finalName, exercises: items }, day, Crypto.randomUUID());
      setScheduling(false);
      setToast({
        text: days.length > 1 ? `Agendado em ${days.length} dias` : `Agendado: ${formatDayText(days[0])}`,
        action: 'Ver',
        onAction: () =>
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (navigation as any).popTo('Tabs', { screen: 'CalendarTab', params: { screen: 'Calendar', params: { day: days[0] } } }),
      });
    } catch {
      Alert.alert('Não foi possível agendar o treino.');
    }
  }

  // Reagendar: muda só o dia da sessão agendada (alterações não salvas continuam na tela).
  async function moveTo(days: string[]) {
    const day = days[0];
    if (!plannedId || !day) return;
    try {
      if (student) await moveStudentSession(student.id, plannedId, day);
      else await movePlannedSession(plannedId, day);
      track('reschedule_done', { module: 'strength', coach: !!student, from: plannedDay, to: day });
      setPlannedDay(day);
      setMoving(false);
      setToast({
        text: `Movido para ${formatDayText(day)}`,
        action: 'Ver',
        onAction: () =>
          student
            ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (navigation as any).popTo('StudentCalendar', { student, day })
            : // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (navigation as any).popTo('Tabs', { screen: 'CalendarTab', params: { screen: 'Calendar', params: { day } } }),
      });
    } catch {
      Alert.alert('Não foi possível reagendar o treino.');
    }
  }

  // Sair com alterações não salvas pede confirmação (botão voltar, gesto e voltar do Android), igual à corrida.
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (leaving.current) return;
        if (!dirtyRef.current) {
          track('strength_builder_leave', { dirty: false });
          return;
        }
        e.preventDefault();
        Alert.alert('Descartar alterações?', undefined, [
          { text: 'Continuar editando', style: 'cancel' },
          {
            text: 'Descartar',
            style: 'destructive',
            onPress: () => {
              track('strength_builder_leave', { dirty: true });
              navigation.dispatch(e.data.action);
            },
          },
        ]);
      }),
    [navigation],
  );

  function removeExercise(it: WorkoutExercise) {
    Alert.alert('Remover exercício?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Remover', style: 'destructive', onPress: () => change(items.filter((x) => x.key !== it.key)) },
    ]);
  }

  // Agendado: tira só deste dia (a biblioteca fica). Biblioteca: apaga o treino (cópias agendadas ficam).
  function removeFromDay() {
    if (!plannedId) return;
    Alert.alert('Excluir do dia?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            if (student) await deleteStudentSession(student.id, plannedId);
            else await deleteSession(plannedId);
            leaving.current = true;
            navigation.goBack();
          } catch {
            Alert.alert('Não foi possível excluir do dia.');
          }
        },
      },
    ]);
  }

  function remove() {
    if (!id) return;
    Alert.alert('Excluir treino?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteStrengthWorkout(id);
            leaving.current = true;
            navigation.goBack();
          } catch {
            Alert.alert('Não foi possível excluir o treino.');
          }
        },
      },
    ]);
  }

  const restItem = items.find((x) => x.key === restFor);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <BackButton onPress={() => navigation.goBack()} />
        <View style={styles.topRight}>
          <Pressable onPress={save} disabled={!canSave} hitSlop={12}>
            {saving ? (
              <ActivityIndicator color={colors.primaryText} />
            ) : (
              <Text style={[styles.save, !canSave && { opacity: 0.35 }]}>Salvar</Text>
            )}
          </Pressable>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.primaryText} style={{ marginTop: spacing.xxxl }} />
      ) : (
        <ReorderableList
          itemLayoutAnimation={listItemLayout}
          data={items}
          keyExtractor={(it) => it.key}
          onReorder={({ from, to }) => change(reorderItems(items, from, to))}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}
          ListHeaderComponent={
            <View>
              {(plannedDay ?? params?.day) ? (
                <Text style={styles.day}>
                  {formatDayLine((plannedDay ?? params?.day)!)}
                  {student ? ` · ${student.name.toUpperCase()}` : ''}
                </Text>
              ) : null}
              <TextInput
                ref={nameRef}
                style={[styles.name, styles.nameInput]}
                value={name}
                onChangeText={(v) => {
                  setName(v);
                  markDirty(true);
                }}
                placeholder="NOVO TREINO"
                placeholderTextColor={colors.textHint}
                selectionColor={colors.primaryText}
                maxLength={80}
                autoCorrect={false}
              />
              <View style={styles.totals}>
                <View style={{ marginRight: spacing.xxl }}>
                  <Text style={styles.totalLabel}>TEMPO</Text>
                  <Text style={styles.totalValue}>{formatClock(estimatedSeconds(items))}</Text>
                </View>
                <View>
                  <Text style={styles.totalLabel}>SÉRIES</Text>
                  <Text style={styles.totalValue}>{totalSets(items)}</Text>
                </View>
              </View>
            </View>
          }
          renderItem={({ item }) =>
            !item.exerciseId ? (
              <View style={styles.missingWrap}>
                <Pressable
                  style={({ pressed }) => [styles.missing, pressed && { opacity: 0.7 }]}
                  onPress={() => {
                    Keyboard.dismiss();
                    replacing.current = item.key;
                    navigation.navigate('ExercisePicker', { target: REPLACE_TARGET, query: searchFor(item.label) });
                  }}
                >
                  <View style={styles.missingThumb}>
                    <Text style={[missingStyles.q, { fontSize: 18 }]}>?</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.missingName} numberOfLines={2}>
                      {item.label}
                    </Text>
                    <Text style={styles.missingSub}>
                      {item.sets.length}
                      {item.sets[0]?.reps != null ? ` × ${item.sets[0].reps}` : ''}
                    </Text>
                  </View>
                  <Text style={styles.missingPick}>Escolher</Text>
                </Pressable>
                <Pressable onPress={() => removeExercise(item)} style={styles.missingRemove} hitSlop={8}>
                  <Text style={styles.deleteText}>Remover exercício</Text>
                </Pressable>
              </View>
            ) : (
            <ExerciseCard
              item={item}
              mode="plan"
              expanded={expanded === item.key}
              onToggle={() => setExpanded(expanded === item.key ? null : item.key)}
              onChange={updateItem}
              onRemove={() => removeExercise(item)}
              onThumb={() => setViewing(item.exerciseId)}
              onRest={() => setRestFor(item.key)}
              previous={history ? previousSets(item.exerciseId, history) : undefined}
            />
            )
          }
          ListFooterComponent={
            <View>
              <Pressable
                style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.7 }]}
                onPress={() => {
                  Keyboard.dismiss();
                  navigation.navigate('ExercisePicker', {
                    target: PICK_TARGET,
                  });
                }}
              >
                <Text style={styles.addText}>+ Exercício</Text>
              </Pressable>
              {!importKey && plannedId && plannedDay && plannedStatus === 'planned' ? (
                <OutlineButton
                  label="Reagendar"
                  onPress={() => {
                    Keyboard.dismiss();
                    setMoving(true);
                  }}
                />
              ) : null}
              {importKey ? null : plannedId ? (
                <DangerButton
                  label="Excluir"
                  onPress={removeFromDay}
                  style={plannedStatus === 'planned' ? { marginTop: 10 } : undefined}
                />
              ) : id ? (
                <DangerButton label="Excluir treino" onPress={remove} />
              ) : null}
            </View>
          }
        />
      )}

      {items.length > 0 && !importKey && !student ? (
        <View style={[styles.ctaWrap, { paddingBottom: insets.bottom + spacing.md }]}>
          <View style={styles.ctaRow}>
            {canSchedule ? (
              <Pressable
                style={({ pressed }) => [styles.ctaAlt, pressed && { opacity: 0.7 }]}
                disabled={saving}
                onPress={async () => {
                  Keyboard.dismiss();
                  // Treino novo ou alterado: salva na biblioteca antes de escolher os dias.
                  if ((dirty || !id) && !(await persist())) return;
                  setScheduling(true);
                }}
              >
                <Text style={styles.ctaAltText}>Agendar</Text>
              </Pressable>
            ) : null}
            <Pressable style={({ pressed }) => [styles.cta, { flex: 1 }, pressed && { opacity: 0.7 }]} onPress={start}>
              <Text style={styles.ctaText}>Iniciar</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {plannedDay ? (
        <ScheduleSheet
          visible={moving}
          name={name.trim() || 'Treino de força'}
          moveFrom={plannedDay}
          onClose={() => setMoving(false)}
          onConfirm={moveTo}
        />
      ) : null}
      <ActionToast toast={toast} bottom={insets.bottom + 84} onHide={() => setToast(null)} />
      <ScheduleSheet
        visible={scheduling}
        name={name.trim() || 'Treino de força'}
        onClose={() => setScheduling(false)}
        onConfirm={scheduleOn}
      />

      <ExerciseViewer id={viewing} onClose={() => setViewing(null)} />
      <RestWheel
        visible={!!restItem}
        seconds={restItem?.restS ?? 90}
        onChange={(s) => restItem && updateItem({ ...restItem, restS: s })}
        onClose={() => setRestFor(null)}
      />
    </View>
  );
}

const mono = 'DMMono_400Regular';

export const builderStyles = themedStyles(() => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.screenHorizontal,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 48,
  },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl },
  save: { fontFamily: 'DMSans_500Medium', fontSize: 17, color: colors.primaryText, ...actionText },
  name: { ...headings.screenTitle, paddingVertical: 0 },
  // Altura fixa: no iOS 26 o campo dentro da lista reordenável desenhava o texto acima da caixa (título cortado).
  nameInput: { height: 48 },
  totals: {
    flexDirection: 'row',
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
  },
  totalLabel: {
    fontFamily: mono,
    fontSize: 12,
    letterSpacing: 3,
    color: colors.primaryText,
  },
  totalValue: {
    fontFamily: mono,
    fontSize: 22,
    color: colors.text,
    marginTop: 2,
  },
  addBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  addText: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 16,
    color: colors.text,
  },
  day: headings.dayLine,
  deleteText: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 15,
    color: colors.danger,
  },
  // Exercício importado sem equivalente no catálogo: contorno tracejado, "?" e Escolher.
  missing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  missingWrap: { marginBottom: spacing.md },
  missingRemove: { alignItems: 'center', paddingTop: spacing.md, paddingBottom: spacing.xs },
  missingThumb: { ...missingStyles.box, width: 44, height: 44, borderRadius: 9 },
  missingName: { fontFamily: 'DMSans_400Regular', fontSize: 16, color: colors.text },
  missingSub: { fontFamily: mono, fontSize: 12, letterSpacing: 1, color: colors.textSubtle, marginTop: 2 },
  missingPick: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.primaryText },
  ctaWrap: {
    position: 'absolute',
    left: spacing.screenHorizontal,
    right: spacing.screenHorizontal,
    bottom: 0,
    paddingTop: spacing.md,
    backgroundColor: colors.background,
  },
  cta: primaryButtonStyle,
  ctaText: primaryButtonText,
  ctaRow: { flexDirection: 'row', gap: 10 },
  ctaAlt: {
    ...primaryButtonStyle,
    flex: 1,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.background,
  },
  ctaAltText: { fontFamily: 'DMSans_500Medium', fontSize: 17, color: colors.primaryText },
}));
const styles = builderStyles;
