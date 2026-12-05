import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { colors, spacing, typography } from '../../../core/theme';
import {
  ageFrom,
  fetchAthleteProfile,
  formatDate,
  formatDecimal,
  formatPace,
  INVALID,
  maskDate,
  maskDecimal,
  maskInteger,
  maskPace,
  parseDate,
  parseDecimal,
  parseInteger,
  parsePace,
  saveAthleteProfile,
  type Sex,
} from '../data/athleteProfile';

type Form = {
  birthDate: string;
  sex: Sex | null;
  weight: string;
  height: string;
  maxHr: string;
  thresholdHr: string;
  thresholdPace: string;
};

const EMPTY_FORM: Form = { birthDate: '', sex: null, weight: '', height: '', maxHr: '', thresholdHr: '', thresholdPace: '' };

const inRange = (n: number | null, min: number, max: number) => n === null || (!Number.isNaN(n) && n >= min && n <= max);

// Card do perfil do atleta: dados físicos e limiares, todos opcionais e editáveis.
export default function AthleteProfileCard() {
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    fetchAthleteProfile()
      .then((p) =>
        setForm({
          birthDate: formatDate(p.birthDate),
          sex: p.sex,
          weight: formatDecimal(p.weightKg),
          height: p.heightCm?.toString() ?? '',
          maxHr: p.maxHr?.toString() ?? '',
          thresholdHr: p.thresholdHr?.toString() ?? '',
          thresholdPace: formatPace(p.thresholdPaceSPerKm),
        }),
      )
      .catch(() => setMessage({ text: 'Não foi possível carregar o perfil.', error: true }))
      .finally(() => setLoading(false));
  }, []);

  function set<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setDirty(true);
    setMessage(null);
  }

  const birth = parseDate(form.birthDate);
  const age = birth && birth !== INVALID ? ageFrom(birth) : null;

  async function save() {
    const weight = parseDecimal(form.weight);
    const height = parseInteger(form.height);
    const max = parseInteger(form.maxHr);
    const thr = parseInteger(form.thresholdHr);
    const pace = parsePace(form.thresholdPace);

    const fail = (text: string) => setMessage({ text, error: true });
    if (birth === INVALID) return fail('Data de nascimento inválida.');
    if (!inRange(weight, 25, 250)) return fail('Peso deve estar entre 25 e 250 kg.');
    if (!inRange(height, 100, 230)) return fail('Altura deve estar entre 100 e 230 cm.');
    if (!inRange(max, 100, 250)) return fail('FC máxima deve estar entre 100 e 250 bpm.');
    if (!inRange(thr, 80, 240)) return fail('FC de limiar deve estar entre 80 e 240 bpm.');
    if (max !== null && thr !== null && thr > max) return fail('A FC de limiar não pode passar da FC máxima.');
    if (!inRange(pace, 120, 1200)) return fail('Pace de limiar inválido.');

    setSaving(true);
    try {
      await saveAthleteProfile({
        birthDate: birth,
        sex: form.sex,
        weightKg: weight,
        heightCm: height,
        maxHr: max,
        thresholdHr: thr,
        thresholdPaceSPerKm: pace,
      });
      setDirty(false);
      setMessage({ text: 'Perfil salvo.' });
    } catch {
      fail('Não foi possível salvar. Tente de novo.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>PERFIL DO ATLETA</Text>
      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
      ) : (
        <>
          <Field
            label="Nascimento"
            unit={age !== null ? `${age} anos` : ''}
            value={form.birthDate}
            onChangeText={(v) => set('birthDate', maskDate(v))}
            placeholder="DD/MM/AAAA"
            maxLength={10}
            wide
          />
          <View style={[styles.field, styles.fieldBorder]}>
            <Text style={styles.fieldLabel}>Sexo</Text>
            <View style={styles.segment}>
              {(['male', 'female'] as const).map((s) => {
                const active = form.sex === s;
                return (
                  <TouchableOpacity
                    key={s}
                    style={[styles.segmentItem, active && styles.segmentItemActive]}
                    onPress={() => set('sex', active ? null : s)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                      {s === 'male' ? 'Masculino' : 'Feminino'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
          <Field label="Peso" unit="kg" value={form.weight} onChangeText={(v) => set('weight', maskDecimal(v))} keyboardType="decimal-pad" maxLength={5} />
          <Field label="Altura" unit="cm" value={form.height} onChangeText={(v) => set('height', maskInteger(v))} maxLength={3} />

          <View style={styles.groupGap} />

          <Field label="FC máxima" unit="bpm" value={form.maxHr} onChangeText={(v) => set('maxHr', maskInteger(v))} maxLength={3} />
          <Field label="FC de limiar" unit="bpm" value={form.thresholdHr} onChangeText={(v) => set('thresholdHr', maskInteger(v))} maxLength={3} />
          <Field label="Pace de limiar" unit="min/km" value={form.thresholdPace} onChangeText={(v) => set('thresholdPace', maskPace(v))} maxLength={5} last />

          {message && <Text style={[styles.message, message.error && styles.error]}>{message.text}</Text>}

          {dirty && (
            <TouchableOpacity style={styles.button} onPress={save} disabled={saving}>
              {saving ? <ActivityIndicator color={colors.background} /> : <Text style={styles.buttonText}>Salvar</Text>}
            </TouchableOpacity>
          )}
        </>
      )}
    </View>
  );
}

function Field(props: {
  label: string;
  unit: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  keyboardType?: 'number-pad' | 'decimal-pad';
  maxLength: number;
  wide?: boolean;
  last?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.field, !props.last && styles.fieldBorder]}>
      <Text style={styles.fieldLabel}>{props.label}</Text>
      <View style={[styles.inputRow, focused && styles.inputRowFocused]}>
        <TextInput
          style={[styles.input, props.wide && styles.inputWide]}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          value={props.value}
          onChangeText={props.onChangeText}
          placeholder={props.placeholder ?? '—'}
          placeholderTextColor={colors.textMuted}
          keyboardType={props.keyboardType ?? 'number-pad'}
          maxLength={props.maxLength}
          selectionColor={colors.primary}
        />
        <Text style={styles.unit}>{props.unit}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: spacing.lg,
    marginBottom: spacing.xl,
  },
  cardLabel: { ...typography.tiny, fontFamily: 'DMMono_400Regular', letterSpacing: 2, color: colors.primary, marginBottom: spacing.sm },
  field: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.md },
  fieldBorder: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  fieldLabel: { ...typography.label, color: colors.text },
  groupGap: { height: spacing.lg, borderBottomWidth: 0.5, borderBottomColor: colors.border },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: 2,
  },
  inputRowFocused: { borderBottomColor: colors.primary },
  input: { ...typography.mono, color: colors.text, minWidth: 64, textAlign: 'right', padding: 0 },
  inputWide: { minWidth: 128 },
  unit: { ...typography.tiny, fontFamily: 'DMMono_400Regular', color: colors.textMuted, marginLeft: spacing.sm, width: 60 },
  segment: { flexDirection: 'row', borderWidth: 1, borderColor: colors.border, borderRadius: 8, overflow: 'hidden' },
  segmentItem: { paddingVertical: spacing.xs + 2, paddingHorizontal: spacing.md },
  segmentItemActive: { backgroundColor: colors.primary },
  segmentText: { ...typography.small, color: colors.textMuted },
  segmentTextActive: { color: colors.background },
  message: { ...typography.small, color: colors.textMuted, marginTop: spacing.md },
  error: { color: colors.danger },
  button: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  buttonText: { ...typography.label, color: colors.background },
});
