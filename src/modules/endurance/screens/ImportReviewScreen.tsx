import { useCallback, useEffect, useRef, useState } from 'react';
import { track } from '../../../core/analytics';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Spinner } from '../../../core/components/Spinner';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, headings, spacing } from '../../../core/theme';
import WorkoutChart from '../components/WorkoutChart';
import { keyOf, todayKey, weekOf, type DayKey } from '../domain/calendar';
import { formatClock, formatPlannedKm, totals } from '../domain/workout';
import { getDraft, type ImportedWorkout } from '../data/workoutImport';
import { fetchWorkouts, saveWorkout, scheduleWorkoutOnDays } from '../data/workouts';
import { fetchStudentEndurance, saveStudentPlanned } from '../data/student';
import type { Context } from '../domain/workout';
import ScheduleSheet from '../../../core/components/ScheduleSheet';
import { useTrainingContext } from '../hooks/useTrainingContext';
import type { EnduranceStackParamList } from '../navigation/types';
import { BackButton } from '../../../core/components/BackButton';
import { getStrengthDraft, type ImportedStrength } from '../../../core/importedStrength';
import { useModuleSlots } from '../../../core/moduleSlots';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import { themedStyles } from '../../../core/theme/themedStyles';

/** Corrida (deste módulo) ou força (do módulo de força, pelo slot de importação). */
type Item = { key: string; name: string; day: DayKey | null } & (
  | { sport: 'run'; run: ImportedWorkout }
  | { sport: 'strength'; strength: ImportedStrength }
);

/** Nome + etapas sem os ids: dois treinos iguais dão a mesma assinatura. */
function signature(name: string, steps: unknown): string {
  return `${name.trim().toLowerCase()}|${JSON.stringify(steps, (k, v) => (k === 'id' ? undefined : v))}`;
}

function load(key: string): Item | null {
  const run = getDraft(key);
  if (run) return { key, name: run.name, day: run.day, sport: 'run', run };
  const strength = getStrengthDraft(key);
  if (strength) return { key, name: strength.name, day: strength.day as DayKey | null, sport: 'strength', strength };
  return null;
}

type Nav = NativeStackNavigationProp<EnduranceStackParamList, 'ImportReview'>;

const WEEKDAYS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const MONTHS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

function addDays(key: DayKey, n: number): DayKey {
  const [y, m, d] = key.split('-').map(Number);
  const x = new Date(y, m - 1, d + n);
  return keyOf(x.getFullYear(), x.getMonth(), x.getDate());
}

const parts = (key: DayKey) => {
  const [y, m, d] = key.split('-').map(Number);
  return { weekday: WEEKDAYS[new Date(y, m - 1, d).getDay()], day: d, month: MONTHS[m - 1] };
};

/** "14–20 DEZ" ou "28 DEZ–3 JAN" */
function rangeLabel(from: DayKey, to: DayKey): string {
  const a = parts(from);
  const b = parts(to);
  return a.month === b.month ? `${a.day}–${b.day} ${b.month}` : `${a.day} ${a.month}–${b.day} ${b.month}`;
}

// Revisão dos treinos lidos pela IA: desmarca o que não quer, muda a semana, toca para editar.
export default function ImportReviewScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { keys, student } = useRoute<RouteProp<EnduranceStackParamList, 'ImportReview'>>().params;
  const ownCtx = useTrainingContext();
  // Treinador importando para um aluno: alvos em % pelos limiares do aluno, agenda no calendário dele.
  const [studentCtx, setStudentCtx] = useState<Context | null>(null);
  const ctx = student ? studentCtx ?? ownCtx : ownCtx;
  // Dia escolhido na revisão para treino que veio sem dia. Na própria conta é opcional (sem dia vai para a
  // biblioteca); para o aluno, que não tem biblioteca, é obrigatório.
  const [picked, setPicked] = useState<Record<string, DayKey>>({});
  const [picking, setPicking] = useState<Item | null>(null);
  const { importer } = useModuleSlots();
  const [items, setItems] = useState<Item[]>([]);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [weeks, setWeeks] = useState(0);
  const [saving, setSaving] = useState(false);
  const saved = useRef(false);

  // Sair sem agendar descarta o que a IA leu: pede confirmação (botão voltar e gesto).
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (saved.current) return;
        e.preventDefault();
        Alert.alert('Descartar treinos lidos?', undefined, [
          { text: 'Continuar', style: 'cancel' },
          {
            text: 'Descartar',
            style: 'destructive',
            onPress: () => {
              track('import_review_discard');
              navigation.dispatch(e.data.action);
            },
          },
        ]);
      }),
    [navigation],
  );

  useEffect(() => {
    if (!student) return;
    const t = todayKey();
    fetchStudentEndurance(student.id, t, t)
      .then((d) => setStudentCtx(d.ctx))
      .catch((e) => console.warn('fetchStudentEndurance falhou', e));
  }, [student?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Recarrega ao voltar do editor (o rascunho pode ter mudado).
  useFocusEffect(
    useCallback(() => {
      setItems(keys.map(load).filter((w): w is Item => !!w && (w.sport === 'run' || !!importer)));
    }, [keys, importer]),
  );

  const dayOf = (w: Item) => (w.day ? addDays(w.day, weeks * 7) : picked[w.key] ?? null);
  const dated = items.filter((w) => w.day).map((w) => dayOf(w)!).sort();
  const chosen = items.filter((w) => !off.has(w.key));
  const allDated = chosen.length > 0 && chosen.every((w) => dayOf(w));
  const n = chosen.length;
  // Para o aluno tudo vai para o calendário: cada treino marcado precisa de um dia.
  const ready = n > 0 && (!student || allDated);
  const cta = `${allDated || student ? 'Agendar' : 'Salvar'} ${n} ${n === 1 ? 'treino' : 'treinos'}`;

  function toggle(key: string) {
    setOff((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function save() {
    if (!ready || saving) return;
    setSaving(true);
    try {
      // Para o aluno: cada treino de corrida também fica na biblioteca do treinador (como ao montar à mão),
      // uma vez só quando se repete (mesmo nome e mesmas etapas).
      const library = student ? new Set((await fetchWorkouts()).map((x) => signature(x.name, x.steps))) : null;
      for (const w of chosen) {
        const day = dayOf(w);
        if (student) {
          if (w.sport === 'strength') await importer?.save(w.strength, day, student);
          else {
            const sig = signature(w.name, w.run.steps);
            if (!library!.has(sig)) {
              await saveWorkout({ name: w.name, steps: w.run.steps, forStudents: true });
              library!.add(sig);
            }
            await saveStudentPlanned(student, { day: day!, name: w.name, steps: w.run.steps }, ctx);
          }
        } else if (w.sport === 'strength') await importer?.save(w.strength, day);
        else if (day) await scheduleWorkoutOnDays({ templateId: null, name: w.name, steps: w.run.steps }, [day]);
        else await saveWorkout({ name: w.name, steps: w.run.steps });
      }
      saved.current = true;
      track('import_save', { count: n, scheduled: allDated, student: !!student });
      navigation.goBack();
    } catch (e) {
      console.warn('salvar importação falhou', e);
      Alert.alert('Não foi possível salvar os treinos.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <BackButton onPress={() => navigation.goBack()} />
      {student ? <Text style={styles.forLine}>PARA {student.name.toUpperCase()}</Text> : null}
      <View style={[styles.header, student && { marginTop: 0 }]}>
        <Text style={styles.title}>
          {items.length} {items.length === 1 ? 'TREINO' : 'TREINOS'}
        </Text>
        {dated.length > 0 && (
          <View style={styles.week}>
            <Pressable onPress={() => setWeeks((w) => w - 1)} hitSlop={12}>
              <Ionicons name="chevron-back" size={16} color={colors.textSubtle} />
            </Pressable>
            <Text style={styles.weekText}>
              {rangeLabel(weekOf(dated[0])[0], weekOf(dated[dated.length - 1])[6])}
            </Text>
            <Pressable onPress={() => setWeeks((w) => w + 1)} hitSlop={12}>
              <Ionicons name="chevron-forward" size={16} color={colors.textSubtle} />
            </Pressable>
          </View>
        )}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: spacing.xl }} showsVerticalScrollIndicator={false}>
        {items.map((w) => {
          const day = dayOf(w);
          const p = day ? parts(day) : null;
          const on = !off.has(w.key);
          return (
            <Pressable
              key={w.key}
              onPress={() =>
                w.sport === 'strength'
                  ? importer?.open(navigation, w.key, day, student)
                  : student
                    ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      (navigation as any).navigate('StudentWorkoutBuilder', {
                        draft: w.key,
                        keepDraft: true,
                        student,
                        day: day ?? undefined,
                      })
                    : navigation.navigate('WorkoutBuilder', { draft: w.key, keepDraft: true })
              }
              style={({ pressed }) => [styles.card, !on && { opacity: 0.45 }, pressed && { opacity: 0.7 }]}
            >
              {!w.day ? (
                <Pressable
                  onPress={() => setPicking(w)}
                  hitSlop={8}
                  style={({ pressed }) => [styles.date, !p && styles.dateEmpty, pressed && { opacity: 0.7 }]}
                >
                  <Text style={styles.dateWeekday}>{p ? p.weekday : 'DIA'}</Text>
                  <Text style={[styles.dateDay, !p && { color: colors.textSubtle }]}>{p ? p.day : '?'}</Text>
                </Pressable>
              ) : p ? (
                <View style={styles.date}>
                  <Text style={styles.dateWeekday}>{p.weekday}</Text>
                  <Text style={styles.dateDay}>{p.day}</Text>
                </View>
              ) : null}
              <View style={{ flex: 1 }}>
                {w.sport === 'strength' && importer ? (
                  <importer.CardBody item={w.strength} />
                ) : w.sport === 'run' ? (
                  <RunBody w={w.run} ctx={ctx} />
                ) : null}
              </View>
              <Pressable onPress={() => toggle(w.key)} hitSlop={12} style={[styles.check, !on && styles.checkOff]}>
                {on && <Ionicons name="checkmark" size={15} color={colors.onPrimary} />}
              </Pressable>
            </Pressable>
          );
        })}
      </ScrollView>

      <Pressable
        onPress={save}
        disabled={!ready || saving}
        style={[styles.cta, { marginBottom: insets.bottom + spacing.md }, (!ready || saving) && { opacity: 0.35 }]}
      >
        {saving ? <Spinner onFill color={colors.onPrimary} /> : <Text style={styles.ctaText}>{cta}</Text>}
      </Pressable>
      <ScheduleSheet
        visible={!!picking}
        name={picking?.name ?? ''}
        single
        onClose={() => setPicking(null)}
        onConfirm={async ([d]) => {
          if (picking) setPicked((prev) => ({ ...prev, [picking.key]: d as DayKey }));
          setPicking(null);
        }}
      />
    </View>
  );
}

function RunBody({ w, ctx }: { w: ImportedWorkout; ctx: ReturnType<typeof useTrainingContext> }) {
  const t = totals(w.steps, ctx);
  const time = t.hasSeconds ? `${t.secondsEstimated ? '~' : ''}${formatClock(t.seconds)}` : '';
  const dist = t.hasMeters && t.meters > 0 ? formatPlannedKm(t) : '';
  return (
    <>
      <Text style={styles.name} numberOfLines={1}>
        {w.name}
      </Text>
      <Text style={styles.sub}>{[time, dist.toUpperCase()].filter(Boolean).join(' · ')}</Text>
      <View style={{ marginTop: spacing.sm }}>
        <WorkoutChart steps={w.steps} ctx={ctx} height={28} />
      </View>
    </>
  );
}

const mono = 'DMMono_400Regular';

const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
    marginBottom: spacing.lg,
  },
  forLine: headings.dayLine,
  title: headings.screenTitle,
  week: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 10 },
  weekText: { fontFamily: mono, fontSize: 14, color: colors.text },
  card: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: spacing.md,
    paddingRight: spacing.lg,
    marginBottom: spacing.md,
  },
  date: {
    width: 54,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateEmpty: { borderStyle: 'dashed', borderColor: colors.primaryBorder },
  dateWeekday: { fontFamily: mono, fontSize: 10, letterSpacing: 2, color: colors.primaryText },
  dateDay: { fontFamily: 'BebasNeue_400Regular', fontSize: 28, color: colors.text, lineHeight: 30 },
  name: { fontFamily: 'DMSans_400Regular', fontSize: 17, color: colors.text, marginTop: 2 },
  sub: { fontFamily: mono, fontSize: 12, color: colors.textSubtle, marginTop: 4 },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  checkOff: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.borderStrong },
  cta: { ...primaryButtonStyle, marginTop: spacing.md },
  ctaText: primaryButtonText,
}));
