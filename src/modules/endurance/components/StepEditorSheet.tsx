import { useEffect, useMemo, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, labelTag } from '../../../core/theme';
import { maskPace, parsePace } from '../data/athleteProfile';
import DurationWheel from './DurationWheel';
import { WheelColumn, WheelPanel } from '../../../core/components/WheelPanel';
import {
  DEFAULT_STEP_NAME,
  STEP_NAME_MAX,
  formatClock,
  TARGET_TYPES,
  formatPaceS,
  derivedDuration,
  resolveTarget,
  type Context,
  type StepDuration,
  type StepTarget,
  type TargetType,
  type WorkoutStep,
} from '../domain/workout';
import { hrZones, paceZones } from '../domain/zones';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import { themedStyles } from '../../../core/theme/themedStyles';

type Props = {
  step: WorkoutStep | null;
  isNew: boolean;
  ctx: Context;
  onDone: (step: WorkoutStep) => void;
  onDelete: () => void;
  onClose: () => void;
};

// ---------- Máscaras ----------

/** Km com vírgula, até 2 casas. */
function maskKm(input: string): string {
  const t = input.replace('.', ',').replace(/[^\d,]/g, '');
  const [int, ...rest] = t.split(',');
  const dec = rest.join('').slice(0, 2);
  return rest.length ? `${int.slice(0, 3) || '0'},${dec}` : int.slice(0, 3);
}

function parseKm(text: string): number | null {
  const v = Number(text.replace(',', '.'));
  return Number.isFinite(v) && v > 0 ? Math.round(v * 1000) : null;
}

const digits = (max: number) => (t: string) => t.replace(/\D/g, '').slice(0, max);

/** Ids de zona da metodologia atual (mesmo sem perfil preenchido). */
function zoneOptions(kind: 'hr' | 'pace', ctx: Context) {
  const sample = { maxHr: 190, thresholdHr: 170, thresholdPaceSPerKm: 300 };
  const r = kind === 'hr' ? hrZones(ctx.methods.hr, sample) : paceZones(ctx.methods.pace, sample);
  return 'zones' in r ? r.zones.map((z) => z.id) : [];
}

// ---------- Estado do formulário ----------

// Duração: tempo e distância. O atleta dá dois de três (tempo, distância, pace) e o terceiro sai calculado.
// Com alvo que não é pace, só um dos dois fica digitado; o outro aparece em cinza quando dá para calcular.
type Draft = {
  name: string;
  lap: boolean;
  /** Tempo digitado (null = não digitado). */
  timeS: number | null;
  /** Distância digitada ('' = não digitada). */
  km: string;
  /** Qual dos dois foi digitado por último (o outro sai quando o pace é digitado). */
  last: 'time' | 'km';
  /** Pace calculado de tempo + distância (alvo Pace). */
  paceCalc: boolean;
  target: TargetType;
  low: string;
  high: string;
  zone: string;
};

function toDraft(s: WorkoutStep): Draft {
  const d = s.duration;
  const t = s.target;
  let low = '';
  let high = '';
  let zone = '';
  if (t.type === 'pace') {
    // Pace: primeiro o mais lento, como se lê no TrainingPeaks.
    low = formatPaceS(t.high);
    high = formatPaceS(t.low);
  } else if (t.type === 'hr_zone' || t.type === 'pace_zone') zone = t.zone;
  else if (t.type !== 'open') {
    low = String(t.low);
    high = String(t.high);
  }
  const both = d.type === 'distance' && !!d.seconds && t.type === 'pace';
  return {
    name: s.name,
    lap: d.type === 'lap',
    timeS: d.type === 'time' ? d.seconds : both && d.type === 'distance' ? d.seconds! : null,
    km: d.type === 'distance' ? String(d.meters / 1000).replace('.', ',') : '',
    last: d.type === 'time' ? 'time' : 'km',
    paceCalc: both,
    target: t.type,
    low: both ? '' : low,
    high: both ? '' : high,
    zone,
  };
}

/** Pace calculado de tempo + distância, em s/km. */
function calcPace(f: Draft): number | null {
  const m = parseKm(f.km);
  return f.paceCalc && f.timeS && m ? Math.round(f.timeS / (m / 1000)) : null;
}

function buildDuration(f: Draft): StepDuration | null {
  if (f.lap) return { type: 'lap' };
  const m = parseKm(f.km);
  if (m && f.timeS && f.paceCalc) return { type: 'distance', meters: m, seconds: f.timeS };
  if (m) return { type: 'distance', meters: m };
  return f.timeS ? { type: 'time', seconds: f.timeS } : null;
}

function buildTarget(f: Draft): StepTarget | null {
  const t = f.target;
  if (f.paceCalc) {
    const p = calcPace(f);
    return p ? { type: 'pace', low: p, high: p } : null;
  }
  if (t === 'open') return { type: 'open' };
  if (t === 'hr_zone' || t === 'pace_zone') return f.zone ? { type: t, zone: f.zone } : null;
  const parse = (s: string) => {
    if (!s) return null;
    const v = t === 'pace' ? parsePace(s) : Number(s);
    return v !== null && Number.isFinite(v) && v > 0 ? v : null;
  };
  let a = parse(f.low);
  let b = parse(f.high);
  if (a === null && b === null) return null;
  a ??= b;
  b ??= a;
  const low = Math.min(a!, b!);
  const high = Math.max(a!, b!);
  if (t === 'hr' && (low < 40 || high > 250)) return null;
  if (t !== 'hr' && t !== 'pace' && high > 200) return null;
  return { type: t, low, high };
}

/** Tira o valor digitado há mais tempo (fica só o último). */
function keepLast(f: Draft): Partial<Draft> {
  return f.last === 'time' ? { km: '' } : { timeS: null };
}

const UNITS: Partial<Record<TargetType, string>> = {
  hr: 'bpm',
  pace: '/km',
  pct_max_hr: '%',
  pct_threshold_hr: '%',
  pct_threshold_pace: '%',
};

const TARGET_INDEXES = TARGET_TYPES.map((_, i) => i);

// Folha de baixo para editar uma etapa: nome, duração (tempo, distância ou lap) e alvo (sempre faixa).
export default function StepEditorSheet({ step, isNew, ctx, onDone, onDelete, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [f, setF] = useState<Draft | null>(step ? toDraft(step) : null);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [targetOpen, setTargetOpen] = useState(false);
  const [keyboard, setKeyboard] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    setF(step ? toDraft(step) : null);
    setWheelOpen(false);
    setTargetOpen(false);
  }, [step]);

  const set = (patch: Partial<Draft>) => setF((prev) => (prev ? { ...prev, ...patch } : prev));

  const duration = f ? buildDuration(f) : null;
  const target = f ? buildTarget(f) : null;
  const valid = !!duration && !!target;

  // Tempo ou distância que falta, calculado pelo pace do alvo (cinza).
  const derived = useMemo(
    () => (duration && target && f && !f.paceCalc ? derivedDuration(duration, target, ctx) : null),
    [duration, target, f, ctx],
  );
  const paceCalcText = f ? (calcPace(f) ? formatPaceS(calcPace(f)!) : '') : '';

  const preview = useMemo(() => {
    if (!target || target.type === 'open') return '';
    const r = resolveTarget(target, ctx);
    if (!r) return '';
    if (target.type === 'hr' || target.type === 'pace') return '';
    if (r.kind === 'hr') return r.low === r.high ? `${r.low} bpm` : `${r.low} – ${r.high} bpm`;
    return r.fast === r.slow ? `${formatPaceS(r.fast)} /km` : `${formatPaceS(r.slow)} – ${formatPaceS(r.fast)} /km`;
  }, [target, ctx]);

  /** Tempo ou distância acabou de ser digitado: com os dois, o pace passa a ser o calculado. */
  function entered(which: 'time' | 'km', patch: Partial<Draft>) {
    if (!f) return;
    const next = { ...f, ...patch, lap: false, last: which };
    const other = which === 'time' ? !!parseKm(next.km) : next.timeS !== null;
    if (other && !next.paceCalc) Object.assign(next, { paceCalc: true, target: 'pace', low: '', high: '', zone: '' });
    setF(next);
  }

  function openTime() {
    if (!f) return;
    if (f.timeS === null) {
      const start = derived?.kind === 'time' ? Math.round(derived.value / 5) * 5 : 300;
      entered('time', { timeS: Math.max(5, start) });
    }
    setWheelOpen(true);
  }

  function changeKm(text: string) {
    if (!f) return;
    const km = maskKm(text);
    if (parseKm(km)) entered('km', { km });
    else if (f.paceCalc) set({ km, paceCalc: false, low: paceCalcText, high: paceCalcText, last: 'time' });
    else set({ km });
  }

  function changePace(which: 'low' | 'high', text: string) {
    if (!f) return;
    const v = maskPace(text);
    if (f.paceCalc) {
      // Digitou o pace com tempo e distância: sai o mais antigo dos dois.
      setF({
        ...f,
        ...keepLast(f),
        paceCalc: false,
        low: which === 'low' ? v : paceCalcText,
        high: which === 'high' ? v : paceCalcText,
      });
    } else set({ [which]: v } as Partial<Draft>);
  }

  function changeTarget(t: TargetType) {
    if (!f || (t === f.target && !f.paceCalc) || (t === 'pace' && f.paceCalc)) return;
    const both = f.timeS !== null && !!parseKm(f.km);
    if (t === 'pace' && both) set({ target: t, paceCalc: true, low: '', high: '', zone: '' });
    else set({ ...(both ? keepLast(f) : {}), target: t, paceCalc: false, low: '', high: '', zone: '' });
  }

  function done() {
    if (!step || !duration || !target || !f) return;
    onDone({ ...step, name: f.name.trim() || DEFAULT_STEP_NAME, duration, target });
  }

  const unit = f ? UNITS[f.target] : undefined;
  const isZone = f?.target === 'hr_zone' || f?.target === 'pace_zone';
  const zones = f && isZone ? zoneOptions(f.target === 'hr_zone' ? 'hr' : 'pace', ctx) : [];
  const rangeMask = digits(3);
  const targetIndex = f ? Math.max(0, TARGET_TYPES.findIndex((t) => t.id === f.target)) : 0;
  const derivedTime = derived?.kind === 'time' ? `${derived.exact ? '' : '~'}${formatClock(derived.value)}` : '';
  const derivedKm =
    derived?.kind === 'distance'
      ? `${derived.exact ? '' : '~'}${(Math.round(derived.value / 10) / 100).toFixed(2).replace('.', ',')}`
      : '';

  return (
    <Modal visible={!!step} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        // A folha nunca passa da área segura do topo; com o teclado aberto, o conteúdo rola.
        style={[styles.fill, { paddingTop: insets.top + spacing.md }]}
      >
        <Pressable style={styles.backdrop} onPress={onClose} />
        {f && (
          <View style={[styles.sheet, { paddingBottom: keyboard ? spacing.md : insets.bottom + spacing.lg }]}>
            <View style={styles.handle} />
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              // Folga para a etiqueta do rótulo (que avança 6 à esquerda no tema claro) não ser cortada.
              style={{ marginHorizontal: -6 }}
              contentContainerStyle={{ paddingHorizontal: 6 }}
            >
              <Text style={styles.label}>NOME</Text>
              <TextInput
                style={styles.nameInput}
                value={f.name}
                onChangeText={(t) => set({ name: t })}
                maxLength={STEP_NAME_MAX}
                autoCapitalize="sentences"
                autoCorrect={false}
                returnKeyType="done"
                selectionColor={colors.primaryText}
              />

              <Text style={styles.label}>DURAÇÃO</Text>
              <View style={styles.durRow}>
                <Pressable
                  onPress={openTime}
                  style={[styles.durBox, wheelOpen && styles.durBoxOn, f.lap && styles.durBoxOff]}
                >
                  <Text style={styles.durLabel}>TEMPO</Text>
                  <Text style={[styles.durValue, f.timeS === null && styles.durValueCalc]} numberOfLines={1}>
                    {f.lap ? '—' : f.timeS !== null ? formatClock(f.timeS) : derivedTime || '—'}
                  </Text>
                </Pressable>
                <View style={[styles.durBox, f.lap && styles.durBoxOff]}>
                  <Text style={styles.durLabel}>DISTÂNCIA</Text>
                  <TextInput
                    style={styles.durInput}
                    value={f.lap ? '' : f.km}
                    onChangeText={changeKm}
                    onFocus={() => f.lap && set({ lap: false })}
                    keyboardType="decimal-pad"
                    placeholder={f.lap ? '—' : derivedKm || '—'}
                    placeholderTextColor={colors.textMuted}
                    selectionColor={colors.primaryText}
                  />
                </View>
                <Pressable
                  onPress={() => set({ lap: true, timeS: null, km: '', paceCalc: false })}
                  style={[styles.lapBox, f.lap && styles.lapBoxOn]}
                >
                  <Text style={[styles.lapText, f.lap && styles.lapTextOn]}>Lap</Text>
                </Pressable>
              </View>
              <DurationWheel
                visible={wheelOpen}
                seconds={f.timeS ?? 300}
                onChange={(timeS) => entered('time', { timeS })}
                onClose={() => setWheelOpen(false)}
              />

              <Text style={[styles.label, { marginTop: spacing.xl }]}>ALVO</Text>
              <Pressable onPress={() => setTargetOpen(true)} style={[styles.select, targetOpen && styles.durBoxOn]}>
                <Text style={styles.selectText}>{f.paceCalc ? 'Pace' : TARGET_TYPES[targetIndex].label}</Text>
                <Text style={styles.selectChevron}>▾</Text>
              </Pressable>
              <WheelPanel visible={targetOpen} onClose={() => setTargetOpen(false)}>
                <WheelColumn
                  value={f.paceCalc ? TARGET_TYPES.findIndex((t) => t.id === 'pace') : targetIndex}
                  values={TARGET_INDEXES}
                  unit=""
                  format={(i) => TARGET_TYPES[i].label}
                  onChange={(i) => changeTarget(TARGET_TYPES[i].id)}
                />
              </WheelPanel>
              {isZone && (
                <View style={styles.chips}>
                  {zones.map((z) => (
                    <Chip key={z} label={z} on={f.zone === z} onPress={() => set({ zone: z })} />
                  ))}
                </View>
              )}
              {unit && (
                <View style={styles.inputRow}>
                  <TextInput
                    style={[styles.bigInput, { flex: 1 }, f.paceCalc && styles.calcInput]}
                    value={f.paceCalc ? paceCalcText : f.low}
                    onChangeText={(t) => (f.target === 'pace' ? changePace('low', t) : set({ low: rangeMask(t) }))}
                    keyboardType="number-pad"
                    selectTextOnFocus={f.paceCalc}
                    placeholder={f.target === 'pace' ? '0:00' : '0'}
                    placeholderTextColor={colors.textHint}
                    selectionColor={colors.primaryText}
                  />
                  <Text style={styles.dash}>–</Text>
                  <TextInput
                    style={[styles.bigInput, { flex: 1 }, f.paceCalc && styles.calcInput]}
                    value={f.paceCalc ? paceCalcText : f.high}
                    onChangeText={(t) => (f.target === 'pace' ? changePace('high', t) : set({ high: rangeMask(t) }))}
                    keyboardType="number-pad"
                    selectTextOnFocus={f.paceCalc}
                    placeholder={f.target === 'pace' ? '0:00' : '0'}
                    placeholderTextColor={colors.textHint}
                    selectionColor={colors.primaryText}
                  />
                  <Text style={styles.unit}>{unit}</Text>
                </View>
              )}

              <Text style={styles.preview}>{preview || ' '}</Text>

            </ScrollView>
            {/* Fora da rolagem: o Concluir fica sempre à vista, também acima do teclado. */}
            <Pressable style={[styles.btn, !valid && { opacity: 0.35 }]} disabled={!valid} onPress={done}>
              <Text style={styles.btnText}>Concluir</Text>
            </Pressable>
            {!isNew && !keyboard && (
              <Pressable style={styles.delete} onPress={onDelete} hitSlop={8}>
                <Text style={styles.deleteText}>Excluir etapa</Text>
              </Pressable>
            )}
          </View>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

const mono = 'DMMono_400Regular';

const styles = themedStyles(() => ({
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.screenHorizontal,
    paddingTop: spacing.md,
    maxHeight: '100%',
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  label: { fontFamily: mono, fontSize: 12, letterSpacing: 3, color: colors.primaryText, marginBottom: spacing.sm, ...labelTag },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: spacing.md },
  chip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontFamily: 'DMSans_400Regular', fontSize: 13, color: colors.textMuted },
  chipTextOn: { color: colors.onPrimary },
  seg: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    overflow: 'hidden',
    marginTop: spacing.sm,
  },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: 9 },
  segOn: { backgroundColor: colors.primary },
  segText: { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.textMuted },
  segTextOn: { color: colors.onPrimary },
  nameInput: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    fontFamily: 'DMSans_400Regular',
    fontSize: 18,
    color: colors.text,
    marginBottom: spacing.xl,
  },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bigInput: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    fontFamily: mono,
    fontSize: 24,
    color: colors.text,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  durRow: { flexDirection: 'row', gap: 8, marginTop: spacing.sm },
  durBox: {
    flex: 1,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingTop: 8,
    paddingBottom: 6,
    paddingHorizontal: 12,
  },
  durBoxOn: { borderColor: colors.primaryBorder },
  durBoxOff: { opacity: 0.35 },
  durLabel: { fontFamily: mono, fontSize: 10, letterSpacing: 2, color: colors.textSubtle },
  durValue: { fontFamily: mono, fontSize: 22, color: colors.text, marginTop: 2, paddingVertical: 2 },
  durValueCalc: { color: colors.textMuted },
  durInput: { fontFamily: mono, fontSize: 22, color: colors.text, marginTop: 2, paddingVertical: 2, paddingHorizontal: 0 },
  lapBox: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  lapBoxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  lapText: { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.textMuted },
  lapTextOn: { color: colors.onPrimary },
  select: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: spacing.sm,
  },
  selectText: { flex: 1, fontFamily: 'DMSans_400Regular', fontSize: 17, color: colors.text },
  selectChevron: { fontSize: 13, color: colors.textMuted },
  calcInput: { color: colors.textMuted },
  clockBox: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 10,
    marginTop: spacing.sm,
    alignItems: 'center',
  },
  clockBoxOn: { borderColor: colors.primaryBorder },
  clockText: { fontFamily: mono, fontSize: 24, color: colors.text },
  unit: { fontFamily: mono, fontSize: 14, color: colors.textSubtle, marginTop: spacing.sm, minWidth: 28 },
  dash: { fontFamily: mono, fontSize: 18, color: colors.textSubtle, marginTop: spacing.sm },
  preview: {
    fontFamily: mono,
    fontSize: 15,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  btn: { ...primaryButtonStyle, marginTop: spacing.sm },
  btnText: primaryButtonText,
  delete: { alignItems: 'center', paddingVertical: spacing.lg },
  deleteText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.danger },
}));
