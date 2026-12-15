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
  fetchStudentSessions,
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
import { themedStyles } from '../../../core/theme/themedStyles';
import { DangerButton } from '../../../core/components/DangerButton';
import { PRIMARY_BUTTON_HEIGHT } from '../../../core/components/PrimaryButton';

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

  // Treinador vendo a sessão do aluno: só leitura, com o prescrito ao lado do feito.
  const student = params.student;

  useEffect(() => {
    if (student && params.day) {
      const day = params.day;
      fetchStudentSessions(student.id, '2000-01-01', day)
        .then((all) => {
          const session = all.find((x) => x.id === params.id) ?? null;
          setS(session);
          const done = all
            .filter((x) => x.status === 'done')
            .sort((a, b) => (b.endedAt ?? b.day).localeCompare(a.endedAt ?? a.day));
          if (session) setRecs(records(session, done));
        })
        .catch(() => Alert.alert('Não foi possível carregar.'));
      return;
    }
    fetchSession(params.id)
      .then(async (session) => {
        setS(session);
        if (session) setRecs(records(session, await fetchDoneSessions()));
      })
      .catch(() => Alert.alert('Não foi possível carregar.'));
  }, [params.id, student?.id, params.day]);

  if (!s) {
    return (
      <View style={[builderStyles.container, { paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.primaryText} style={{ marginTop: spacing.xxxl }} />
      </View>
    );
  }

  const duration = s.startedAt && s.endedAt ? (Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 1000 : 0;
  const sets = s.exercises.reduce((n, e) => n + e.sets.length, 0);
  // Prescrito pelo treinador (só quem foi agendado por ele tem). Exercícios que o aluno não fez entram no fim.
  const prescribed = student ? s.prescribed ?? null : null;
  const planOf = new Map((prescribed ?? []).map((e) => [e.key, e]));
  const skipped = (prescribed ?? [])
    .filter((p) => !s.exercises.some((e) => e.key === p.key))
    .map((p) => ({ ...p, sets: [] }));
  const rows = [...s.exercises, ...skipped];
  const prescribedSets = (prescribed ?? []).reduce((n, e) => n + e.sets.length, 0);

  function reorder(from: number, to: number) {
    if (!s || student) return;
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

  // Treino recém-feito: o montador ficou embaixo do resumo; sair volta para onde o treino foi aberto.
  function leave() {
    const st = navigation.getState();
    const below = st ? st.routes[st.index - 1]?.name : undefined;
    navigation.dispatch(StackActions.pop(below === 'StrengthBuilder' ? 2 : 1));
  }
  const finished = !!params.finished && !student;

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
            leave();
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
        <BackButton onPress={finished ? leave : () => navigation.goBack()} />
        {student ? null : (
        <Pressable
          onPress={() => navigation.navigate('StrengthShare', { id: s.id })}
          hitSlop={16}
          accessibilityLabel="Compartilhar"
        >
          <Ionicons name="share-outline" size={24} color={colors.text} />
        </Pressable>
        )}
      </View>
      <ReorderableList
        itemLayoutAnimation={listItemLayout}
        data={rows}
        keyExtractor={(e) => e.key}
        onReorder={({ from, to }) => reorder(from, to)}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: insets.bottom + spacing.xxxl + (finished ? PRIMARY_BUTTON_HEIGHT + spacing.md : 0),
        }}
        ListHeaderComponent={
          <View>
            <Text style={styles.day}>
              {formatDayLine(s.day, s.startedAt ? clockOf(s.startedAt) : undefined)}
              {student ? ` · ${student.name.toUpperCase()}` : ''}
            </Text>
            <Text style={builderStyles.name}>{s.name.toUpperCase()}</Text>
            <View style={styles.hero}>
              <BodyHeatmap work={muscleWork(s.exercises)} height={200} />
              <View style={styles.stats}>
                <Stat label="TEMPO" value={formatClock(duration)} />
                <Stat label="VOLUME" value={`${fmtThousands(volumeKg(s.exercises))} kg`} />
                <Stat label="SÉRIES" value={prescribed ? `${sets}/${prescribedSets}` : String(sets)} />
                <Stat
                  label="RPE"
                  value={s.rpe != null ? String(s.rpe) : '—'}
                  onPress={student ? undefined : () => setEditRpe(true)}
                />
                <Stat label="CARGA" value={s.load != null ? String(Math.round(s.load)) : '—'} last />
              </View>
            </View>
          </View>
        }
        ListFooterComponent={
          student ? null : (
            <DangerButton label="Excluir treino" onPress={remove} />
          )
        }
        renderItem={({ item }) => (
          <SummaryRow
            item={item}
            plan={prescribed ? planOf.get(item.key) ?? null : undefined}
            record={recs.has(item.exerciseId)}
            open={open === item.key}
            onPress={() => setOpen(open === item.key ? null : item.key)}
          />
        )}
      />
      {finished ? (
        <View style={[builderStyles.ctaWrap, { paddingBottom: insets.bottom + spacing.md }]}>
          <Pressable style={({ pressed }) => [builderStyles.cta, pressed && { opacity: 0.7 }]} onPress={leave}>
            <Text style={builderStyles.ctaText}>Concluir</Text>
          </Pressable>
        </View>
      ) : null}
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

/** plan: prescrito pelo treinador (null = o aluno acrescentou; undefined = sem prescrição para comparar). */
function SummaryRow({
  item,
  plan,
  record,
  open,
  onPress,
}: {
  item: WorkoutExercise;
  plan?: WorkoutExercise | null;
  record: boolean;
  open: boolean;
  onPress: () => void;
}) {
  const drag = useReorderableDrag();
  const ex = exerciseById(item.exerciseId);
  const fmt = (x?: { kg: number | null; reps: number | null }) =>
    x ? `${x.kg !== null ? `${formatKg(x.kg)} kg × ` : ''}${x.reps ?? '—'}` : '—';
  const right = record
    ? 'RECORDE'
    : plan === null
      ? 'ADICIONADO PELO ALUNO'
      : plan
        ? `${item.sets.length}/${plan.sets.length} SÉRIES`
        : `${item.sets.length} ${item.sets.length === 1 ? 'SÉRIE' : 'SÉRIES'}`;
  if (plan) {
    const n = Math.max(plan.sets.length, item.sets.length);
    return (
      <Animated.View layout={listItemLayout} style={styles.clip}>
        <Pressable onPress={onPress} style={styles.row}>
          <View style={styles.rowHead}>
            <Text style={styles.rowName} numberOfLines={1}>
              {ex.name}
            </Text>
            <Text style={[styles.rowRight, record && { color: colors.highlightText }]}>{right}</Text>
          </View>
          {open ? (
            <Animated.View entering={expandIn} exiting={expandOut} style={styles.sets}>
              <View style={[styles.setRow, styles.cmpRow]}>
                <Text style={styles.setN} />
                <Text style={[styles.cmpHead, { flex: 1 }]}>PRESCRITO</Text>
                <Text style={[styles.cmpHead, { flex: 1, textAlign: 'right' }]}>FEITO</Text>
              </View>
              {Array.from({ length: n }, (_, i) => (
                <TableRow key={i} index={i} style={[styles.setRow, styles.cmpRow]}>
                  <Text style={styles.setN}>{i + 1}</Text>
                  <Text style={[styles.setVal, styles.cmpPlan]}>{fmt(plan.sets[i])}</Text>
                  <Text style={[styles.setVal, styles.cmpDone]}>{fmt(item.sets[i])}</Text>
                </TableRow>
              ))}
            </Animated.View>
          ) : null}
        </Pressable>
      </Animated.View>
    );
  }
  return (
    <Animated.View layout={listItemLayout} style={styles.clip}>
      <Pressable onPress={onPress} onLongPress={drag} delayLongPress={250} style={styles.row}>
        <View style={styles.rowHead}>
          <Text style={styles.rowName} numberOfLines={1}>
            {ex.name}
          </Text>
          <Text style={[styles.rowRight, record && { color: colors.highlightText }]}>{right}</Text>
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

const styles = themedStyles(() => ({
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
  statLabel: { fontFamily: mono, fontSize: 10, letterSpacing: 2, color: colors.primaryText },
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
  cmpRow: { gap: spacing.md },
  cmpHead: { fontFamily: mono, fontSize: 11, letterSpacing: 2, color: colors.textSubtle },
  cmpPlan: { flex: 1, color: colors.textSubtle },
  cmpDone: { flex: 1, textAlign: 'right', color: colors.text },
}));
