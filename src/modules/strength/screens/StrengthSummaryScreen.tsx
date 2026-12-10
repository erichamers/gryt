import { useEffect, useState } from 'react';
import Animated from 'react-native-reanimated';
import { expandIn, expandOut, listItemLayout } from '../../../core/animateLayout';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { StackActions, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import ReorderableList, { reorderItems, useReorderableDrag } from 'react-native-reorderable-list';
import { colors, headings, spacing } from '../../../core/theme';
import BodyHeatmap from '../components/BodyHeatmap';
import {
  deleteSession,
  fetchDoneSessions,
  fetchSession,
  updateSessionEffort,
  updateSessionExercises,
} from '../data/workouts';
import RpeSheet from '../components/RpeSheet';
import { exerciseById } from '../domain/catalog';
import { formatDayLine } from '../../../core/format/dayLine';
import { formatClock, formatKg, muscleWork, records, sessionLoad, volumeKg } from '../domain/stats';
import type { StrengthSession, WorkoutExercise } from '../domain/types';
import type { StrengthStackParamList } from '../navigation/types';
import { builderStyles } from './StrengthBuilderScreen';
import { BackButton } from '../../../core/components/BackButton';
import TableRow from '../../../core/components/TableRow';

type Route = RouteProp<StrengthStackParamList, 'StrengthSummary'>;

const fmtThousands = (n: number) => Math.round(n).toLocaleString('pt-BR');

// Resumo da sessão de força: corpo com os músculos trabalhados, números e exercícios (toque expande).
export default function StrengthSummaryScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<StrengthStackParamList, 'StrengthSummary'>>();
  const { params } = useRoute<Route>();
  const [s, setS] = useState<StrengthSession | null>(null);
  const [recs, setRecs] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [editRpe, setEditRpe] = useState(false);

  useEffect(() => {
    fetchSession(params.id)
      .then(async (session) => {
        setS(session);
        if (session) setRecs(records(session, await fetchDoneSessions()));
      })
      .catch(() => Alert.alert('Não foi possível carregar.'));
  }, [params.id]);

  if (!s) {
    return (
      <View style={[builderStyles.container, { paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xxxl }} />
      </View>
    );
  }

  const duration = s.startedAt && s.endedAt ? (Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 1000 : 0;
  const sets = s.exercises.reduce((n, e) => n + e.sets.length, 0);

  function reorder(from: number, to: number) {
    if (!s) return;
    const exercises = reorderItems(s.exercises, from, to);
    setS({ ...s, exercises });
    updateSessionExercises(s.id, exercises).catch(() => {});
  }

  function saveRpe(rpe: number) {
    setEditRpe(false);
    if (!s) return;
    const load = sessionLoad(s.exercises, rpe, duration);
    setS({ ...s, rpe, load });
    updateSessionEffort(s.id, rpe, load).catch(() => Alert.alert('Não foi possível salvar.'));
  }

  function remove() {
    Alert.alert('Excluir treino?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          if (!s) return;
          try {
            await deleteSession(s.id);
            // Treino recém-feito: o montador ficou embaixo do resumo; volta para onde o treino foi aberto.
            const st = navigation.getState();
            const below = st ? st.routes[st.index - 1]?.name : undefined;
            navigation.dispatch(StackActions.pop(below === 'StrengthBuilder' ? 2 : 1));
          } catch {
            Alert.alert('Não foi possível excluir o treino.');
          }
        },
      },
    ]);
  }

  return (
    <View style={[builderStyles.container, { paddingTop: insets.top }]}>
      <View style={builderStyles.topBar}>
        <BackButton onPress={() => navigation.goBack()} />
        <Pressable
          onPress={() => navigation.navigate('StrengthShare', { id: s.id })}
          hitSlop={16}
          accessibilityLabel="Compartilhar"
        >
          <Ionicons name="share-outline" size={24} color={colors.text} />
        </Pressable>
      </View>
      <ReorderableList
        itemLayoutAnimation={listItemLayout}
        data={s.exercises}
        keyExtractor={(e) => e.key}
        onReorder={({ from, to }) => reorder(from, to)}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxxl }}
        ListHeaderComponent={
          <View>
            <Text style={styles.day}>{formatDayLine(s.day, s.startedAt ? clockOf(s.startedAt) : undefined)}</Text>
            <Text style={builderStyles.name}>{s.name.toUpperCase()}</Text>
            <View style={styles.hero}>
              <BodyHeatmap work={muscleWork(s.exercises)} height={200} />
              <View style={styles.stats}>
                <Stat label="TEMPO" value={formatClock(duration)} />
                <Stat label="VOLUME" value={`${fmtThousands(volumeKg(s.exercises))} kg`} />
                <Stat label="SÉRIES" value={String(sets)} />
                <Stat label="RPE" value={s.rpe != null ? String(s.rpe) : '—'} onPress={() => setEditRpe(true)} />
                <Stat label="CARGA" value={s.load != null ? String(Math.round(s.load)) : '—'} last />
              </View>
            </View>
          </View>
        }
        ListFooterComponent={
          <Pressable style={builderStyles.deleteBtn} onPress={remove}>
            <Text style={builderStyles.deleteText}>Excluir treino</Text>
          </Pressable>
        }
        renderItem={({ item }) => (
          <SummaryRow
            item={item}
            record={recs.has(item.exerciseId)}
            open={open === item.key}
            onPress={() => setOpen(open === item.key ? null : item.key)}
          />
        )}
      />
      <RpeSheet visible={editRpe} initial={s.rpe} action="Salvar" onSave={saveRpe} onClose={() => setEditRpe(false)} />
    </View>
  );
}

/** Hora local de início ('07:12'), como na corrida. */
function clockOf(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function Stat({ label, value, onPress, last }: { label: string; value: string; onPress?: () => void; last?: boolean }) {
  return (
    <Pressable style={[styles.stat, last && { borderBottomWidth: 0 }]} onPress={onPress} disabled={!onPress}>
      <Text style={styles.statLabel} numberOfLines={1} adjustsFontSizeToFit>
        {label}
      </Text>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </Pressable>
  );
}

function SummaryRow({
  item,
  record,
  open,
  onPress,
}: {
  item: WorkoutExercise;
  record: boolean;
  open: boolean;
  onPress: () => void;
}) {
  const drag = useReorderableDrag();
  const ex = exerciseById(item.exerciseId);
  return (
    <Animated.View layout={listItemLayout} style={styles.clip}>
      <Pressable onPress={onPress} onLongPress={drag} delayLongPress={250} style={styles.row}>
        <View style={styles.rowHead}>
          <Text style={styles.rowName} numberOfLines={1}>
            {ex.name}
          </Text>
          <Text style={[styles.rowRight, record && { color: colors.highlight }]}>
            {record ? 'RECORDE' : `${item.sets.length} ${item.sets.length === 1 ? 'SÉRIE' : 'SÉRIES'}`}
          </Text>
        </View>
        {open ? (
          <Animated.View entering={expandIn} exiting={expandOut} style={styles.sets}>
            {item.sets.map((set, i) => (
              <TableRow key={i} index={i} style={styles.setRow}>
                <Text style={styles.setN}>{i + 1}</Text>
                <Text style={styles.setVal}>
                  {set.kg !== null ? `${formatKg(set.kg)} kg × ` : ''}
                  {set.reps ?? '—'}
                </Text>
              </TableRow>
            ))}
          </Animated.View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const mono = 'DMMono_400Regular';

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  day: headings.dayLine,
  hero: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg, marginBottom: spacing.xl },
  stats: { flex: 1, marginLeft: spacing.md },
  stat: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  statLabel: { fontFamily: mono, fontSize: 10, letterSpacing: 2, color: colors.primary },
  statValue: { fontFamily: mono, fontSize: 18, color: colors.text, marginLeft: spacing.sm, flexShrink: 1 },
  row: {
    paddingVertical: 15,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  rowHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  rowName: {
    flex: 1,
    fontFamily: 'DMSans_400Regular',
    fontSize: 16,
    color: colors.text,
  },
  rowRight: {
    fontFamily: mono,
    fontSize: 12,
    letterSpacing: 1,
    color: colors.textSubtle,
  },
  setRow: {
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: spacing.sm,
  },
  sets: { marginTop: spacing.sm },
  setN: { fontFamily: mono, fontSize: 14, color: colors.textSubtle },
  setVal: { fontFamily: mono, fontSize: 14, color: colors.textMuted },
});
