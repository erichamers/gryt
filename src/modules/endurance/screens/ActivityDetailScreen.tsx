import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Spinner } from '../../../core/components/Spinner';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, spacing, typography, labelTag } from '../../../core/theme';
import { notifyActivitiesChanged, showUndoToast } from '../data/activityEvents';
import RouteMap from '../components/RouteMap';
import { deleteActivity, fetchActivity, restoreActivity, type ActivityDetail } from '../data/activities';
import { fetchStudentActivity } from '../data/student';
import {
  formatActivityTime,
  formatDuration,
  formatInt,
  formatKm,
  formatPaceFromSpeed,
} from '../domain/format';
import type { EnduranceStackParamList } from '../navigation/types';
import { formatDayLine } from '../../../core/format/dayLine';
import { activityDayKey } from '../domain/calendar';
import { BackButton } from '../../../core/components/BackButton';
import TableRow from '../../../core/components/TableRow';
import { HintBubble, useFirstTimeHint } from '../../../core/components/FirstTimeHint';
import { themedStyles } from '../../../core/theme/themedStyles';
import { DangerButton } from '../../../core/components/DangerButton';
import RpTags from '../components/RpTags';
import { useRecords } from '../data/records';
import { RECORD_LABEL } from '../domain/bestEfforts';
import { formatImprovement, formatRecordTime, formatSegment } from '../domain/records';
import { routeSegment } from '../domain/route';

// Resumo de uma sessão: métricas principais, laps e relógio.
export default function ActivityDetailScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<EnduranceStackParamList>>();
  const { id, student } = useRoute<RouteProp<EnduranceStackParamList, 'ActivityDetail'>>().params;
  const [activity, setActivity] = useState<ActivityDetail | null>(null);
  const [failed, setFailed] = useState(false);
  // Dica de primeira vez: na primeira corrida aberta, mostra o compartilhar.
  const shareHint = useFirstTimeHint('activity-share', !!activity && !student);
  // Recordes que esta corrida bateu (só do próprio atleta).
  const records = useRecords();
  const rps = (!student && records?.byActivity[id]) || [];

  useEffect(() => {
    (student ? fetchStudentActivity(student.id, id) : fetchActivity(id))
      .then(setActivity)
      .catch((e) => {
        console.warn('fetchActivity falhou', e);
        setFailed(true);
      });
  }, [id]);

  function remove() {
    if (!activity) return;
    Alert.alert('Excluir corrida?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteActivity(activity.id);
            notifyActivitiesChanged();
            showUndoToast('Corrida excluída', async () => {
              try {
                await restoreActivity(activity.id);
                notifyActivitiesChanged();
              } catch (e) {
                console.warn('restoreActivity falhou', e);
                Alert.alert('Não foi possível restaurar a corrida.');
              }
            });
            navigation.goBack();
          } catch (e) {
            console.warn('deleteActivity falhou', e);
            Alert.alert('Não foi possível excluir a corrida.');
          }
        },
      },
    ]);
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <BackButton onPress={() => navigation.goBack()} />
        {activity && !student && (
          <Pressable
            onPress={() => {
              shareHint.dismiss();
              navigation.navigate('ActivityShare', { id });
            }}
            hitSlop={16}
            accessibilityLabel="Compartilhar"
          >
            <Ionicons name="share-outline" size={24} color={colors.text} />
          </Pressable>
        )}
        {shareHint.show ? (
          <HintBubble
            text="Compartilhe sua corrida"
            arrow="up"
            arrowRight={5}
            style={{ top: '100%', marginTop: 8, right: 0 }}
            onPress={shareHint.dismiss}
          />
        ) : null}
      </View>
      {!activity ? (
        failed ? (
          <Text style={styles.empty}>Não foi possível carregar.</Text>
        ) : (
          <Spinner mark color={colors.primaryText} style={{ marginTop: spacing.xxxl }} />
        )
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxxl }}>
          <Text style={styles.day}>
            {formatDayLine(activityDayKey(activity.startTime, activity.utcOffsetS), formatActivityTime(activity.startTime, activity.utcOffsetS))}
          </Text>
          <Text style={styles.title}>{activity.name ?? 'Corrida'}</Text>
          <RpTags distances={rps.map((r) => r.distance)} style={styles.tags} />

          <View style={styles.hero}>
            <Text style={[styles.heroValue, !activity.distanceM && styles.heroEmpty]}>
              {activity.distanceM ? formatKm(activity.distanceM) : '0,00'}
            </Text>
            <Text style={styles.heroUnit}>km</Text>
          </View>

          <RouteMap
            route={activity.route}
            highlight={
              rps.length && activity.distanceM
                ? routeSegment(activity.route, rps[rps.length - 1].mark.effort.from / activity.distanceM, rps[rps.length - 1].mark.effort.to / activity.distanceM)
                : undefined
            }
          />

          {rps.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.cardLabel}>RECORDES</Text>
              {rps.map(({ distance, mark }, i) => (
                <View key={distance} style={[styles.rpRow, i > 0 && styles.rpBorder]}>
                  <Text style={styles.rpDist}>{RECORD_LABEL[distance]}</Text>
                  <Text style={styles.rpTime}>{formatRecordTime(mark.effort.s)}</Text>
                  <View style={styles.rpWhere}>
                    <Text style={styles.rpGain}>
                      {mark.previousS !== null ? formatImprovement(mark.previousS, mark.effort.s) : '1ª MARCA'}
                    </Text>
                    <Text style={styles.rpSeg}>{formatSegment(mark.effort.from, mark.effort.to)}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          <View style={styles.grid}>
            <Stat label="TEMPO" value={formatDuration(activity.durationS)} />
            <Stat label="PACE MÉDIO" value={formatPaceFromSpeed(activity.avgSpeedMps)} unit="/km" />
            <Stat label="FC MÉDIA" value={formatInt(activity.avgHr)} unit="bpm" />
            <Stat label="FC MÁX" value={formatInt(activity.maxHr)} unit="bpm" />
            <Stat label="ELEVAÇÃO" value={formatInt(activity.elevationGainM)} unit="m" />
            <Stat label="CADÊNCIA" value={formatInt(activity.avgCadenceSpm)} unit="spm" />
          </View>

          {activity.fitPath && !student && (
            <Pressable style={styles.linkRow} onPress={() => navigation.navigate('ActivityAdvanced', { id })}>
              <Text style={styles.linkText}>DADOS AVANÇADOS</Text>
              <Text style={styles.linkChevron}>›</Text>
            </Pressable>
          )}

          {activity.laps.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.cardLabel}>LAPS</Text>
              <View style={[styles.lapRow, styles.lapHead]}>
                <Text style={[styles.lapCell, styles.lapIndex, styles.lapHeadText]}>#</Text>
                <Text style={[styles.lapCell, styles.lapHeadText]}>KM</Text>
                <Text style={[styles.lapCell, styles.lapHeadText]}>TEMPO</Text>
                <Text style={[styles.lapCell, styles.lapHeadText]}>PACE</Text>
                <Text style={[styles.lapCell, styles.lapHeadText]}>FC</Text>
              </View>
              {activity.laps.map((lap, i) => (
                <TableRow key={lap.index} index={i} bleed={spacing.lg} style={styles.lapRow}>
                  <Text style={[styles.lapCell, styles.lapIndex]}>{lap.index}</Text>
                  <Text style={styles.lapCell}>{formatKm(lap.distance_m ?? null)}</Text>
                  <Text style={styles.lapCell}>{formatDuration(lap.duration_s ?? null)}</Text>
                  <Text style={styles.lapCell}>{formatPaceFromSpeed(lap.avg_speed_mps ?? null)}</Text>
                  <Text style={styles.lapCell}>{formatInt(lap.avg_hr ?? null)}</Text>
                </TableRow>
              ))}
            </View>
          )}

          {activity.deviceName && <Text style={styles.device}>{activity.deviceName}</Text>}

          {/* Do aluno: o treinador só vê (excluir, compartilhar e dados avançados ficam com o aluno). */}
          {!student && (
            <DangerButton label="Excluir" onPress={remove} />
          )}
        </ScrollView>
      )}
    </View>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue} numberOfLines={1}>
        {value}
        {unit && value !== '—' ? <Text style={styles.statUnit}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

const mono = 'DMMono_400Regular';

const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm, zIndex: 10 },
  empty: { ...typography.small, color: colors.textSubtle, textAlign: 'center', marginTop: spacing.xxxl },
  day: headings.dayLine,
  title: headings.screenTitle,
  tags: { marginTop: spacing.sm },
  rpRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm },
  rpBorder: { borderTopWidth: 0.5, borderTopColor: colors.border },
  rpDist: { fontFamily: 'BebasNeue_400Regular', fontSize: 22, letterSpacing: 1, color: colors.highlightText, width: 50 },
  rpTime: { fontFamily: mono, fontSize: 18, color: colors.highlightText },
  rpWhere: { marginLeft: 'auto', alignItems: 'flex-end' },
  rpGain: { fontFamily: mono, fontSize: 12, color: colors.textMuted, letterSpacing: 0.5 },
  rpSeg: { fontFamily: mono, fontSize: 12, color: colors.textSubtle, letterSpacing: 0.5, marginTop: 2 },
  hero: { flexDirection: 'row', alignItems: 'baseline', marginTop: spacing.lg, marginBottom: spacing.xl },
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
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: spacing.lg,
    marginTop: -spacing.sm,
    marginBottom: spacing.xl,
  },
  linkText: { ...typography.tiny, fontFamily: mono, letterSpacing: 2, color: colors.primaryText },
  linkChevron: { fontSize: 22, lineHeight: 24, color: colors.textMuted },
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, marginBottom: spacing.xl },
  cardLabel: {
    ...typography.tiny,
    fontFamily: mono,
    letterSpacing: 2,
    color: colors.primaryText,
    marginBottom: spacing.md,
    ...labelTag,
  },
  lapRow: {
    flexDirection: 'row',
    paddingVertical: spacing.sm,
  },
  lapHead: { paddingTop: 0 },
  lapHeadText: { color: colors.textSubtle, fontSize: 12, letterSpacing: 1 },
  lapCell: { flex: 1, fontFamily: mono, fontSize: 15, color: colors.text, textAlign: 'right' },
  lapIndex: { flex: 0.5, textAlign: 'left', color: colors.primaryText },
  device: { ...typography.tiny, fontFamily: mono, color: colors.textSubtle, textAlign: 'center' },
}));
