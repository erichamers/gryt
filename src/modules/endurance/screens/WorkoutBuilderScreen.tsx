import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../../../core/theme';
import StepEditorSheet from '../components/StepEditorSheet';
import { WheelColumn, WheelPanel } from '../../../core/components/WheelPanel';
import WorkoutChart from '../components/WorkoutChart';
import { formatDayTitle, todayKey, type DayKey } from '../domain/calendar';
import {
  deleteWorkout,
  fetchPlanned,
  fetchWorkout,
  saveWorkout,
  scheduleWorkoutOnDays,
  setPlannedDone,
  unscheduleWorkout,
  updatePlanned,
} from '../data/workouts';
import {
  defaultRepeat,
  defaultStep,
  durationLabel,
  formatClock,
  formatTotalKm,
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
import type { EnduranceStackParamList } from '../navigation/types';
import { BackButton } from '../../../core/components/BackButton';
import ScheduleSheet from '../../../core/components/ScheduleSheet';
import ActionToast, { type ToastMessage } from '../../../core/components/ActionToast';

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
  const ctx = useTrainingContext();
  // Duas visões: treino da biblioteca (id) ou cópia agendada num dia (plannedId), independentes.
  const plannedId = params?.plannedId;
  const [id, setId] = useState<string | undefined>(params?.id);
  const [templateId, setTemplateId] = useState<string | null>(null);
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
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const nameRef = useRef<TextInput>(null);
  const dirty = useRef(false);
  const leaving = useRef(false);

  useEffect(() => {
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
          setTemplateId(w.templateId ?? null);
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
        if (!dirty.current || leaving.current) return;
        e.preventDefault();
        Alert.alert('Descartar alterações?', undefined, [
          { text: 'Continuar editando', style: 'cancel' },
          { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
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

  function repeatMenu(i: number) {
    const r = blocks[i];
    if (!isRepeat(r)) return;
    Alert.alert(`${r.count}×`, undefined, [
      {
        text: 'Adicionar etapa',
        onPress: () => openEditor({ step: defaultStep(60), block: i, inner: r.steps.length, isNew: true }),
      },
      { text: 'Excluir repetição', style: 'destructive', onPress: () => update(blocks.filter((_, k) => k !== i)) },
      { text: 'Cancelar', style: 'cancel' },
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
    Alert.alert('Excluir treino?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            await unscheduleWorkout(plannedId);
            leaving.current = true;
            navigation.goBack();
          } catch (e) {
            console.warn('unscheduleWorkout falhou', e);
            Alert.alert('Não foi possível remover o treino do dia.');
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
        text: days.length > 1 ? `Agendado em ${days.length} dias` : `Agendado: ${formatDayTitle(days[0])}`,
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
  const kinds = inferKinds(blocks, ctx);
  const canSave = blocks.length > 0 && !saving;
  // Treino da biblioteca (salvo ou recém-montado) tem Agendar; a cópia do dia e o rascunho importado não.
  const canSchedule = !plannedId && !keepDraft && !params?.day && blocks.length > 0;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <BackButton onPress={() => navigation.goBack()} />
        <Pressable onPress={save} disabled={!canSave} hitSlop={12}>
          {saving ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <Text style={[styles.save, !canSave && { opacity: 0.35 }]}>Salvar</Text>
          )}
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xxxl }} />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + (canSchedule ? 110 : spacing.xxxl) }}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {plannedDay ?? params?.day ? (
            <Text style={styles.day}>{formatDayTitle((plannedDay ?? params?.day)!).toUpperCase()}</Text>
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
            selectionColor={colors.primary}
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
              value={t.hasMeters && t.meters > 0 ? `${t.metersEstimated ? '~' : ''}${formatTotalKm(t.meters)}` : '—'}
            />
          </View>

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
                  <Pressable onPress={() => repeatMenu(i)} hitSlop={12}>
                    <Text style={styles.more}>···</Text>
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

          {plannedId && plannedDay && plannedDay <= todayKey() ? (
            <Pressable
              style={({ pressed }) => [styles.doneBtn, done ? styles.doneBtnOn : styles.doneBtnOff, pressed && { opacity: 0.7 }]}
              onPress={toggleDone}
            >
              <Text style={[styles.doneText, done && styles.doneTextOn]}>{done ? '✓ Feito' : 'Marcar como feito'}</Text>
            </Pressable>
          ) : null}
          {plannedId ? (
            <Pressable style={[styles.deleteBtn, plannedDay && plannedDay <= todayKey() && styles.deleteAfterDone]} onPress={removeFromDay}>
              <Text style={styles.deleteText}>Excluir</Text>
            </Pressable>
          ) : (
            id && (
              <Pressable style={styles.deleteBtn} onPress={remove}>
                <Text style={styles.deleteText}>Excluir treino</Text>
              </Pressable>
            )
          )}
        </ScrollView>
      )}

      {canSchedule && !loading ? (
        <View style={[styles.ctaWrap, { paddingBottom: insets.bottom + spacing.md }]}>
          <Pressable
            style={({ pressed }) => [styles.cta, pressed && { opacity: 0.8 }]}
            disabled={saving}
            onPress={async () => {
              nameRef.current?.blur();
              // Treino novo ou alterado: salva na biblioteca antes de escolher os dias.
              if ((dirty.current || !id) && !(await persist())) return;
              setScheduling(true);
            }}
          >
            <Text style={styles.ctaText}>Agendar</Text>
          </Pressable>
        </View>
      ) : null}
      <ActionToast toast={toast} bottom={insets.bottom + 84} onHide={() => setToast(null)} />
      <ScheduleSheet
        visible={scheduling}
        name={name.trim() || 'Novo treino'}
        onClose={() => setScheduling(false)}
        onConfirm={scheduleOn}
      />

      <StepEditorSheet
        step={editing?.step ?? null}
        isNew={editing?.isNew ?? false}
        ctx={ctx}
        onDone={commitStep}
        onDelete={deleteStep}
        onClose={() => setEditing(null)}
      />
      <WheelPanel visible={countFor !== null} onClose={() => setCountFor(null)}>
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

function Total({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ marginRight: spacing.xxl }}>
      <Text style={styles.totalLabel}>{label}</Text>
      <Text style={styles.totalValue}>{value}</Text>
    </View>
  );
}

function StepRow({
  step,
  kind,
  ctx,
  onPress,
}: {
  step: WorkoutStep;
  kind: StepKind;
  ctx: Context;
  onPress: () => void;
}) {
  const resolved = resolvedLabel(step.target, ctx);
  const strong = kind === 'active';
  const soft = kind === 'recovery';
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.step, pressed && { opacity: 0.7 }]}>
      <View style={[styles.stepBar, { opacity: strong ? 1 : soft ? 0.3 : 0.5 }]} />
      <View style={{ flex: 1 }}>
        {step.name ? (
          <Text style={styles.stepName} numberOfLines={1}>
            {step.name.toUpperCase()}
          </Text>
        ) : null}
        <Text style={styles.stepLine} numberOfLines={1}>
          <Text style={styles.stepMono}>{durationLabel(step.duration)}</Text>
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 48 },
  save: { fontFamily: 'DMSans_500Medium', fontSize: 17, color: colors.primary },
  name: { fontFamily: 'BebasNeue_400Regular', fontSize: 38, letterSpacing: 1, color: colors.text, paddingVertical: 0 },
  totals: { flexDirection: 'row', marginTop: spacing.sm, marginBottom: spacing.lg },
  totalLabel: { fontFamily: mono, fontSize: 12, letterSpacing: 3, color: colors.primary },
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
    color: colors.primary,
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
  stepBar: { width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: colors.primary },
  stepName: { fontFamily: mono, fontSize: 12, letterSpacing: 3, color: colors.textMuted, marginBottom: 4 },
  stepLine: { fontFamily: 'DMSans_400Regular', fontSize: 16, color: colors.text },
  stepMono: { fontFamily: mono },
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
  count: { fontFamily: mono, fontSize: 20, color: colors.primary, padding: 0, minWidth: 14 },
  countX: { fontFamily: mono, fontSize: 20, color: colors.primary },
  more: { fontSize: 20, letterSpacing: 2, color: colors.textSubtle },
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
  deleteBtn: {
    marginTop: spacing.xxxl,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  deleteAfterDone: { marginTop: 10 },
  ctaWrap: {
    position: 'absolute',
    left: spacing.screenHorizontal,
    right: spacing.screenHorizontal,
    bottom: 0,
    paddingTop: spacing.md,
    backgroundColor: colors.background,
  },
  cta: { backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  ctaText: { fontFamily: 'DMSans_500Medium', fontSize: 17, color: colors.background },
  day: { fontFamily: mono, fontSize: 12, letterSpacing: 2, color: colors.textSubtle, marginBottom: spacing.xs },
  doneBtn: { marginTop: spacing.xxxl, borderRadius: 14, paddingVertical: 13, alignItems: 'center', borderWidth: 1 },
  doneBtnOff: { backgroundColor: colors.primary, borderColor: colors.primary },
  doneBtnOn: { borderColor: colors.primary },
  doneText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.background },
  doneTextOn: { color: colors.primary },
  deleteText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.danger },
});
