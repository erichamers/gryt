import { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../../../core/theme';
import { maskPace, parsePace } from '../data/athleteProfile';
import {
  DEFAULT_STEP_NAME,
  STEP_NAME_MAX,
  TARGET_TYPES,
  formatClock,
  formatPaceS,
  resolveTarget,
  type Context,
  type StepDuration,
  type StepTarget,
  type TargetType,
  type WorkoutStep,
} from '../domain/workout';
import { hrZones, paceZones } from '../domain/zones';

type Props = {
  step: WorkoutStep | null;
  isNew: boolean;
  ctx: Context;
  onDone: (step: WorkoutStep) => void;
  onDelete: () => void;
  onClose: () => void;
};

type DurType = StepDuration['type'];

// ---------- Máscaras ----------

/** Só dígitos; o ":" entra sozinho. "300" → "3:00", "10000" → "1:00:00". */
function maskClock(input: string): string {
  const d = input
    .replace(/\D/g, '')
    .replace(/^0+(?=\d)/, '')
    .slice(0, 6);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, -2)}:${d.slice(-2)}`;
  return `${d.slice(0, -4)}:${d.slice(-4, -2)}:${d.slice(-2)}`;
}

function parseClock(text: string): number | null {
  const parts = text.split(':').map(Number);
  if (!text || parts.some((p) => !Number.isFinite(p))) return null;
  const s = parts.reduce((acc, p) => acc * 60 + p, 0);
  return s > 0 ? s : null;
}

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

type Draft = {
  name: string;
  durType: DurType;
  time: string;
  km: string;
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
  return {
    name: s.name,
    durType: d.type,
    time: d.type === 'time' ? formatClock(d.seconds) : '',
    km: d.type === 'distance' ? String(d.meters / 1000).replace('.', ',') : '',
    target: t.type,
    low,
    high,
    zone,
  };
}

function buildDuration(f: Draft): StepDuration | null {
  if (f.durType === 'lap') return { type: 'lap' };
  if (f.durType === 'time') {
    const s = parseClock(f.time);
    return s ? { type: 'time', seconds: s } : null;
  }
  const m = parseKm(f.km);
  return m ? { type: 'distance', meters: m } : null;
}

function buildTarget(f: Draft): StepTarget | null {
  const t = f.target;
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

const UNITS: Partial<Record<TargetType, string>> = {
  hr: 'bpm',
  pace: '/km',
  pct_max_hr: '%',
  pct_threshold_hr: '%',
  pct_threshold_pace: '%',
};

// Folha de baixo para editar uma etapa: tipo, duração e alvo (sempre faixa).
export default function StepEditorSheet({ step, isNew, ctx, onDone, onDelete, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [f, setF] = useState<Draft | null>(step ? toDraft(step) : null);

  useEffect(() => {
    setF(step ? toDraft(step) : null);
  }, [step]);

  const set = (patch: Partial<Draft>) => setF((prev) => (prev ? { ...prev, ...patch } : prev));

  const duration = f ? buildDuration(f) : null;
  const target = f ? buildTarget(f) : null;
  const valid = !!duration && !!target;

  const preview = useMemo(() => {
    if (!target || target.type === 'open') return '';
    const r = resolveTarget(target, ctx);
    if (!r) return '';
    if (target.type === 'hr' || target.type === 'pace') return '';
    if (r.kind === 'hr') return r.low === r.high ? `${r.low} bpm` : `${r.low} – ${r.high} bpm`;
    return r.fast === r.slow ? `${formatPaceS(r.fast)} /km` : `${formatPaceS(r.slow)} – ${formatPaceS(r.fast)} /km`;
  }, [target, ctx]);

  function changeTarget(t: TargetType) {
    if (!f || t === f.target) return;
    set({ target: t, low: '', high: '', zone: '' });
  }

  function done() {
    if (!step || !duration || !target || !f) return;
    onDone({ ...step, name: f.name.trim() || DEFAULT_STEP_NAME, duration, target });
  }

  const unit = f ? UNITS[f.target] : undefined;
  const isZone = f?.target === 'hr_zone' || f?.target === 'pace_zone';
  const zones = f && isZone ? zoneOptions(f.target === 'hr_zone' ? 'hr' : 'pace', ctx) : [];
  const rangeMask = f?.target === 'pace' ? maskPace : digits(3);
  const rangeKeyboard: KeyboardTypeOptions = 'number-pad';

  return (
    <Modal visible={!!step} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        {f && (
          <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
            <View style={styles.handle} />
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.label}>NOME</Text>
              <TextInput
                style={styles.nameInput}
                value={f.name}
                onChangeText={(t) => set({ name: t })}
                maxLength={STEP_NAME_MAX}
                autoCapitalize="sentences"
                autoCorrect={false}
                returnKeyType="done"
                selectionColor={colors.primary}
              />

              <Text style={styles.label}>DURAÇÃO</Text>
              <View style={styles.seg}>
                {(
                  [
                    ['time', 'Tempo'],
                    ['distance', 'Distância'],
                    ['lap', 'Lap'],
                  ] as [DurType, string][]
                ).map(([id, label]) => (
                  <Pressable
                    key={id}
                    style={[styles.segItem, f.durType === id && styles.segOn]}
                    onPress={() => set({ durType: id })}
                  >
                    <Text style={[styles.segText, f.durType === id && styles.segTextOn]}>{label}</Text>
                  </Pressable>
                ))}
              </View>
              {f.durType === 'time' && (
                <TextInput
                  style={styles.bigInput}
                  value={f.time}
                  onChangeText={(t) => set({ time: maskClock(t) })}
                  keyboardType="number-pad"
                  placeholder="0:00"
                  placeholderTextColor={colors.textHint}
                  selectionColor={colors.primary}
                />
              )}
              {f.durType === 'distance' && (
                <View style={styles.inputRow}>
                  <TextInput
                    style={[styles.bigInput, { flex: 1 }]}
                    value={f.km}
                    onChangeText={(t) => set({ km: maskKm(t) })}
                    keyboardType="decimal-pad"
                    placeholder="0,00"
                    placeholderTextColor={colors.textHint}
                    selectionColor={colors.primary}
                  />
                  <Text style={styles.unit}>km</Text>
                </View>
              )}

              <Text style={[styles.label, { marginTop: spacing.xl }]}>ALVO</Text>
              <View style={styles.chips}>
                {TARGET_TYPES.map((t) => (
                  <Chip key={t.id} label={t.label} on={f.target === t.id} onPress={() => changeTarget(t.id)} />
                ))}
              </View>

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
                    style={[styles.bigInput, { flex: 1 }]}
                    value={f.low}
                    onChangeText={(t) => set({ low: rangeMask(t) })}
                    keyboardType={rangeKeyboard}
                    placeholder={f.target === 'pace' ? '0:00' : '0'}
                    placeholderTextColor={colors.textHint}
                    selectionColor={colors.primary}
                  />
                  <Text style={styles.dash}>–</Text>
                  <TextInput
                    style={[styles.bigInput, { flex: 1 }]}
                    value={f.high}
                    onChangeText={(t) => set({ high: rangeMask(t) })}
                    keyboardType={rangeKeyboard}
                    placeholder={f.target === 'pace' ? '0:00' : '0'}
                    placeholderTextColor={colors.textHint}
                    selectionColor={colors.primary}
                  />
                  <Text style={styles.unit}>{unit}</Text>
                </View>
              )}

              <Text style={styles.preview}>{preview || ' '}</Text>

              <Pressable style={[styles.btn, !valid && { opacity: 0.35 }]} disabled={!valid} onPress={done}>
                <Text style={styles.btnText}>Concluir</Text>
              </Pressable>
              {!isNew && (
                <Pressable style={styles.delete} onPress={onDelete} hitSlop={8}>
                  <Text style={styles.deleteText}>Excluir etapa</Text>
                </Pressable>
              )}
            </ScrollView>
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
    maxHeight: '92%',
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  label: { fontFamily: mono, fontSize: 12, letterSpacing: 3, color: colors.primary, marginBottom: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: spacing.md },
  chip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontFamily: 'DMSans_400Regular', fontSize: 13, color: colors.textMuted },
  chipTextOn: { color: colors.background },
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
  segTextOn: { color: colors.background },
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
  unit: { fontFamily: mono, fontSize: 14, color: colors.textSubtle, marginTop: spacing.sm, minWidth: 28 },
  dash: { fontFamily: mono, fontSize: 18, color: colors.textSubtle, marginTop: spacing.sm },
  preview: {
    fontFamily: mono,
    fontSize: 15,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.lg,
  },
  btn: { backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  btnText: { fontFamily: 'DMSans_500Medium', fontSize: 17, color: colors.background },
  delete: { alignItems: 'center', paddingVertical: spacing.lg },
  deleteText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.danger },
});
