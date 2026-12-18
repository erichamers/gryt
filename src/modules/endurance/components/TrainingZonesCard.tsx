import { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Spinner } from '../../../core/components/Spinner';
import { colors, spacing, typography, labelTag } from '../../../core/theme';
import { formatPace, type ZoneMethods } from '../data/athleteProfile';
import {
  HR_METHODS,
  hrZones,
  PACE_METHODS,
  paceZones,
  vdotFromThresholdPace,
  type Zone,
  type ZoneResult,
} from '../domain/zones';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import { themedStyles } from '../../../core/theme/themedStyles';

type Inputs = { maxHr: number | null; thresholdHr: number | null; thresholdPaceSPerKm: number | null };

// Zonas de FC e de pace calculadas a partir do perfil, cada uma no seu card, com escolha de metodologia.
export default function TrainingZonesCard({
  inputs,
  methods,
  savedMethods,
  onPreview,
  onSave,
  savingSection,
  error,
}: {
  inputs: Inputs;
  methods: ZoneMethods;
  savedMethods: ZoneMethods;
  onPreview: (m: ZoneMethods) => void;
  onSave: (section: 'hr' | 'pace') => void;
  savingSection: 'hr' | 'pace' | null;
  error?: { section: 'hr' | 'pace'; text: string } | null;
}) {
  const hr = hrZones(methods.hr, inputs);
  const pace = paceZones(methods.pace, inputs);
  const vdot =
    methods.pace === 'daniels_vdot' && inputs.thresholdPaceSPerKm
      ? vdotFromThresholdPace(inputs.thresholdPaceSPerKm)
      : null;

  return (
    <>
      <Section
        title="ZONAS DE FC"
        unit="bpm"
        options={HR_METHODS}
        selected={methods.hr}
        onSelect={(id) => onPreview({ ...methods, hr: id })}
        unsaved={methods.hr !== savedMethods.hr}
        saving={savingSection === 'hr'}
        onSave={() => onSave('hr')}
        error={error?.section === 'hr' ? error.text : undefined}
        result={hr}
        format={formatBpmRange}
      />

      <Section
        title="ZONAS DE PACE"
        unit="min/km"
        options={PACE_METHODS}
        selected={methods.pace}
        onSelect={(id) => onPreview({ ...methods, pace: id })}
        unsaved={methods.pace !== savedMethods.pace}
        saving={savingSection === 'pace'}
        onSave={() => onSave('pace')}
        error={error?.section === 'pace' ? error.text : undefined}
        result={pace}
        format={formatPaceRange}
        extra={vdot !== null ? `VDOT ${String(vdot).replace('.', ',')}` : undefined}
      />
    </>
  );
}

function Section<T extends string>(props: {
  title: string;
  unit: string;
  options: { id: T; label: string }[];
  selected: T;
  onSelect: (id: T) => void;
  result: ZoneResult;
  format: (z: Zone) => string;
  extra?: string;
  error?: string;
  unsaved: boolean;
  saving: boolean;
  onSave: () => void;
}) {
  // Largura medida para dividir o seletor em partes exatamente iguais.
  const [segmentWidth, setSegmentWidth] = useState(0);
  const itemWidth = segmentWidth ? (segmentWidth - 2) / props.options.length : undefined;
  return (
    <View style={styles.card}>
      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.cardLabel}>{props.title}</Text>
          {props.extra ? <Text style={styles.extra}>{props.extra}</Text> : null}
        </View>
        <View style={styles.segment} onLayout={(e) => setSegmentWidth(e.nativeEvent.layout.width)}>
          {props.options.map((o) => {
            const active = o.id === props.selected;
            return (
              <TouchableOpacity
                key={o.id}
                style={[styles.segmentItem, { width: itemWidth }, active && styles.segmentItemActive]}
                onPress={() => props.onSelect(o.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]} numberOfLines={1}>
                  {o.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {props.error ? <Text style={styles.error}>{props.error}</Text> : null}
      </View>

      {'zones' in props.result ? (
        props.result.zones.map((z, i, all) => (
          <View key={z.id} style={[styles.row, i < all.length - 1 && styles.rowBorder]}>
            <Text style={styles.zoneId}>{z.id}</Text>
            <Text style={styles.zoneName} numberOfLines={1}>
              {z.name}
            </Text>
            <Text style={styles.range}>{props.format(z)}</Text>
            <Text style={styles.unit}>{props.unit}</Text>
          </View>
        ))
      ) : (
        <View style={styles.row}>
          <Text style={styles.empty}>—</Text>
        </View>
      )}
      {props.unsaved && (
        <TouchableOpacity style={styles.button} onPress={props.onSave} disabled={props.saving}>
          {props.saving ? (
            <Spinner onFill color={colors.onPrimary} />
          ) : (
            <Text style={styles.buttonText}>Salvar</Text>
          )}
        </TouchableOpacity>
      )}
    </View>
  );
}

function formatBpmRange(z: Zone): string {
  if (z.low === null) return `≤ ${z.high}`;
  if (z.high === null) return `≥ ${z.low}`;
  return `${z.low}–${z.high}`;
}

// Pace: low = mais lento, high = mais rápido.
function formatPaceRange(z: Zone): string {
  if (z.low === null) return `≥ ${formatPace(z.high)}`;
  if (z.high === null) return `≤ ${formatPace(z.low)}`;
  return `${formatPace(z.low)}–${formatPace(z.high)}`;
}

const styles = themedStyles(() => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: spacing.lg,
    marginBottom: spacing.xxxl,
  },
  cardLabel: { ...typography.tiny, fontFamily: 'DMMono_400Regular', letterSpacing: 2, color: colors.primaryText, ...labelTag },
  sectionHeader: { marginBottom: spacing.sm, gap: spacing.md },
  extra: { ...typography.tiny, fontFamily: 'DMMono_400Regular', letterSpacing: 1, color: colors.text, marginTop: 2 },
  segment: { flexDirection: 'row', borderWidth: 1, borderColor: colors.border, borderRadius: 8, overflow: 'hidden' },
  segmentItem: { height: 32, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xs },
  segmentItemActive: { backgroundColor: colors.primary },
  segmentText: { ...typography.tiny, color: colors.textMuted, textAlign: 'center' },
  segmentTextActive: { color: colors.onPrimary },
  row: { flexDirection: 'row', alignItems: 'baseline', paddingVertical: spacing.sm + 2 },
  rowBorder: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  zoneId: { ...typography.small, fontFamily: 'DMMono_500Medium', color: colors.primaryText, width: 40 },
  zoneName: { ...typography.small, color: colors.text, flex: 1 },
  range: { ...typography.small, fontFamily: 'DMMono_400Regular', color: colors.text },
  unit: {
    ...typography.tiny,
    fontFamily: 'DMMono_400Regular',
    color: colors.textMuted,
    marginLeft: spacing.sm,
    width: 52,
  },
  error: { ...typography.small, color: colors.danger },
  button: { ...primaryButtonStyle, marginTop: spacing.lg },
  buttonText: primaryButtonText,
  empty: { ...typography.mono, color: colors.textMuted },
}));
