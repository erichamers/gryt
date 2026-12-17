import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, darkColors, headings, spacing, labelTag, actionText } from '../../../core/theme';
import StepEditorSheet from '../components/StepEditorSheet';
import { WheelColumn, WheelPanel } from '../../../core/components/WheelPanel';
import WorkoutChart from '../components/WorkoutChart';
import { todayKey, type DayKey } from '../domain/calendar';
import { formatDayLine, formatDayText } from '../../../core/format/dayLine';
import {
  deleteWorkout,
  fetchPlanned,
  fetchWorkout,
  saveWorkout,
  scheduleWorkoutOnDays,
  setPlannedDone,
  unscheduleWorkout,
  updatePlanned,
  movePlanned,
} from '../data/workouts';
import {
  defaultRepeat,
  defaultStep,
  derivedDuration,
  durationLabel,
  formatDistance,
  formatClock,
  formatPlannedKm,
  isRepeat,
  resolvedLabel,
  inferKinds,
  targetLabel,
  totals,
  type Context,
  type StepKind,
  type RepeatBlock,
  type WorkoutBlock,
  type WorkoutStep,
} from '../domain/workout';
import { getDraft, updateDraft } from '../data/workoutImport';
import { useTrainingContext } from '../hooks/useTrainingContext';
import { deleteStudentPlanned, fetchStudentActivity, fetchStudentEndurance, moveStudentPlanned, saveStudentPlanned } from '../data/student';
import type { ActivityDetail } from '../data/activities';
import { formatDuration, formatInt, formatKm, formatPaceFromSpeed } from '../domain/format';
import type { EnduranceStackParamList } from '../navigation/types';
import { BackButton } from '../../../core/components/BackButton';
import ScheduleSheet from '../../../core/components/ScheduleSheet';
import ActionToast, { type ToastMessage } from '../../../core/components/ActionToast';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import { themedStyles } from '../../../core/theme/themedStyles';
import { DangerButton } from '../../../core/components/DangerButton';
import { track } from '../../../core/analytics';
import RunStartSheet, { type RunPrefs } from '../components/RunStartSheet';
import { getRun, startRun } from '../data/liveRun';
import { planSteps } from '../domain/run';

const REPEAT_COUNTS = Array.from({ length: 50 }, (_, i) => i + 1);

type Nav = NativeStackNavigationProp<EnduranceStackParamList, 'WorkoutBuilder'>;
type Route = RouteProp<EnduranceStackParamList, 'WorkoutBuilder'>;

/** Onde a etapa em edição fica: bloco i, e etapa j dentro da repetição. */
type Editing = { step: WorkoutStep; block: number; inner: number | null; isNew: boolean };

// Montar treino: nome, totais, gráfico e etapas (com blocos de repetição).
export default function WorkoutBuilderScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const ownCtx = useTrainingContext();
  // Treinador montando para um aluno: alvos em % pelos limiares do aluno, grava no calendário dele.
  const student = params?.student;
  const [studentCtx, setStudentCtx] = useState<Context | null>(null);
  const ctx = student ? studentCtx ?? ownCtx : ownCtx;
  const [prescribed, setPrescribed] = useState<WorkoutBlock[] | null>(null);
  const [activity, setActivity] = useState<ActivityDetail | null>(null);
  // Duas visões: treino da biblioteca (id) ou cópia agendada num dia (plannedId), independentes.
  const plannedId = params?.plannedId;
  const [id, setId] = useState<string | undefined>(params?.id);
  // Rascunho importado: preenche o treino. Com keepDraft, salvar grava de volta no rascunho (revisão).
  const draft = params?.draft ? getDraft(params.draft) : null;
  const keepDraft = !!draft && !!params?.keepDraft;
  const [name, setName] = useState(draft?.name ?? '');
  const [blocks, setBlocks] = useState<WorkoutBlock[]>(draft?.steps ?? []);
  const [loading, setLoading] = useState(!!params?.id || !!plannedId);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [countFor, setCountFor] = useState<number | null>(null);
  // Só na cópia agendada: dia e se foi marcado como feito à mão.
  const [plannedDay, setPlannedDay] = useState<DayKey | null>(null);
  const [done, setDone] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [runSheet, setRunSheet] = useState(false);
  const [moving, setMoving] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const nameRef = useRef<TextInput>(null);
  const dirty = useRef(false);
  const leaving = useRef(false);
  const mode = keepDraft ? 'draft' : student ? 'student' : draft ? 'draft' : plannedId ? 'planned' : params?.id ? 'library' : 'new';

  useEffect(() => {
    track('builder_open', { mode, fromDay: !!params?.day });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!student) return;
    // Rascunho importado para o aluno pode vir sem dia: só precisa dos limiares dele.
    const day = params?.day ?? (keepDraft ? todayKey() : null);
    if (!day) return;
    fetchStudentEndurance(student.id, day, day)
      .then((d) => {
        setStudentCtx(d.ctx);
        const p = plannedId ? d.planned.find((x) => x.id === plannedId) : null;
        if (p) {
          setName(p.workout.name);
          setBlocks(p.workout.steps);
          setPlannedDay(p.day);
          setDone(!!p.doneAt);
          setPrescribed(p.prescribed);
        }
      })
      .catch((e) => {
        console.warn('fetchStudentEndurance falhou', e);
        Alert.alert('Não foi possível carregar o treino.');
      })
      .finally(() => setLoading(false));
    if (params?.activityId)
      fetchStudentActivity(student.id, params.activityId)
        .then(setActivity)
        .catch((e) => console.warn('fetchStudentActivity falhou', e));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student?.id, plannedId]);

  useEffect(() => {
    if (student) return;
    if (!params?.id && !plannedId) return;
    const load = plannedId
      ? fetchPlanned(plannedId).then((p) => {
          if (p) {
            setPlannedDay(p.day);
            setDone(!!p.doneAt);
          }
          return p?.workout ?? null;
        })
      : fetchWorkout(params!.id!);
    load
      .then((w) => {
        if (w) {
          setName(w.name);
          setBlocks(w.steps);
        }
      })
      .catch((e) => {
        console.warn('fetchWorkout falhou', e);
        Alert.alert('Não foi possível carregar o treino.');
      })
      .finally(() => setLoading(false));
  }, [params?.id, plannedId]);

  // Sair com alterações não salvas pede confirmação (botão voltar e gesto).
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (leaving.current) return;
        if (!dirty.current) {
          track('builder_leave', { mode, dirty: false });
          return;
        }
        e.preventDefault();
        Alert.alert('Descartar alterações?', undefined, [
          { text: 'Continuar editando', style: 'cancel' },
          {
            text: 'Descartar',
            style: 'destructive',
            onPress: () => {
              track('builder_leave', { mode, dirty: true });
              navigation.dispatch(e.data.action);
            },
          },
        ]);
      }),
    [navigation],
  );

  // Tira o foco do título antes de abrir a folha, senão o iOS devolve o foco a ele ao fechar.
  function openEditor(e: Editing) {
    nameRef.current?.blur();
    setEditing(e);
  }

  function update(next: WorkoutBlock[]) {
    dirty.current = true;
    setBlocks(next);
  }

  function commitStep(step: WorkoutStep) {
    if (!editing) return;
    const { block, inner, isNew } = editing;
    const next = blocks.slice();
    if (inner === null) {
      if (isNew) next.push(step);
      else next[block] = step;
    } else {
      const r = next[block];
      if (isRepeat(r)) {
        const steps = r.steps.slice();
        if (isNew) steps.push(step);
        else steps[inner] = step;
        next[block] = { ...r, steps };
      }
    }
    update(next);
    setEditing(null);
  }

  function deleteStep() {
    if (!editing) return;
    const { block, inner } = editing;
    const next = blocks.slice();
    if (inner === null) next.splice(block, 1);
    else {
      const r = next[block];
      if (isRepeat(r)) {
        const steps = r.steps.filter((_, j) => j !== inner);
        if (steps.length) next[block] = { ...r, steps };
        else next.splice(block, 1);
      }
    }
    update(next);
    setEditing(null);
  }

  function addStep() {
    track('builder_add_step', { mode, n: blocks.length });
    openEditor({ step: defaultStep(blocks.length === 0 ? 600 : 300), block: blocks.length, inner: null, isNew: true });
  }

  function addRepeat() {
    update([...blocks, defaultRepeat()]);
  }

  function setCount(i: number, n: number) {
    const r = blocks[i];
    if (!isRepeat(r)) return;
    const next = blocks.slice();
    next[i] = { ...r, count: n };
    update(next);
  }

  // Excluir a repetição fica no próprio item aberto (painel do número de vezes), com confirmação.
  function removeRepeat(i: number) {
    Alert.alert('Excluir repetição?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: () => {
          setCountFor(null);
          update(blocks.filter((_, k) => k !== i));
        },
      },
    ]);
  }

  /** Salva sem sair da tela. Retorna o id, ou null se falhou. */
  async function persist(): Promise<string | null> {
    if (!blocks.length || saving) return null;
    setSaving(true);
    try {
      const cleaned = blocks.map((b) => (isRepeat(b) ? { ...b, count: Math.max(1, b.count) } : b));
      const finalName = name.trim() || 'Novo treino';
      let savedId: string;
      if (keepDraft) {
        updateDraft(params!.draft!, { name: finalName, steps: cleaned });
        savedId = params!.draft!;
      } else if (student) {
        const day = plannedDay ?? params?.day;
        if (!day) throw new Error('Sem dia');
        // Treino novo montado para o aluno também fica na biblioteca do treinador, como no próprio calendário.
        if (!plannedId) await saveWorkout({ name: finalName, steps: cleaned });
        const p = await saveStudentPlanned(student, { id: plannedId, day, name: finalName, steps: cleaned }, ctx);
        savedId = p.id;
      } else if (plannedId) {
        await updatePlanned(plannedId, { name: finalName, steps: cleaned });
        savedId = plannedId;
      } else {
        savedId = await saveWorkout({ id, name: finalName, steps: cleaned });
        if (!id && params?.day)
          await scheduleWorkoutOnDays({ templateId: savedId, name: finalName, steps: cleaned }, [params.day]);
        setId(savedId);
      }
      setBlocks(cleaned);
      dirty.current = false;
      track('builder_save', { mode, blocks: cleaned.length, fromDay: !!params?.day });
      return savedId;
    } catch (e) {
      console.warn('saveWorkout falhou', e);
      Alert.alert('Não foi possível salvar o treino.');
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function save() {
    if (await persist()) {
      leaving.current = true;
      navigation.goBack();
    }
  }

  // Exclui só a cópia agendada; o treino da biblioteca continua.
  function removeFromDay() {
    if (!plannedId) return;
    Alert.alert('Excluir do dia?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            if (student) await deleteStudentPlanned(student, plannedId);
            else await unscheduleWorkout(plannedId);
            leaving.current = true;
            navigation.goBack();
          } catch (e) {
            console.warn('unscheduleWorkout falhou', e);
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
            await deleteWorkout(id);
            leaving.current = true;
            navigation.goBack();
          } catch (e) {
            console.warn('deleteWorkout falhou', e);
            Alert.alert('Não foi possível excluir o treino.');
          }
        },
      },
    ]);
  }

  // Agendar pelo treino da biblioteca: cópia independente em cada dia escolhido.
  async function scheduleOn(days: DayKey[]) {
    const templateId = id;
    if (!templateId) return;
    try {
      const cleaned = blocks.map((b) => (isRepeat(b) ? { ...b, count: Math.max(1, b.count) } : b));
      await scheduleWorkoutOnDays({ templateId, name: name.trim() || 'Novo treino', steps: cleaned }, days);
      setScheduling(false);
      setToast({
        text: days.length > 1 ? `Agendado em ${days.length} dias` : `Agendado: ${formatDayText(days[0])}`,
        action: 'Ver',
        onAction: () => {
          navigation.popToTop();
          navigation.getParent()?.navigate('CalendarTab', { screen: 'Calendar', params: { day: days[0] } });
        },
      });
    } catch (e) {
      console.warn('scheduleWorkoutOnDays falhou', e);
      Alert.alert('Não foi possível agendar o treino.');
    }
  }

  // Reagendar: muda só o dia da cópia agendada (alterações não salvas continuam na tela).
  async function moveTo(days: DayKey[]) {
    const day = days[0];
    if (!plannedId || !day) return;
    try {
      if (student) await moveStudentPlanned(student, plannedId, day, ctx);
      else await movePlanned(plannedId, day);
      track('reschedule_done', { module: 'endurance', coach: !!student, from: plannedDay, to: day });
      setPlannedDay(day);
      setMoving(false);
      setToast({
        text: `Movido para ${formatDayText(day)}`,
        action: 'Ver',
        onAction: () => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          if (student) (navigation as any).popTo('StudentCalendar', { student, day });
          // Aberto pelo Calendário: volta a ele levando o dia novo (popToTop + navigate não entregava o dia).
          else if (navigation.getState().routes.some((r) => r.name === 'Calendar')) navigation.popTo('Calendar', { day });
          else {
            navigation.popToTop();
            navigation.getParent()?.navigate('CalendarTab', { screen: 'Calendar', params: { day } });
          }
        },
      });
    } catch (e) {
      console.warn('movePlanned falhou', e);
      Alert.alert('Não foi possível reagendar o treino.');
    }
  }

  async function toggleDone() {
    if (!plannedId) return;
    const next = !done;
    setDone(next);
    try {
      await setPlannedDone(plannedId, next);
    } catch (e) {
      console.warn('setPlannedDone falhou', e);
      setDone(!next);
      Alert.alert('Não foi possível salvar.');
    }
  }

  const t = totals(blocks, ctx);
  // O aluno pode mudar o treino que o treinador mandou; o treinador vê que mudou.
  const altered = !!student && !!prescribed && JSON.stringify(prescribed) !== JSON.stringify(blocks) && !dirty.current;
  const kinds = inferKinds(blocks, ctx);
  const canSave = blocks.length > 0 && !saving;
  // Treino da biblioteca (salvo ou recém-montado) tem Agendar; a cópia do dia e o rascunho importado não.
  const canSchedule = !plannedId && !keepDraft && !params?.day && blocks.length > 0;
  // Iniciar pelo celular: treino da biblioteca, ou o do dia de hoje ainda não feito.
  const canRun =
    !student && blocks.length > 0 && (canSchedule || (!!plannedId && plannedDay === todayKey() && !done && !activity));
  const hasCta = canSchedule || canRun;

  async function openRun() {
    nameRef.current?.blur();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (getRun()) return (navigation as any).navigate('Run');
    if ((dirty.current || (!id && !plannedId)) && !(await persist())) return;
    track('run_sheet_open', { planned: !!plannedId });
    setRunSheet(true);
  }

  async function beginRun(prefs: RunPrefs) {
    setRunSheet(false);
    const ok = await startRun({
      workoutName: name.trim() || 'Novo treino',
      plannedId: plannedId ?? null,
      steps: planSteps(blocks, ctx),
      ...prefs,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (ok) (navigation as any).navigate('Run');
    else Alert.alert('Não foi possível iniciar o treino.');
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <BackButton onPress={() => navigation.goBack()} />
        <Pressable onPress={save} disabled={!canSave} hitSlop={12}>
          {saving ? (
            <ActivityIndicator color={colors.primaryText} />
          ) : (
            <Text style={[styles.save, !canSave && { opacity: 0.35 }]}>Salvar</Text>
          )}
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.primaryText} style={{ marginTop: spacing.xxxl }} />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + (hasCta ? 110 : spacing.xxxl) }}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {plannedDay ?? params?.day ? (
            // Treino agendado ainda não feito: tocar na data abre o Reagendar.
            <Pressable
              disabled={!plannedId || !plannedDay || done || !!activity}
              onPress={() => {
                nameRef.current?.blur();
                setMoving(true);
              }}
              style={({ pressed }) => [styles.dayPress, pressed && { opacity: 0.7 }]}
              hitSlop={8}
            >
              <Text style={styles.day}>
                {formatDayLine((plannedDay ?? params?.day)!)}
                {student ? ` · ${student.name.toUpperCase()}` : ''}
              </Text>
            </Pressable>
          ) : null}
          <TextInput
            ref={nameRef}
            style={styles.name}
            value={name}
            onChangeText={(v) => {
              dirty.current = true;
              setName(v);
            }}
            placeholder="NOVO TREINO"
            placeholderTextColor={colors.textHint}
            selectionColor={colors.primaryText}
            maxLength={80}
            autoCorrect={false}
            autoCapitalize="sentences"
          />

          <View style={styles.totals}>
            <Total
              label="TEMPO"
              value={t.hasSeconds ? `${t.secondsEstimated ? '~' : ''}${formatClock(t.seconds)}` : '—'}
            />
            <Total
              label="DISTÂNCIA"
              value={t.hasMeters && t.meters > 0 ? formatPlannedKm(t) : '—'}
            />
          </View>

          {activity ? (
            <DoneCard
              activity={activity}
              planned={t}
              altered={altered}
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              onOpen={() => (navigation as any).navigate('StudentActivity', { id: activity.id, student })}
            />
          ) : altered ? (
            <Text style={styles.altered}>ALTERADO PELO ALUNO</Text>
          ) : null}
          {activity ? <Text style={styles.plannedLabel}>PLANEJADO</Text> : null}

          {blocks.length > 0 && (
            <View style={styles.chartCard}>
              <WorkoutChart steps={blocks} ctx={ctx} height={96} />
            </View>
          )}

          {draft?.imageUri ? (
            <Pressable onPress={() => setShowOriginal(true)} style={styles.original}>
              <OriginalThumb uri={draft.imageUri} />
              <Text style={styles.originalLabel}>ORIGINAL</Text>
            </Pressable>
          ) : null}

          {blocks.map((b, i) =>
            isRepeat(b) ? (
              <View key={b.id} style={styles.repeat}>
                <View style={styles.repeatHeader}>
                  <Pressable
                    style={styles.countRow}
                    hitSlop={10}
                    onPress={() => {
                      nameRef.current?.blur();
                      setCountFor(i);
                    }}
                  >
                    <Text style={styles.count}>{b.count}</Text>
                    <Text style={styles.countX}>×</Text>
                  </Pressable>
                </View>
                {b.steps.map((s, j) => (
                  <StepRow
                    key={s.id}
                    step={s}
                    kind={kinds[s.id]}
                    ctx={ctx}
                    onPress={() => openEditor({ step: s, block: i, inner: j, isNew: false })}
                  />
                ))}
                <Pressable
                  style={styles.repeatAdd}
                  hitSlop={6}
                  onPress={() => openEditor({ step: defaultStep(60), block: i, inner: b.steps.length, isNew: true })}
                >
                  <Text style={styles.repeatAddText}>+ Etapa</Text>
                </Pressable>
              </View>
            ) : (
              <StepRow
                key={b.id}
                step={b}
                kind={kinds[b.id]}
                ctx={ctx}
                onPress={() => openEditor({ step: b, block: i, inner: null, isNew: false })}
              />
            ),
          )}

          <View style={styles.addRow}>
            <Pressable style={styles.addBtn} onPress={addStep}>
              <Text style={styles.addText}>+ Etapa</Text>
            </Pressable>
            <Pressable style={styles.addBtn} onPress={addRepeat}>
              <Text style={styles.addText}>+ Repetição</Text>
            </Pressable>
          </View>

          {plannedId && plannedDay && plannedDay <= todayKey() && !student ? (
            <Pressable
              style={({ pressed }) => [styles.doneBtn, done ? styles.doneBtnOn : styles.doneBtnOff, pressed && { opacity: 0.7 }]}
              onPress={toggleDone}
            >
              <Text style={[styles.doneText, done && styles.doneTextOn]}>{done ? '✓ Feito' : 'Marcar como feito'}</Text>
            </Pressable>
          ) : null}
          {plannedId ? (
            <DangerButton
              label="Excluir"
              onPress={removeFromDay}
              style={plannedDay && plannedDay <= todayKey() ? styles.deleteAfterDone : undefined}
            />
          ) : (
            id && (
              <DangerButton label="Excluir treino" onPress={remove} />
            )
          )}
        </ScrollView>
      )}

      {hasCta && !loading ? (
        <View style={[styles.ctaWrap, { paddingBottom: insets.bottom + spacing.md }]}>
          <View style={styles.ctaRow}>
            {canSchedule ? (
              <Pressable
                style={({ pressed }) => [canRun ? styles.ctaAlt : [styles.cta, { flex: 1 }], pressed && { opacity: 0.7 }]}
                disabled={saving}
                onPress={async () => {
                  nameRef.current?.blur();
                  // Treino novo ou alterado: salva na biblioteca antes de escolher os dias.
                  if ((dirty.current || !id) && !(await persist())) return;
                  setScheduling(true);
                }}
              >
                <Text style={canRun ? styles.ctaAltText : styles.ctaText}>Agendar</Text>
              </Pressable>
            ) : null}
            {canRun ? (
              <Pressable
                style={({ pressed }) => [styles.cta, { flex: 1 }, pressed && { opacity: 0.7 }]}
                disabled={saving}
                onPress={() => void openRun()}
              >
                <Text style={styles.ctaText}>Iniciar</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
      <RunStartSheet visible={runSheet} onClose={() => setRunSheet(false)} onStart={(p) => void beginRun(p)} />
      <ActionToast toast={toast} bottom={insets.bottom + 84} onHide={() => setToast(null)} />
      <ScheduleSheet
        visible={scheduling}
        name={name.trim() || 'Novo treino'}
        onClose={() => setScheduling(false)}
        onConfirm={scheduleOn}
      />
      {plannedDay ? (
        <ScheduleSheet
          visible={moving}
          name={name.trim() || 'Novo treino'}
          moveFrom={plannedDay}
          onClose={() => setMoving(false)}
          onConfirm={moveTo}
        />
      ) : null}

      <StepEditorSheet
        step={editing?.step ?? null}
        isNew={editing?.isNew ?? false}
        ctx={ctx}
        onDone={commitStep}
        onDelete={deleteStep}
        onClose={() => setEditing(null)}
      />
      <WheelPanel
        visible={countFor !== null}
        onClose={() => setCountFor(null)}
        destructive={countFor !== null ? { label: 'Excluir repetição', onPress: () => removeRepeat(countFor) } : undefined}
      >
        {countFor !== null && isRepeat(blocks[countFor]) && (
          <WheelColumn
            value={(blocks[countFor] as RepeatBlock).count}
            values={REPEAT_COUNTS}
            unit="×"
            onChange={(n) => setCount(countFor, n)}
          />
        )}
      </WheelPanel>
      {draft?.imageUri ? (
        <Modal visible={showOriginal} transparent animationType="fade" onRequestClose={() => setShowOriginal(false)}>
          <Pressable style={styles.originalFull} onPress={() => setShowOriginal(false)}>
            <Image source={{ uri: draft.imageUri }} style={StyleSheet.absoluteFill} resizeMode="contain" />
          </Pressable>
        </Modal>
      ) : null}
    </View>
  );
}

export function Total({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ marginRight: spacing.xxl }}>
      <Text style={styles.totalLabel}>{label}</Text>
      <Text style={styles.totalValue}>{value}</Text>
    </View>
  );
}

export function StepRow({
  step,
  kind,
  ctx,
  onPress,
}: {
  step: WorkoutStep;
  kind: StepKind;
  ctx: Context;
  onPress?: () => void;
}) {
  const resolved = resolvedLabel(step.target, ctx);
  // Segundo valor da etapa: o tempo dado junto com a distância, ou o calculado pelo pace do alvo.
  const d = step.duration;
  const derived = derivedDuration(d, step.target, ctx);
  const second =
    d.type === 'distance' && d.seconds
      ? { text: formatClock(d.seconds), exact: true }
      : derived
        ? {
            text: `${derived.exact ? '' : '~'}${derived.kind === 'time' ? formatClock(derived.value) : formatDistance(Math.round(derived.value / 10) * 10)}`,
            exact: derived.exact,
          }
        : null;
  const strong = kind === 'active';
  const soft = kind === 'recovery';
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.step, pressed && { opacity: 0.7 }]}>
      <View style={[styles.stepBar, { opacity: strong ? 1 : soft ? 0.3 : 0.5 }]} />
      <View style={{ flex: 1 }}>
        {step.name ? (
          <Text style={styles.stepName} numberOfLines={1}>
            {step.name.toUpperCase()}
          </Text>
        ) : null}
        <Text style={styles.stepLine} numberOfLines={2}>
          <Text style={styles.stepMono}>{durationLabel(step.duration)}</Text>
          {second ? (
            <>
              <Text style={styles.dot}> · </Text>
              <Text style={[styles.stepMono, !second.exact && styles.estimated]}>{second.text}</Text>
            </>
          ) : null}
          <Text style={styles.dot}> · </Text>
          {targetLabel(step.target)}
        </Text>
      </View>
      {resolved ? <Text style={styles.resolved}>{resolved}</Text> : null}
    </Pressable>
  );
}

const mono = 'DMMono_400Regular';

/** Miniatura da imagem importada mostrando o topo (onde costuma estar o título do treino). */
function OriginalThumb({ uri }: { uri: string }) {
  const [ratio, setRatio] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    Image.getSize(uri, (w, h) => setRatio(h / w), () => setRatio(null));
  }, [uri]);
  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {ratio && width ? (
        <Image source={{ uri }} style={{ width, height: width * ratio }} />
      ) : (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      )}
    </View>
  );
}

/** Realizado (corrida do aluno no dia) sobre o planejado: valores do relógio, e o planejado embaixo em cinza. */
function DoneCard({
  activity,
  planned,
  altered,
  onOpen,
}: {
  activity: ActivityDetail;
  planned: ReturnType<typeof totals>;
  altered: boolean;
  onOpen: () => void;
}) {
  const plannedKm = planned.hasMeters && planned.meters > 0 ? formatPlannedKm(planned) : '';
  const plannedTime = planned.hasSeconds ? formatClock(planned.seconds) : '';
  const plannedPace =
    planned.hasSeconds && planned.hasMeters && planned.meters > 0
      ? formatPaceFromSpeed(planned.meters / planned.seconds)
      : '';
  const items: [string, string, string][] = [
    ['DISTÂNCIA', activity.distanceM ? `${formatKm(activity.distanceM)} km` : '—', plannedKm],
    ['TEMPO', formatDuration(activity.durationS), plannedTime],
    ['PACE', formatPaceFromSpeed(activity.avgSpeedMps), plannedPace],
    ['FC MÉDIA', formatInt(activity.avgHr), ''],
    ['ELEVAÇÃO', activity.elevationGainM != null ? `${formatInt(activity.elevationGainM)} m` : '—', ''],
    ['LAPS', String(activity.laps.length || '—'), ''],
  ];
  return (
    <Pressable onPress={onOpen} style={({ pressed }) => [styles.doneCard, pressed && { opacity: 0.7 }]}>
      <View style={styles.doneHead}>
        <Text style={styles.doneLabel}>REALIZADO</Text>
        {altered ? <Text style={styles.alteredInline}>ALTERADO PELO ALUNO</Text> : null}
      </View>
      <View style={styles.doneGrid}>
        {items.map(([label, value, sub]) => (
          <View key={label} style={styles.doneItem}>
            <Text style={styles.doneItemLabel}>{label}</Text>
            <Text style={styles.doneItemValue} numberOfLines={1}>
              {value}
            </Text>
            <Text style={styles.doneItemSub}>{sub}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.doneOpen}>Ver corrida ›</Text>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  doneCard: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, marginBottom: spacing.lg },
  doneHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  doneLabel: { fontFamily: mono, fontSize: 13, letterSpacing: 2, color: colors.primaryText, ...labelTag },
  alteredInline: { fontFamily: mono, fontSize: 10, letterSpacing: 1.5, color: colors.textSubtle },
  altered: { fontFamily: mono, fontSize: 11, letterSpacing: 2, color: colors.textSubtle, marginBottom: spacing.md },
  plannedLabel: { fontFamily: mono, fontSize: 13, letterSpacing: 2, color: colors.primaryText, marginBottom: spacing.md, ...labelTag },
  doneGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md },
  doneItem: { width: '33.33%' },
  doneItemLabel: { fontFamily: mono, fontSize: 11, letterSpacing: 1.5, color: colors.primaryText },
  doneItemValue: { fontFamily: mono, fontSize: 18, color: colors.text, marginTop: 2 },
  doneItemSub: { fontFamily: mono, fontSize: 12, color: colors.textSubtle, minHeight: 14 },
  doneOpen: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.primaryText, textAlign: 'right', marginTop: spacing.md },
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 48 },
  save: { fontFamily: 'DMSans_500Medium', fontSize: 17, color: colors.primaryText, ...actionText },
  name: { ...headings.screenTitle, paddingVertical: 0 },
  totals: { flexDirection: 'row', marginTop: spacing.sm, marginBottom: spacing.lg },
  totalLabel: { fontFamily: mono, fontSize: 12, letterSpacing: 3, color: colors.primaryText },
  totalValue: { fontFamily: mono, fontSize: 22, color: colors.text, marginTop: 2 },
  original: {
    height: 120,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    marginBottom: spacing.md,
  },
  originalLabel: {
    position: 'absolute',
    right: 10,
    bottom: 8,
    fontFamily: 'DMMono_400Regular',
    fontSize: 11,
    letterSpacing: 2,
    // Etiqueta escura sobre a foto: verde neon nos dois temas.
    color: darkColors.primaryText,
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  originalFull: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)' },
  chartCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    paddingBottom: 10,
    marginBottom: spacing.md,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    marginBottom: spacing.sm,
  },
  stepBar: { width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: colors.primaryGraphic },
  stepName: { fontFamily: mono, fontSize: 12, letterSpacing: 3, color: colors.textMuted, marginBottom: 4 },
  stepLine: { fontFamily: 'DMSans_400Regular', fontSize: 16, color: colors.text },
  stepMono: { fontFamily: mono },
  estimated: { color: colors.textMuted },
  dot: { color: colors.textSubtle },
  resolved: { fontFamily: mono, fontSize: 13, color: colors.textSubtle },
  repeat: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingBottom: 0,
    marginBottom: spacing.sm,
  },
  repeatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingBottom: spacing.sm,
  },
  countRow: { flexDirection: 'row', alignItems: 'center' },
  count: { fontFamily: mono, fontSize: 20, color: colors.primaryText, padding: 0, minWidth: 14 },
  countX: { fontFamily: mono, fontSize: 20, color: colors.primaryText },
  repeatAdd: { alignItems: 'center', paddingTop: spacing.xs, paddingBottom: spacing.md },
  repeatAddText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.textMuted },
  addRow: { flexDirection: 'row', gap: 10, marginTop: spacing.xs },
  addBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  addText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.text },
  deleteAfterDone: { marginTop: 10 },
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
  day: headings.dayLine,
  dayPress: { alignSelf: 'flex-start' },
  doneBtn: { marginTop: spacing.xxxl, borderRadius: 14, paddingVertical: 13, alignItems: 'center', borderWidth: 1 },
  doneBtnOff: { backgroundColor: colors.primary, borderColor: colors.primary },
  doneBtnOn: { borderColor: colors.primaryBorder },
  doneText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.onPrimary },
  doneTextOn: { color: colors.primaryText },
}));
