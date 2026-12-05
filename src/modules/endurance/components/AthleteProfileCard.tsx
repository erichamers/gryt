import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { colors, spacing, typography } from '../../../core/theme';
import {
  fetchAthleteProfile,
  formatPace,
  maskPace,
  parseBpm,
  parsePace,
  saveAthleteProfile,
} from '../data/athleteProfile';

// Card do perfil do atleta: FC máxima, FC de limiar e pace de limiar, editáveis.
export default function AthleteProfileCard() {
  const [maxHr, setMaxHr] = useState('');
  const [thresholdHr, setThresholdHr] = useState('');
  const [thresholdPace, setThresholdPace] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    fetchAthleteProfile()
      .then((p) => {
        setMaxHr(p.maxHr?.toString() ?? '');
        setThresholdHr(p.thresholdHr?.toString() ?? '');
        setThresholdPace(formatPace(p.thresholdPaceSPerKm));
      })
      .catch(() => setMessage({ text: 'Não foi possível carregar o perfil.', error: true }))
      .finally(() => setLoading(false));
  }, []);

  const edit = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    setDirty(true);
    setMessage(null);
  };

  async function save() {
    const max = parseBpm(maxHr);
    const thr = parseBpm(thresholdHr);
    const pace = parsePace(thresholdPace);
    if (Number.isNaN(max) || (max !== null && (max < 100 || max > 250))) {
      return setMessage({ text: 'FC máxima deve estar entre 100 e 250 bpm.', error: true });
    }
    if (Number.isNaN(thr) || (thr !== null && (thr < 80 || thr > 240))) {
      return setMessage({ text: 'FC de limiar deve estar entre 80 e 240 bpm.', error: true });
    }
    if (max !== null && thr !== null && thr > max) {
      return setMessage({ text: 'A FC de limiar não pode passar da FC máxima.', error: true });
    }
    if (Number.isNaN(pace) || (pace !== null && (pace < 120 || pace > 1200))) {
      return setMessage({ text: 'Pace de limiar inválido. Digite só os números, ex.: 428 para 4:28.', error: true });
    }
    setSaving(true);
    try {
      await saveAthleteProfile({ maxHr: max, thresholdHr: thr, thresholdPaceSPerKm: pace });
      setDirty(false);
      setMessage({ text: 'Perfil salvo.' });
    } catch {
      setMessage({ text: 'Não foi possível salvar. Tente de novo.', error: true });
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
          <Field label="FC máxima" unit="bpm" value={maxHr} onChangeText={edit(setMaxHr)} placeholder="—" keyboardType="number-pad" />
          <Field label="FC de limiar" unit="bpm" value={thresholdHr} onChangeText={edit(setThresholdHr)} placeholder="—" keyboardType="number-pad" />
          <Field label="Pace de limiar" unit="min/km" value={thresholdPace} onChangeText={(v) => edit(setThresholdPace)(maskPace(v))} placeholder="—" keyboardType="number-pad" last />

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
  placeholder: string;
  keyboardType: 'number-pad';
  last?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.field, !props.last && styles.fieldBorder]}>
      <Text style={styles.fieldLabel}>{props.label}</Text>
      <View style={[styles.inputRow, focused && styles.inputRowFocused]}>
        <TextInput
          style={styles.input}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          value={props.value}
          onChangeText={props.onChangeText}
          placeholder={props.placeholder}
          placeholderTextColor={colors.textMuted}
          keyboardType={props.keyboardType}
          maxLength={5}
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
  inputRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: 2,
  },
  inputRowFocused: { borderBottomColor: colors.primary },
  input: { ...typography.mono, color: colors.text, minWidth: 64, textAlign: 'right', padding: 0 },
  unit: { ...typography.tiny, fontFamily: 'DMMono_400Regular', color: colors.textMuted, marginLeft: spacing.sm, width: 52 },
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
