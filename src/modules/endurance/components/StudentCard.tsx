import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { colors, spacing } from '../../../core/theme';
import { useModuleSlots, type DayEntry } from '../../../core/moduleSlots';
import type { Person } from '../../../core/coach';
import { fetchStudentEndurance, type StudentEndurance } from '../data/student';
import { activityDayKey, todayKey, weekOf, WEEKDAY_LABELS, type DayKey } from '../domain/calendar';
import { computeLoad, loadWindowStart, STATUS_INFO } from '../domain/load';
import { pairDone, withManualDone } from '../domain/done';
import { formatKm } from '../domain/format';
import { themedStyles } from '../../../core/theme/themedStyles';

type DayState = 'done' | 'missed' | 'planned' | 'rest';

// Card de um aluno na aba Alunos: status de carga, a semana (feito, perdido, agendado) e o último treino.
export default function StudentCard({ student, onPress }: { student: Person; onPress: () => void }) {
  const { days: other } = useModuleSlots();
  const [data, setData] = useState<{ d: StudentEndurance; extra: DayEntry[] } | null>(null);
  const today = todayKey();
  const week = useMemo(() => weekOf(today), [today]);

  useEffect(() => {
    let alive = true;
    const from = loadWindowStart(today);
    const to = week[6];
    Promise.all([
      fetchStudentEndurance(student.id, from, to),
      other ? other.fetchDays(from, to, student.id).catch(() => [] as DayEntry[]) : Promise.resolve([] as DayEntry[]),
    ])
      .then(([d, extra]) => alive && setData({ d, extra }))
      .catch((e) => console.warn('StudentCard falhou', e));
    return () => {
      alive = false;
    };
  }, [student.id, today, week, other]);

  const view = useMemo(() => {
    if (!data) return null;
    const { d, extra } = data;
    const runs = withManualDone(d.activities, d.planned, d.ctx);
    const past = runs.filter((a) => activityDayKey(a.startTime, a.utcOffsetS) <= today);
    const load = computeLoad(past, d.ctx.profile, today, d.connectedAt);

    let plannedCount = 0;
    let doneCount = 0;
    const states: DayState[] = week.map((day) => {
      const dayRuns = runs.filter((a) => activityDayKey(a.startTime, a.utcOffsetS) === day);
      const dayPlanned = d.planned.filter((p) => p.day === day);
      const { doneBy } = pairDone(dayPlanned, dayRuns);
      const dayOther = extra.filter((e) => e.day === day);
      const planned = dayPlanned.length + dayOther.length;
      const doneItems = dayPlanned.filter((p) => doneBy[p.id] || p.doneAt).length + dayOther.filter((e) => e.done).length;
      plannedCount += planned;
      doneCount += doneItems;
      if (doneItems > 0 || dayRuns.length > 0) return 'done';
      if (planned > 0) return day < today ? 'missed' : 'planned';
      return 'rest';
    });

    // Último treino: corrida ou força feita mais recente.
    const lastRun = [...past].sort((a, b) => b.startTime.localeCompare(a.startTime))[0];
    const lastRunDay = lastRun ? activityDayKey(lastRun.startTime, lastRun.utcOffsetS) : null;
    const lastOther = extra.filter((e) => e.done && e.day <= today).sort((a, b) => b.day.localeCompare(a.day))[0];
    let last: string | null = null;
    if (lastRun && (!lastOther || lastRunDay! >= lastOther.day)) {
      last = `Corrida${lastRun.distanceM ? ` ${formatKm(lastRun.distanceM)} km` : ''} · ${ago(lastRunDay!, today)}`;
    } else if (lastOther) {
      last = `${other?.label ?? 'Treino'} · ${ago(lastOther.day, today)}`;
    }

    return { load, states, plannedCount, doneCount, last };
  }, [data, week, today, other]);

  const status = view?.load
    ? view.load.calibrating
      ? 'CALIBRANDO'
      : STATUS_INFO[view.load.status].name
    : null;

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}>
      <View style={styles.head}>
        <Avatar name={student.name} url={student.avatarUrl} />
        <View style={styles.headText}>
          <Text style={styles.name} numberOfLines={1}>
            {student.name}
          </Text>
          {status ? (
            <Text style={[styles.status, view?.load && !view.load.calibrating && view.load.status === 'building' && styles.statusGood]}>
              {status}
            </Text>
          ) : null}
          {view?.last ? (
            <Text style={styles.last} numberOfLines={1}>
              {view.last}
            </Text>
          ) : null}
        </View>
        <Text style={[styles.ratio, view && view.plannedCount > 0 && view.doneCount === 0 && styles.ratioDim]}>
          {view && view.plannedCount > 0 ? `${view.doneCount}/${view.plannedCount}` : ''}
        </Text>
      </View>
      <View style={styles.week}>
        {week.map((day, i) => (
          <View key={day} style={styles.weekDay}>
            <Text style={styles.weekLabel}>{WEEKDAY_LABELS[i]}</Text>
            <View style={[styles.square, view ? squareStyle[view.states[i]] : null]} />
          </View>
        ))}
      </View>
    </Pressable>
  );
}

function ago(day: DayKey, today: DayKey): string {
  const toDate = (k: DayKey) => {
    const [y, m, d] = k.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const n = Math.round((toDate(today) - toDate(day)) / 86400000);
  if (n <= 0) return 'hoje';
  if (n === 1) return 'ontem';
  return `há ${n} dias`;
}

function Avatar({ name, url }: { name: string; url: string | null }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
  return (
    <View style={styles.avatar}>
      {url ? <Image source={{ uri: url }} style={styles.avatarImg} /> : <Text style={styles.initials}>{initials}</Text>}
    </View>
  );
}

const mono = 'DMMono_400Regular';

const styles = themedStyles(() => ({
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, marginBottom: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headText: { flex: 1 },
  name: { fontFamily: 'DMSans_400Regular', fontSize: 17, color: colors.text },
  status: { fontFamily: mono, fontSize: 11, letterSpacing: 2, color: colors.text, marginTop: 2 },
  statusGood: { color: colors.primaryText },
  last: { fontFamily: mono, fontSize: 12, color: colors.textSubtle, marginTop: 2 },
  ratio: { fontFamily: mono, fontSize: 20, color: colors.text },
  ratioDim: { color: colors.textSubtle },
  week: { flexDirection: 'row', marginTop: spacing.md },
  weekDay: { flex: 1, alignItems: 'center' },
  weekLabel: { fontFamily: mono, fontSize: 11, color: colors.textSubtle },
  square: { width: 22, height: 22, borderRadius: 6, marginTop: 5, backgroundColor: colors.surfaceAlt },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: 44, height: 44 },
  initials: { fontFamily: mono, fontSize: 15, color: colors.text },
}));

const squareStyle: Record<DayState, object> = themedStyles(() => ({
  done: { backgroundColor: colors.primaryGraphic },
  missed: { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.textSubtle },
  planned: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.primaryBorder },
  rest: {},
}));
