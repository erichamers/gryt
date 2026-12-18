import { useEffect, useRef, useState, type RefObject } from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { colors, spacing, typography, labelTag } from '../../../core/theme';
import {
  fetchAthleteProfile,
  formatPace,
  maskPace,
  parseBpm,
  parsePace,
  saveAthleteProfile,
  saveZoneMethods,
  DEFAULT_METHODS,
  type ZoneMethods,
} from '../data/athleteProfile';
import TrainingZonesCard from './TrainingZonesCard';
import { TourTarget, tourScroll } from '../../../core/tour/tour';
import { onProfileFocus } from '../data/firstSteps';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import { themedStyles } from '../../../core/theme/themedStyles';

// Card do perfil do atleta: FC máxima, FC de limiar e pace de limiar, editáveis.
// Com studentId: o treinador editando o perfil do aluno. onDirtyChange avisa a tela de alterações não salvas.
export default function AthleteProfileCard({
  studentId,
  onDirtyChange,
  tourId,
}: {
  studentId?: string;
  onDirtyChange?: (dirty: boolean) => void;
  /** Passo do tour que destaca só o card dos limiares (sem as zonas embaixo). */
  tourId?: string;
} = {}) {
  const [maxHr, setMaxHr] = useState('');
  const [thresholdHr, setThresholdHr] = useState('');
  const [thresholdPace, setThresholdPace] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    error?: boolean;
  } | null>(null);
  const [dirty, setDirty] = useState(false);
  // methods = o que está selecionado na tela (pré-visualização); savedMethods = o que está no banco.
  const [methods, setMethods] = useState<ZoneMethods>(DEFAULT_METHODS);
  const [savedMethods, setSavedMethods] = useState<ZoneMethods>(DEFAULT_METHODS);
  const [savingSection, setSavingSection] = useState<'hr' | 'pace' | null>(null);
  // "Sua FC e seu pace" dos primeiros passos: volta o Perfil ao topo e põe o cursor em FC máxima.
  const maxHrRef = useRef<TextInput>(null);
  useEffect(() => {
    if (studentId) return;
    return onProfileFocus(() => {
      tourScroll('profile', -100000);
      // O card pode ainda estar carregando: tenta até o campo existir.
      let tries = 0;
      const tryFocus = () => {
        if (maxHrRef.current) maxHrRef.current.focus();
        else if (++tries < 15) setTimeout(tryFocus, 200);
      };
      setTimeout(tryFocus, 350);
    });
  }, [studentId]);
  const [zonesError, setZonesError] = useState<{ section: 'hr' | 'pace'; text: string } | null>(null);

  useEffect(() => {
    fetchAthleteProfile(studentId)
      .then(({ profile: p, methods: m }) => {
        setMethods(m);
        setSavedMethods(m);
        setMaxHr(p.maxHr?.toString() ?? '');
        setThresholdHr(p.thresholdHr?.toString() ?? '');
        setThresholdPace(formatPace(p.thresholdPaceSPerKm));
      })
      .catch(() =>
        setMessage({
          text: 'Não foi possível carregar o perfil.',
          error: true,
        }),
      )
      .finally(() => setLoading(false));
  }, [studentId]);

  const methodsDirty = methods.hr !== savedMethods.hr || methods.pace !== savedMethods.pace;
  useEffect(() => onDirtyChange?.(dirty || methodsDirty), [dirty, methodsDirty, onDirtyChange]);

  const edit = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    setDirty(true);
    setMessage(null);
  };

  // Valores válidos digitados até agora: as zonas acompanham a edição em tempo real.
  const live = (v: number | null, min: number, max: number) =>
    v !== null && !Number.isNaN(v) && v >= min && v <= max ? v : null;
  const liveInputs = {
    maxHr: live(parseBpm(maxHr), 100, 250),
    thresholdHr: live(parseBpm(thresholdHr), 80, 240),
    thresholdPaceSPerKm: live(parsePace(thresholdPace), 120, 1200),
  };

  // Trocar a metodologia só pré-visualiza as zonas; grava no banco ao tocar em Salvar do card.
  function previewMethods(next: ZoneMethods) {
    setMethods(next);
    setZonesError(null);
  }

  async function saveMethod(section: 'hr' | 'pace') {
    const next = { ...savedMethods, [section]: methods[section] } as ZoneMethods;
    setSavingSection(section);
    setZonesError(null);
    try {
      await saveZoneMethods(next, studentId);
      setSavedMethods(next);
    } catch (e) {
      const err = e as { code?: string; message?: string };
      console.warn('saveZoneMethods falhou', err?.code, err?.message, e);
      setZonesError({
        section,
        text: __DEV__ && err?.code ? `Não foi possível salvar (${err.code}).` : 'Não foi possível salvar.',
      });
    } finally {
      setSavingSection(null);
    }
  }

  async function save() {
    const max = parseBpm(maxHr);
    const thr = parseBpm(thresholdHr);
    const pace = parsePace(thresholdPace);
    if (Number.isNaN(max) || (max !== null && (max < 100 || max > 250))) {
      return setMessage({
        text: 'FC máxima deve estar entre 100 e 250 bpm.',
        error: true,
      });
    }
    if (Number.isNaN(thr) || (thr !== null && (thr < 80 || thr > 240))) {
      return setMessage({
        text: 'FC de limiar deve estar entre 80 e 240 bpm.',
        error: true,
      });
    }
    if (max !== null && thr !== null && thr > max) {
      return setMessage({
        text: 'A FC de limiar não pode passar da FC máxima.',
        error: true,
      });
    }
    if (Number.isNaN(pace) || (pace !== null && (pace < 120 || pace > 1200))) {
      return setMessage({
        text: 'Pace de limiar inválido.',
        error: true,
      });
    }
    setSaving(true);
    try {
      await saveAthleteProfile({
        maxHr: max,
        thresholdHr: thr,
        thresholdPaceSPerKm: pace,
      }, studentId);
      setDirty(false);
      setMessage({ text: 'Perfil salvo.' });
    } catch {
      setMessage({
        text: 'Não foi possível salvar.',
        error: true,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <TourTarget id={tourId ?? 'athlete-profile'} trimBottom={spacing.xxxl}>
      <View style={styles.card}>
        <Text style={styles.cardLabel}>PERFIL DO ATLETA</Text>
        {loading ? (
          <ActivityIndicator color={colors.primaryText} style={{ marginVertical: spacing.lg }} />
        ) : (
          <>
            <Field
              label="FC máxima"
              inputRef={maxHrRef}
              unit="bpm"
              value={maxHr}
              onChangeText={edit(setMaxHr)}
              placeholder="—"
              keyboardType="number-pad"
            />
            <Field
              label="FC de limiar"
              unit="bpm"
              value={thresholdHr}
              onChangeText={edit(setThresholdHr)}
              placeholder="—"
              keyboardType="number-pad"
            />
            <Field
              label="Pace de limiar"
              unit="min/km"
              value={thresholdPace}
              onChangeText={(v) => edit(setThresholdPace)(maskPace(v))}
              placeholder="—"
              keyboardType="number-pad"
              last
            />

            {message && <Text style={[styles.message, message.error && styles.error]}>{message.text}</Text>}

            {dirty && (
              <TouchableOpacity style={styles.button} onPress={save} disabled={saving}>
                {saving ? (
                  <ActivityIndicator color={colors.onPrimary} />
                ) : (
                  <Text style={styles.buttonText}>Salvar</Text>
                )}
              </TouchableOpacity>
            )}
          </>
        )}
      </View>
      </TourTarget>
      {!loading && (
        <TrainingZonesCard
          inputs={liveInputs}
          methods={methods}
          savedMethods={savedMethods}
          onPreview={previewMethods}
          onSave={saveMethod}
          savingSection={savingSection}
          error={zonesError}
        />
      )}
    </>
  );
}

function Field(props: {
  label: string;
  inputRef?: RefObject<TextInput | null>;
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
          ref={props.inputRef}
          style={styles.input}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          value={props.value}
          onChangeText={props.onChangeText}
          placeholder={props.placeholder}
          placeholderTextColor={colors.textMuted}
          keyboardType={props.keyboardType}
          maxLength={5}
          selectionColor={colors.primaryText}
        />
        <Text style={styles.unit}>{props.unit}</Text>
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: spacing.lg,
    marginBottom: spacing.xxxl,
  },
  cardLabel: {
    ...typography.tiny,
    fontFamily: 'DMMono_400Regular',
    letterSpacing: 2,
    color: colors.primaryText,
    marginBottom: spacing.sm,
    ...labelTag,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
  },
  fieldBorder: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  fieldLabel: { ...typography.label, color: colors.text },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    borderBottomWidth: 1,
    borderBottomColor: 'transparent', // sublinhado só aparece ao editar (verde)
    paddingBottom: 2,
  },
  inputRowFocused: { borderBottomColor: colors.primaryBorder },
  input: {
    ...typography.mono,
    color: colors.text,
    minWidth: 64,
    textAlign: 'right',
    padding: 0,
  },
  unit: {
    ...typography.tiny,
    fontFamily: 'DMMono_400Regular',
    color: colors.textMuted,
    marginLeft: spacing.sm,
    width: 52,
  },
  message: {
    ...typography.small,
    color: colors.textMuted,
    marginTop: spacing.md,
  },
  error: { color: colors.danger },
  button: { ...primaryButtonStyle, marginTop: spacing.lg },
  buttonText: primaryButtonText,
}));
