import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Spinner } from '../../../core/components/Spinner';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, spacing, typography, labelTag } from '../../../core/theme';
import SeriesChart from '../components/SeriesChart';
import { fetchActivity, fetchAdvancedData, type ActivityDetail } from '../data/activities';
import { fetchAthleteProfile } from '../data/athleteProfile';
import { timeInHrZones, type AdvancedData, type SeriesPoint } from '../domain/advancedData';
import { formatActivityTime, formatDuration, formatKm, formatPaceFromSpeed } from '../domain/format';
import { hrZones, type Zone } from '../domain/zones';
import type { EnduranceStackParamList } from '../navigation/types';
import { formatDayLine } from '../../../core/format/dayLine';
import { activityDayKey } from '../domain/calendar';
import { BackButton } from '../../../core/components/BackButton';
import TableRow from '../../../core/components/TableRow';
import { themedStyles } from '../../../core/theme/themedStyles';

type Stat = { label: string; value: string | null; unit?: string };

const dec = (v: number | null, digits: number) => (v === null ? null : v.toFixed(digits).replace('.', ','));
const int = (v: number | null) => (v === null ? null : String(Math.round(v)));
const thousands = (v: number | null) =>
  v === null ? null : String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const pace = (mps: number | null) => (mps && mps > 0 ? formatPaceFromSpeed(mps) : null);
const dur = (s: number | null) => (s && s > 0 ? formatDuration(s) : null);

// Todos os dados que o relógio gravou na corrida, lidos do .FIT original.
export default function ActivityAdvancedScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { id } = useRoute<RouteProp<EnduranceStackParamList, 'ActivityAdvanced'>>().params;
  const [activity, setActivity] = useState<ActivityDetail | null>(null);
  const [data, setData] = useState<AdvancedData | null>(null);
  const [zones, setZones] = useState<Zone[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetchActivity(id)
      .then(async (a) => {
        setActivity(a);
        if (!a.fitPath) throw new Error('sem .FIT');
        setData(await fetchAdvancedData(a.fitPath));
      })
      .catch((e) => {
        console.warn('dados avançados falharam', e);
        setFailed(true);
      });
    fetchAthleteProfile()
      .then(({ profile, methods }) => {
        const r = hrZones(methods.hr, profile);
        if ('zones' in r) setZones(r.zones);
      })
      .catch((e) => console.warn('fetchAthleteProfile falhou', e));
  }, [id]);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <BackButton onPress={() => navigation.goBack()} />
      </View>
      {activity && (
        <>
          <Text style={styles.day}>
            {formatDayLine(activityDayKey(activity.startTime, activity.utcOffsetS), formatActivityTime(activity.startTime, activity.utcOffsetS))}
          </Text>
          <Text style={styles.title}>Dados avançados</Text>
        </>
      )}
      {!data ? (
        failed ? (
          <Text style={styles.empty}>Não foi possível carregar.</Text>
        ) : (
          <Spinner mark color={colors.primaryText} style={{ marginTop: spacing.xxxl }} />
        )
      ) : (
        <Content data={data} zones={zones} bottom={insets.bottom} />
      )}
    </View>
  );
}

function Content({ data, zones, bottom }: { data: AdvancedData; zones: Zone[] | null; bottom: number }) {
  const s = data.session;
  const zoneTimes = useMemo(
    () => (zones && data.hrSamples.length ? timeInHrZones(data.hrSamples, zones) : null),
    [zones, data.hrSamples],
  );
  const balance =
    s.groundContactBalanceLeftPct !== null
      ? `${dec(s.groundContactBalanceLeftPct, 1)}/${dec(100 - s.groundContactBalanceLeftPct, 1)}`
      : null;
  const movingSpeed = s.distanceM && s.movingS ? s.distanceM / s.movingS : null;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: bottom + spacing.xxxl }} showsVerticalScrollIndicator={false}>
      <Charts series={data.series} avg={s} />

      <Section title="RITMO" stats={[
        { label: 'PACE MÉDIO', value: pace(s.avgSpeed), unit: '/km' },
        { label: 'EM MOVIMENTO', value: pace(movingSpeed), unit: '/km' },
        { label: 'PACE MÁX', value: pace(s.maxSpeed), unit: '/km' },
        { label: 'PACE AJUSTADO', value: pace(s.gradeAdjustedSpeed), unit: '/km' },
      ]} />

      <Section title="TEMPO" stats={[
        { label: 'TEMPO', value: dur(s.timerS) },
        { label: 'EM MOVIMENTO', value: dur(s.movingS) },
        { label: 'DECORRIDO', value: dur(s.elapsedS) },
        { label: 'DISTÂNCIA', value: s.distanceM ? formatKm(s.distanceM) : null, unit: 'km' },
      ]} />

      <Section
        title="FREQUÊNCIA CARDÍACA"
        columns={3}
        stats={[
          { label: 'MÉDIA', value: int(s.avgHr) },
          { label: 'MÁX', value: int(s.maxHr) },
          { label: 'MÍN', value: int(s.minHr) },
        ]}
      >
        {zones && zoneTimes && zoneTimes.some((t) => t > 0) && <Zones zones={zones} times={zoneTimes} />}
      </Section>

      <Section title="POTÊNCIA" columns={3} stats={[
        { label: 'MÉDIA', value: int(s.avgPower), unit: 'W' },
        { label: 'MÁX', value: int(s.maxPower), unit: 'W' },
        { label: 'NORMAL.', value: int(s.normalizedPower), unit: 'W' },
      ]} />

      <Section title="DINÂMICA DE CORRIDA" stats={[
        { label: 'CADÊNCIA MÉDIA', value: int(s.avgCadenceSpm), unit: 'spm' },
        { label: 'CADÊNCIA MÁX', value: int(s.maxCadenceSpm), unit: 'spm' },
        { label: 'PASSADA', value: dec(s.stepLengthM, 2), unit: 'm' },
        { label: 'OSCIL. VERTICAL', value: dec(s.verticalOscillationCm, 1), unit: 'cm' },
        { label: 'RAZÃO VERTICAL', value: dec(s.verticalRatioPct, 1), unit: '%' },
        { label: 'CONTATO SOLO', value: int(s.groundContactMs), unit: 'ms' },
        { label: 'EQUILÍBRIO E/D', value: balance },
        { label: 'PASSOS', value: thousands(s.steps) },
      ]} />

      <Section title="ELEVAÇÃO" stats={[
        { label: 'GANHO', value: int(s.ascentM), unit: 'm' },
        { label: 'PERDA', value: int(s.descentM), unit: 'm' },
        { label: 'MÍN', value: dec(s.minAltitudeM, 1), unit: 'm' },
        { label: 'MÁX', value: dec(s.maxAltitudeM, 1), unit: 'm' },
      ]} />

      <Section title="EFEITO DO TREINO" columns={3} stats={[
        { label: 'AERÓBICO', value: dec(s.aerobicTe, 1) },
        { label: 'ANAERÓB.', value: dec(s.anaerobicTe, 1) },
        { label: 'CARGA', value: int(s.trainingLoad) },
      ]} />

      <Section title="RESPIRAÇÃO E ENERGIA" columns={3} stats={[
        { label: 'RESP. MÉD', value: int(s.avgRespiration), unit: 'rpm' },
        { label: 'RESP. MÍN', value: int(s.minRespiration) },
        { label: 'RESP. MÁX', value: int(s.maxRespiration) },
        { label: 'CALORIAS', value: int(s.calories), unit: 'kcal' },
      ]} />

      <Laps data={data} />
    </ScrollView>
  );
}

function Charts({ series, avg }: { series: SeriesPoint[]; avg: AdvancedData['session'] }) {
  if (series.length < 2) return null;
  // Pace: usa a velocidade (para cima = mais rápido) e corta paradas para não achatar a linha.
  const speeds = series.map((p) => p.speed).filter((v): v is number => v !== null && v > 0).sort((a, b) => a - b);
  const floor = speeds.length ? speeds[Math.floor(speeds.length / 2)] * 0.6 : 0;
  const altitudes = series.map((p) => p.altitude).filter((v): v is number => v !== null);
  const avgAlt = altitudes.length ? altitudes.reduce((a, b) => a + b, 0) / altitudes.length : null;

  type ChartDef = { key: string; label: string; value: string | null; unit: string; y: (p: SeriesPoint) => number | null };
  const defs: ChartDef[] = [
    { key: 'pace', label: 'PACE', value: pace(avg.avgSpeed), unit: '/km', y: (p) => (p.speed === null ? null : Math.max(p.speed, floor)) },
    { key: 'hr', label: 'FC', value: int(avg.avgHr), unit: 'bpm', y: (p) => (p.hr && p.hr > 0 ? p.hr : null) },
    { key: 'power', label: 'POTÊNCIA', value: int(avg.avgPower), unit: 'W', y: (p) => p.power },
    { key: 'cadence', label: 'CADÊNCIA', value: int(avg.avgCadenceSpm), unit: 'spm', y: (p) => (p.cadence && p.cadence > 0 ? p.cadence : null) },
    { key: 'alt', label: 'ELEVAÇÃO', value: dec(avgAlt, 0), unit: 'm', y: (p) => p.altitude },
  ];
  const charts = defs.filter((c) => series.filter((p) => c.y(p) !== null).length > 1);
  if (!charts.length) return null;

  const end = series[series.length - 1].t;
  const ticks = [0, end / 3, (2 * end) / 3, end];

  return (
    <>
      <Text style={styles.section}>GRÁFICOS</Text>
      <View style={styles.card}>
        {charts.map((c, i) => (
          <View key={c.key}>
            {i > 0 && <View style={styles.divider} />}
            <View style={styles.chart}>
              <View style={styles.chartHead}>
                <Text style={styles.label}>{c.label}</Text>
                {c.value !== null && (
                  <Text style={styles.chartValue}>
                    {c.value}
                    <Text style={styles.unit}> {c.unit}</Text>
                  </Text>
                )}
              </View>
              <SeriesChart id={c.key} points={series.map((p) => [p.t, c.y(p)])} />
            </View>
          </View>
        ))}
        <View style={styles.axis}>
          {ticks.map((t, i) => (
            <Text key={i} style={styles.axisText}>
              {t === 0 ? '0:00' : formatDuration(t)}
            </Text>
          ))}
        </View>
      </View>
    </>
  );
}

function Section({
  title,
  stats,
  columns = 2,
  children,
}: {
  title: string;
  stats: Stat[];
  columns?: 2 | 3;
  children?: React.ReactNode;
}) {
  const shown = stats.filter((s) => s.value !== null);
  if (!shown.length && !children) return null;
  return (
    <>
      <Text style={styles.section}>{title}</Text>
      <View style={styles.card}>
        {shown.length > 0 && (
          <View style={styles.grid}>
            {shown.map((s) => (
              <View key={s.label} style={[styles.stat, { width: columns === 3 ? '33.33%' : '50%' }]}>
                <Text style={styles.label} numberOfLines={1}>
                  {s.label}
                </Text>
                <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
                  {s.value}
                  {s.unit ? <Text style={styles.unit}> {s.unit}</Text> : null}
                </Text>
              </View>
            ))}
          </View>
        )}
        {children}
      </View>
    </>
  );
}

function Zones({ zones, times }: { zones: Zone[]; times: number[] }) {
  const max = Math.max(...times, 1);
  const range = (z: Zone) =>
    z.low === null ? `< ${z.high! + 1}` : z.high === null ? `≥ ${z.low}` : `${z.low}–${z.high}`;
  return (
    <>
      <View style={styles.divider} />
      <View style={styles.zones}>
        <Text style={[styles.label, { marginBottom: spacing.md }]}>TEMPO EM ZONAS</Text>
        {zones.map((z, i) => (
          <View key={z.id} style={styles.zoneRow}>
            <Text style={styles.zoneId}>{z.id}</Text>
            <Text style={styles.zoneRange}>{range(z)}</Text>
            <View style={styles.zoneTrack}>
              <View style={[styles.zoneFill, { width: `${(times[i] / max) * 100}%` }]} />
            </View>
            <Text style={styles.zoneTime}>{times[i] >= 1 ? formatDuration(times[i]) : '0:00'}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

function Laps({ data }: { data: AdvancedData }) {
  const laps = data.laps;
  if (!laps.length) return null;
  const hasPower = laps.some((l) => l.power !== null);
  const hasCadence = laps.some((l) => l.cadenceSpm !== null);
  // Lap mais rápido entre os de distância comparável (ignora o pedaço final curto).
  const longest = Math.max(...laps.map((l) => l.distanceM ?? 0));
  const candidates = laps.filter((l) => (l.distanceM ?? 0) >= longest * 0.5 && l.speedMps);
  const fastest =
    candidates.length > 1 ? candidates.reduce((a, b) => ((b.speedMps ?? 0) > (a.speedMps ?? 0) ? b : a)).index : null;
  const cols = ['#', 'KM', 'TEMPO', 'PACE', 'FC', ...(hasPower ? ['W'] : []), ...(hasCadence ? ['SPM'] : [])];

  return (
    <>
      <Text style={styles.section}>LAPS</Text>
      <View style={[styles.card, { padding: spacing.lg }]}>
        <View style={[styles.lapRow, styles.lapHead]}>
          {cols.map((c, i) => (
            <Text key={c} style={[styles.lapCell, i === 0 && styles.lapIndex, c === 'PACE' && styles.lapPace, styles.lapHeadText]}>
              {c}
            </Text>
          ))}
        </View>
        {laps.map((l, i) => (
          <TableRow key={l.index} index={i} bleed={spacing.lg} style={styles.lapRow}>
            <Text style={[styles.lapCell, styles.lapIndex]}>{l.index}</Text>
            <Text style={styles.lapCell}>{formatKm(l.distanceM)}</Text>
            <Text style={styles.lapCell}>{formatDuration(l.timerS)}</Text>
            <Text style={[styles.lapCell, styles.lapPace, l.index === fastest && { color: colors.highlightText }]}>
              {formatPaceFromSpeed(l.speedMps)}
            </Text>
            <Text style={styles.lapCell}>{int(l.avgHr) ?? '—'}</Text>
            {hasPower && <Text style={styles.lapCell}>{int(l.power) ?? '—'}</Text>}
            {hasCadence && <Text style={styles.lapCell}>{int(l.cadenceSpm) ?? '—'}</Text>}
          </TableRow>
        ))}
      </View>
    </>
  );
}

const mono = 'DMMono_400Regular';

const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  topBar: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  empty: { ...typography.small, color: colors.textSubtle, textAlign: 'center', marginTop: spacing.xxxl },
  day: headings.dayLine,
  title: { ...headings.screenTitle, marginBottom: spacing.lg },
  section: { ...typography.tiny, fontFamily: mono, letterSpacing: 2, color: colors.primaryText, marginBottom: 10, marginLeft: 2, ...labelTag },
  card: { backgroundColor: colors.surface, borderRadius: 12, marginBottom: spacing.xxl },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: spacing.sm },
  stat: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  label: { fontSize: 12, fontFamily: mono, letterSpacing: 1.5, color: colors.textSubtle, marginBottom: 4 },
  value: { fontFamily: mono, fontSize: 22, color: colors.text },
  unit: { fontFamily: mono, fontSize: 13, color: colors.textMuted },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginHorizontal: spacing.lg },
  chart: { paddingHorizontal: spacing.lg, paddingTop: 14, paddingBottom: 6 },
  chartHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 },
  chartValue: { fontFamily: mono, fontSize: 15, color: colors.text },
  axis: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingTop: 2, paddingBottom: 14 },
  axisText: { fontFamily: mono, fontSize: 11, color: colors.textSubtle },
  zones: { paddingHorizontal: spacing.lg, paddingTop: 14, paddingBottom: spacing.sm },
  zoneRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  zoneId: { width: 34, fontFamily: mono, fontSize: 13, color: colors.textMuted },
  zoneRange: { width: 74, fontFamily: mono, fontSize: 12, color: colors.textSubtle },
  zoneTrack: { flex: 1, height: 10, backgroundColor: colors.surfaceAlt, borderRadius: 5, marginHorizontal: 10, overflow: 'hidden' },
  zoneFill: { height: '100%', backgroundColor: colors.primaryGraphic, borderRadius: 5 },
  zoneTime: { width: 52, textAlign: 'right', fontFamily: mono, fontSize: 13, color: colors.text },
  lapRow: { flexDirection: 'row', paddingVertical: spacing.sm },
  lapHead: { paddingTop: 0 },
  lapPace: { flex: 1.3 },
  lapHeadText: { color: colors.textSubtle, fontSize: 11, letterSpacing: 1 },
  lapCell: { flex: 1, fontFamily: mono, fontSize: 14, color: colors.text, textAlign: 'right' },
  lapIndex: { flex: 0.5, textAlign: 'left', color: colors.primaryText },
}));
