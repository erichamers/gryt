import { useEffect, useRef, useState } from 'react';
import { track } from '../../../core/analytics';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Spinner } from '../../../core/components/Spinner';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, spacing, typography, labelTag } from '../../../core/theme';
import { formatDayLine } from '../../../core/format/dayLine';
import { BackButton } from '../../../core/components/BackButton';
import TableRow from '../../../core/components/TableRow';
import { WheelColumn, WheelPanel } from '../../../core/components/WheelPanel';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import WorkoutCard from '../components/WorkoutCard';
import { getDoneDraft, type ImportedRun } from '../data/workoutImport';
import { fetchActivitiesBetween, saveImportedRun } from '../data/activities';
import { notifyActivitiesChanged } from '../data/activityEvents';
import { fetchPlannedBetween, type PlannedWorkout } from '../data/workouts';
import { activityDayKey, keyOf, todayKey, type DayKey } from '../domain/calendar';
import { formatDuration, formatInt, formatKm, formatPaceFromSpeed } from '../domain/format';
import { useTrainingContext } from '../hooks/useTrainingContext';
import type { EnduranceStackParamList } from '../navigation/types';
import { themedStyles } from '../../../core/theme/themedStyles';

type Nav = NativeStackNavigationProp<EnduranceStackParamList, 'ImportRun'>;

type Field = 'date' | 'distance' | 'time' | 'avgHr' | 'maxHr' | 'elevation' | 'cadence';

const range = (from: number, to: number, step = 1) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
const pad = (n: number) => String(n).padStart(2, '0');

const DAYS_BACK = range(0, 89);
const HOURS = range(0, 23);
const MINUTES = range(0, 59);
const KM = range(0, 99);
const CENTS = range(0, 99);
const HR = range(60, 230);
const ELEVATION = range(0, 1500);
const CADENCE = range(100, 220);
const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

function addDays(key: DayKey, n: number): DayKey {
  const [y, m, d] = key.split('-').map(Number);
  const x = new Date(y, m - 1, d + n);
  return keyOf(x.getFullYear(), x.getMonth(), x.getDate());
}

function daysBetween(a: DayKey, b: DayKey): number {
  const ms = (k: DayKey) => {
    const [y, m, d] = k.split('-').map(Number);
    return new Date(y, m - 1, d).getTime();
  };
  return Math.round((ms(b) - ms(a)) / 86400000);
}

// Prévia de uma corrida feita lida de um print (Strava ou outro app): confere, corrige e salva como corrida do dia.
export default function ImportRunScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const ctx = useTrainingContext();
  const today = todayKey();
  const [run, setRun] = useState<ImportedRun | null>(() => {
    const d = getDoneDraft();
    return d ? { ...d, day: d.day > today ? today : d.day } : null;
  });
  const [name, setName] = useState(run?.name ?? '');
  const [editing, setEditing] = useState<Field | null>(null);
  const [saving, setSaving] = useState(false);
  const [planned, setPlanned] = useState<PlannedWorkout | null>(null);
  const saved = useRef(false);

  // Sair sem salvar descarta o que a IA leu.
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (saved.current || !run) return;
        e.preventDefault();
        Alert.alert('Descartar corrida lida?', undefined, [
          { text: 'Continuar', style: 'cancel' },
          {
            text: 'Descartar',
            style: 'destructive',
            onPress: () => {
              track('import_run_discard');
              navigation.dispatch(e.data.action);
            },
          },
        ]);
      }),
    [navigation, run],
  );

  // Treino agendado no dia que esta corrida vai contar como feito (pareia por ordem, como no calendário).
  const day = run?.day;
  useEffect(() => {
    if (!day) return;
    let alive = true;
    const from = new Date(`${addDays(day, -1)}T00:00:00Z`).toISOString();
    const to = new Date(`${addDays(day, 2)}T00:00:00Z`).toISOString();
    Promise.all([fetchPlannedBetween(day, day), fetchActivitiesBetween(from, to)])
      .then(([list, runs]) => {
        if (!alive) return;
        const already = runs.filter((a) => activityDayKey(a.startTime, a.utcOffsetS) === day).length;
        setPlanned(list[already] ?? null);
      })
      .catch((e) => console.warn('treino do dia falhou', e));
    return () => {
      alive = false;
    };
  }, [day]);

  if (!run) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <BackButton onPress={() => navigation.goBack()} />
      </View>
    );
  }

  const set = (patch: Partial<ImportedRun>) => setRun((r) => (r ? { ...r, ...patch } : r));
  const [hh, mm] = (run.time ?? '12:00').split(':').map(Number);
  const speed = run.distanceM && run.durationS ? run.distanceM / run.durationS : null;
  const canSave = !!run.distanceM && !!run.durationS && !saving;

  async function save() {
    if (!run || !canSave) return;
    setSaving(true);
    try {
      const id = await saveImportedRun({ ...run, name: name.trim() || null });
      saved.current = true;
      track('import_run_save');
      notifyActivitiesChanged();
      navigation.replace('ActivityDetail', { id });
    } catch (e) {
      console.warn('salvar corrida importada falhou', e);
      Alert.alert('Não foi possível salvar a corrida.');
      setSaving(false);
    }
  }

  const close = () => setEditing(null);
  const clear = (patch: Partial<ImportedRun>) => ({
    label: 'Remover',
    onPress: () => {
      set(patch);
      close();
    },
  });
  const total = run.durationS ?? 0;
  const km = Math.floor((run.distanceM ?? 0) / 1000);
  const cents = Math.round(((run.distanceM ?? 0) % 1000) / 10);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <BackButton onPress={() => navigation.goBack()} />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: spacing.xl }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Pressable onPress={() => setEditing('date')} hitSlop={8} style={({ pressed }) => pressed && { opacity: 0.7 }}>
          <Text style={styles.day}>{formatDayLine(run.day, `${pad(hh)}:${pad(mm)}`)}</Text>
        </Pressable>
        <TextInput
          style={styles.title}
          value={name}
          onChangeText={setName}
          placeholder="CORRIDA"
          placeholderTextColor={colors.textHint}
          selectionColor={colors.primaryText}
          maxLength={60}
          autoCorrect={false}
          multiline
          submitBehavior="blurAndSubmit"
          returnKeyType="done"
        />

        <Pressable onPress={() => setEditing('distance')} style={({ pressed }) => [styles.hero, pressed && { opacity: 0.7 }]}>
          <Text style={[styles.heroValue, !run.distanceM && styles.heroEmpty]}>
            {run.distanceM ? formatKm(run.distanceM) : '0,00'}
          </Text>
          <Text style={styles.heroUnit}>km</Text>
        </Pressable>

        <View style={styles.grid}>
          <Stat label="TEMPO" value={formatDuration(run.durationS)} onPress={() => setEditing('time')} />
          <Stat label="PACE MÉDIO" value={formatPaceFromSpeed(speed)} unit="/km" />
          <Stat label="FC MÉDIA" value={formatInt(run.avgHr)} unit="bpm" onPress={() => setEditing('avgHr')} />
          <Stat label="FC MÁX" value={formatInt(run.maxHr)} unit="bpm" onPress={() => setEditing('maxHr')} />
          <Stat label="ELEVAÇÃO" value={formatInt(run.elevationGainM)} unit="m" onPress={() => setEditing('elevation')} />
          <Stat label="CADÊNCIA" value={formatInt(run.cadenceSpm)} unit="spm" onPress={() => setEditing('cadence')} />
        </View>

        {planned && (
          <View style={styles.planned}>
            <Text style={styles.cardLabel}>TREINO DO DIA</Text>
            <WorkoutCard workout={planned.workout} ctx={ctx} done style={styles.plannedCard} />
          </View>
        )}

        {run.laps.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardLabel}>LAPS</Text>
            <View style={[styles.lapRow, styles.lapHead]}>
              <Text style={[styles.lapCell, styles.lapIndex, styles.lapHeadText]}>#</Text>
              <Text style={[styles.lapCell, styles.lapHeadText]}>KM</Text>
              <Text style={[styles.lapCell, styles.lapHeadText]}>TEMPO</Text>
              <Text style={[styles.lapCell, styles.lapHeadText]}>PACE</Text>
              <Text style={[styles.lapCell, styles.lapHeadText]}>FC</Text>
            </View>
            {run.laps.map((lap, i) => (
              <TableRow key={i} index={i} bleed={spacing.lg} style={styles.lapRow}>
                <Text style={[styles.lapCell, styles.lapIndex]}>{i + 1}</Text>
                <Text style={styles.lapCell}>{formatKm(lap.distanceM)}</Text>
                <Text style={styles.lapCell}>{formatDuration(lap.durationS)}</Text>
                <Text style={styles.lapCell}>
                  {formatPaceFromSpeed(lap.distanceM && lap.durationS ? lap.distanceM / lap.durationS : null)}
                </Text>
                <Text style={styles.lapCell}>{formatInt(lap.avgHr)}</Text>
              </TableRow>
            ))}
          </View>
        )}

        {run.app ? <Text style={styles.device}>{run.app.toUpperCase()}</Text> : null}
      </ScrollView>

      <Pressable
        onPress={save}
        disabled={!canSave}
        style={[styles.cta, { marginBottom: insets.bottom + spacing.md }, !canSave && { opacity: 0.35 }]}
      >
        {saving ? <Spinner onFill color={colors.onPrimary} /> : <Text style={styles.ctaText}>Salvar corrida</Text>}
      </Pressable>

      <WheelPanel visible={editing === 'date'} onClose={close}>
        <WheelColumn
          value={Math.min(89, Math.max(0, daysBetween(run.day, today)))}
          values={DAYS_BACK}
          unit=""
          wide
          format={(n) => {
            const k = addDays(today, -n);
            const [y, m, d] = k.split('-').map(Number);
            return `${WEEKDAYS[new Date(y, m - 1, d).getDay()]} ${d}/${pad(m)}`;
          }}
          onChange={(n) => set({ day: addDays(today, -n) })}
        />
        <WheelColumn value={hh} values={HOURS} unit=":" format={pad} onChange={(v) => set({ time: `${pad(v)}:${pad(mm)}` })} />
        <WheelColumn value={mm} values={MINUTES} unit="" format={pad} onChange={(v) => set({ time: `${pad(hh)}:${pad(v)}` })} />
      </WheelPanel>

      <WheelPanel visible={editing === 'distance'} onClose={close}>
        <WheelColumn value={km} values={KM} unit="," onChange={(v) => set({ distanceM: v * 1000 + cents * 10 })} />
        <WheelColumn value={cents} values={CENTS} unit="km" format={pad} onChange={(v) => set({ distanceM: km * 1000 + v * 10 })} />
      </WheelPanel>

      <WheelPanel visible={editing === 'time'} onClose={close}>
        <WheelColumn
          value={Math.min(9, Math.floor(total / 3600))}
          values={range(0, 9)}
          unit="h"
          onChange={(v) => set({ durationS: v * 3600 + (total % 3600) })}
        />
        <WheelColumn
          value={Math.floor((total % 3600) / 60)}
          values={MINUTES}
          unit="min"
          format={pad}
          onChange={(v) => set({ durationS: Math.floor(total / 3600) * 3600 + v * 60 + (total % 60) })}
        />
        <WheelColumn
          value={total % 60}
          values={MINUTES}
          unit="s"
          format={pad}
          onChange={(v) => set({ durationS: total - (total % 60) + v })}
        />
      </WheelPanel>

      <WheelPanel visible={editing === 'avgHr'} onClose={close} destructive={run.avgHr ? clear({ avgHr: null }) : undefined}>
        <WheelColumn value={run.avgHr ?? 150} values={HR} unit="bpm" onChange={(v) => set({ avgHr: v })} />
      </WheelPanel>
      <WheelPanel visible={editing === 'maxHr'} onClose={close} destructive={run.maxHr ? clear({ maxHr: null }) : undefined}>
        <WheelColumn value={run.maxHr ?? 170} values={HR} unit="bpm" onChange={(v) => set({ maxHr: v })} />
      </WheelPanel>
      <WheelPanel
        visible={editing === 'elevation'}
        onClose={close}
        destructive={run.elevationGainM != null ? clear({ elevationGainM: null }) : undefined}
      >
        <WheelColumn
          value={Math.min(1500, run.elevationGainM ?? 0)}
          values={ELEVATION}
          unit="m"
          onChange={(v) => set({ elevationGainM: v })}
        />
      </WheelPanel>
      <WheelPanel
        visible={editing === 'cadence'}
        onClose={close}
        destructive={run.cadenceSpm ? clear({ cadenceSpm: null }) : undefined}
      >
        <WheelColumn value={run.cadenceSpm ?? 170} values={CADENCE} unit="spm" onChange={(v) => set({ cadenceSpm: v })} />
      </WheelPanel>
    </View>
  );
}

function Stat({ label, value, unit, onPress }: { label: string; value: string; unit?: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.stat, pressed && { opacity: 0.7 }]}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue} numberOfLines={1}>
        {value}
        {unit && value !== '—' ? <Text style={styles.statUnit}> {unit}</Text> : null}
      </Text>
    </Pressable>
  );
}

const mono = 'DMMono_400Regular';

// Mesmos estilos da tela da corrida (ActivityDetailScreen).
const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  day: headings.dayLine,
  title: { ...headings.screenTitle, paddingVertical: 0 },
  hero: { flexDirection: 'row', alignItems: 'baseline', marginTop: spacing.lg, marginBottom: spacing.xl, alignSelf: 'flex-start' },
  heroValue: { fontFamily: mono, fontSize: 56, color: colors.primaryText },
  heroEmpty: { color: colors.textSubtle },
  heroUnit: { fontFamily: mono, fontSize: 20, color: colors.textMuted, marginLeft: spacing.sm },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingVertical: spacing.sm,
    marginBottom: spacing.xl,
  },
  stat: { width: '50%', paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  statLabel: { ...typography.tiny, fontFamily: mono, letterSpacing: 1.5, color: colors.textSubtle, marginBottom: 4 },
  statValue: { fontFamily: mono, fontSize: 24, color: colors.text },
  statUnit: { fontFamily: mono, fontSize: 14, color: colors.textMuted },
  planned: { marginBottom: spacing.xl },
  plannedCard: {},
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, marginBottom: spacing.xl },
  cardLabel: {
    ...typography.tiny,
    fontFamily: mono,
    letterSpacing: 2,
    color: colors.primaryText,
    marginBottom: spacing.md,
    ...labelTag,
  },
  lapRow: { flexDirection: 'row', paddingVertical: spacing.sm },
  lapHead: { paddingTop: 0 },
  lapHeadText: { color: colors.textSubtle, fontSize: 12, letterSpacing: 1 },
  lapCell: { flex: 1, fontFamily: mono, fontSize: 15, color: colors.text, textAlign: 'right' },
  lapIndex: { flex: 0.5, textAlign: 'left', color: colors.primaryText },
  device: { ...typography.tiny, fontFamily: mono, color: colors.textSubtle, textAlign: 'center' },
  cta: { ...primaryButtonStyle, marginTop: spacing.md },
  ctaText: primaryButtonText,
}));
