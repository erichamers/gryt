import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors, spacing, typography } from '../../../core/theme';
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

type Inputs = { maxHr: number | null; thresholdHr: number | null; thresholdPaceSPerKm: number | null };

// Zonas de FC e de pace calculadas a partir do perfil, com escolha de metodologia.
export default function TrainingZonesCard({
  inputs,
  methods,
  onChangeMethods,
}: {
  inputs: Inputs;
  methods: ZoneMethods;
  onChangeMethods: (m: ZoneMethods) => void;
}) {
  const hr = hrZones(methods.hr, inputs);
  const pace = paceZones(methods.pace, inputs);
  const vdot =
    methods.pace === 'daniels_vdot' && inputs.thresholdPaceSPerKm
      ? vdotFromThresholdPace(inputs.thresholdPaceSPerKm)
      : null;

  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>ZONAS DE TREINO</Text>

      <Section
        title="FC"
        unit="bpm"
        options={HR_METHODS}
        selected={methods.hr}
        onSelect={(id) => onChangeMethods({ ...methods, hr: id })}
        result={hr}
        format={formatBpmRange}
      />

      <Section
        title="PACE"
        unit="min/km"
        options={PACE_METHODS}
        selected={methods.pace}
        onSelect={(id) => onChangeMethods({ ...methods, pace: id })}
        result={pace}
        format={formatPaceRange}
        extra={vdot !== null ? `VDOT ${String(vdot).replace('.', ',')}` : undefined}
      />
    </View>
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
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>
          {props.title}
          {props.extra ? <Text style={styles.extra}>{`  ·  ${props.extra}`}</Text> : null}
        </Text>
        <View style={styles.segment}>
          {props.options.map((o) => {
            const active = o.id === props.selected;
            return (
              <TouchableOpacity
                key={o.id}
                style={[styles.segmentItem, active && styles.segmentItemActive]}
                onPress={() => props.onSelect(o.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{o.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {'zones' in props.result ? (
        props.result.zones.map((z, i, all) => (
          <View key={z.id} style={[styles.row, i < all.length - 1 && styles.rowBorder]}>
            <Text style={styles.zoneId}>{z.id}</Text>
            <Text style={styles.zoneName} numberOfLines={1}>{z.name}</Text>
            <Text style={styles.range}>{props.format(z)}</Text>
            <Text style={styles.unit}>{props.unit}</Text>
          </View>
        ))
      ) : (
        <View style={styles.row}>
          <Text style={styles.empty}>—</Text>
        </View>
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

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: spacing.lg,
    marginBottom: spacing.xl,
  },
  cardLabel: { ...typography.tiny, fontFamily: 'DMMono_400Regular', letterSpacing: 2, color: colors.primary, marginBottom: spacing.sm },
  section: { marginTop: spacing.md },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  sectionTitle: { ...typography.tiny, fontFamily: 'DMMono_400Regular', letterSpacing: 2, color: colors.textMuted },
  extra: { color: colors.text, letterSpacing: 1 },
  segment: { flexDirection: 'row', borderWidth: 1, borderColor: colors.border, borderRadius: 8, overflow: 'hidden' },
  segmentItem: { paddingVertical: spacing.xs + 1, paddingHorizontal: spacing.sm + 2 },
  segmentItemActive: { backgroundColor: colors.primary },
  segmentText: { ...typography.tiny, color: colors.textMuted },
  segmentTextActive: { color: colors.background },
  row: { flexDirection: 'row', alignItems: 'baseline', paddingVertical: spacing.sm + 2 },
  rowBorder: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  zoneId: { ...typography.small, fontFamily: 'DMMono_500Medium', color: colors.primary, width: 40 },
  zoneName: { ...typography.small, color: colors.text, flex: 1 },
  range: { ...typography.small, fontFamily: 'DMMono_400Regular', color: colors.text },
  unit: { ...typography.tiny, fontFamily: 'DMMono_400Regular', color: colors.textMuted, marginLeft: spacing.sm, width: 52 },
  empty: { ...typography.mono, color: colors.textMuted },
});
