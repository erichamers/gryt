import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { colors, spacing, labelTag } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';
import { BottomSheet } from '../../../core/components/BottomSheet';
import { monthWeeks } from '../../../core/components/ScheduleSheet';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import { formatDayLine } from '../../../core/format/dayLine';
import { todayKey, type DayKey } from '../domain/calendar';
import { materialize, perWeek, planDays, type Plan } from '../domain/plans';
import type { Context } from '../domain/workout';
import { scheduleMany } from '../data/workouts';

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const WEEKDAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']; // 0 = segunda

const weekdayOf = (key: DayKey) => {
  const [y, m, d] = key.split('-').map(Number);
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
};

/** Primeiro dia de hoje em diante que cai num dos dias da semana escolhidos. */
function firstDayFrom(from: DayKey, weekdays: number[]): DayKey {
  const [y, m, d] = from.split('-').map(Number);
  const cur = new Date(y, m - 1, d);
  for (let i = 0; i < 7; i++) {
    const key = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
    if (weekdays.includes(weekdayOf(key))) return key;
    cur.setDate(cur.getDate() + 1);
  }
  return from;
}

type Props = {
  plan: Plan;
  ctx: Context;
  visible: boolean;
  onClose: () => void;
  /** Depois de agendar: primeiro dia e quantos treinos. */
  onScheduled: (firstDay: DayKey, count: number) => void;
};

// Começar um plano pronto: dias da semana e dia de início; agenda todos os treinos de uma vez.
export default function PlanStartSheet({ plan, ctx, visible, onClose, onScheduled }: Props) {
  const today = todayKey();
  const need = perWeek(plan);
  const [weekdays, setWeekdays] = useState<number[]>(plan.defaultDays);
  const [start, setStart] = useState<DayKey>(() => firstDayFrom(today, plan.defaultDays));
  const [view, setView] = useState(() => ({ year: Number(start.slice(0, 4)), month: Number(start.slice(5, 7)) - 1 }));
  const [busy, setBusy] = useState(false);
  const [width, setWidth] = useState(0);
  const ids = useRef<string[]>([]);
  const cell = width ? Math.floor(width / 7) : 0;

  useEffect(() => {
    if (!visible) return;
    const first = firstDayFrom(today, plan.defaultDays);
    setWeekdays(plan.defaultDays);
    setStart(first);
    setView({ year: Number(first.slice(0, 4)), month: Number(first.slice(5, 7)) - 1 });
    setBusy(false);
    ids.current = [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, plan.id]);

  const ready = weekdays.length === need;
  const days = useMemo(() => (ready ? planDays(plan, start, weekdays) : []), [plan, start, weekdays, ready]);
  const daySet = useMemo(() => new Set(days), [days]);
  const weeks = useMemo(() => monthWeeks(view.year, view.month), [view]);
  const isCurrentMonth = `${view.year}-${String(view.month + 1).padStart(2, '0')}` <= today.slice(0, 7);

  function shift(delta: number) {
    const d = new Date(view.year, view.month + delta, 1);
    setView({ year: d.getFullYear(), month: d.getMonth() });
  }

  function toggleWeekday(i: number) {
    ids.current = [];
    setWeekdays((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i].sort()));
  }

  async function confirm() {
    if (!ready || busy || !days.length) return;
    setBusy(true);
    try {
      const workouts = plan.weeks.flat();
      await scheduleMany(
        workouts.map((w, i) => ({ day: days[i], ...materialize(w, ctx) })),
        ids.current,
      );
      onScheduled(days[0], days.length);
    } catch (e) {
      console.warn('scheduleMany falhou', e);
      Alert.alert('Não foi possível agendar o plano.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text style={styles.label}>COMEÇAR PLANO</Text>
      <Text style={styles.name}>{plan.name}</Text>

      <Text style={[styles.label, { marginTop: spacing.lg }]}>DIAS</Text>
      <View style={styles.chips}>
        {WEEKDAYS.map((d, i) => {
          const on = weekdays.includes(i);
          return (
            <Pressable
              key={i}
              onPress={() => toggleWeekday(i)}
              style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && { opacity: 0.7 }]}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{d}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.label}>INÍCIO</Text>
      <View style={styles.header}>
        <Text style={styles.month}>
          {MONTHS[view.month]} <Text style={styles.year}>{view.year}</Text>
        </Text>
        <Pressable onPress={() => shift(-1)} disabled={isCurrentMonth} hitSlop={12} style={styles.arrow}>
          <Text style={[styles.arrowText, isCurrentMonth && { color: colors.textHint }]}>‹</Text>
        </Pressable>
        <Pressable onPress={() => shift(1)} hitSlop={12} style={styles.arrow}>
          <Text style={styles.arrowText}>›</Text>
        </Pressable>
      </View>

      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {cell > 0 && (
          <>
            <View style={styles.row}>
              {WEEKDAYS.map((d, i) => (
                <Text key={i} style={[styles.weekday, { width: cell }]}>
                  {d}
                </Text>
              ))}
            </View>
            {weeks.map((week) => (
              <View key={week[0].key} style={styles.row}>
                {week.map((d) => {
                  const past = d.key < today;
                  const on = d.key === days[0] || (!days.length && d.key === start);
                  const planned = !on && daySet.has(d.key);
                  return (
                    <Pressable
                      key={d.key}
                      disabled={past}
                      onPress={() => {
                        ids.current = [];
                        setStart(d.key);
                      }}
                      style={[styles.cell, { width: cell }]}
                    >
                      <View style={[styles.circle, on && styles.circleOn]}>
                        <Text
                          style={[
                            styles.day,
                            (!d.inMonth || past) && styles.dayOff,
                            d.key === today && styles.dayToday,
                            on && styles.dayOn,
                          ]}
                        >
                          {d.day}
                        </Text>
                      </View>
                      {planned ? <View style={styles.ring} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </>
        )}
      </View>

      {days.length ? <Text style={styles.end}>TERMINA {formatDayLine(days[days.length - 1])}</Text> : null}

      <Pressable
        style={({ pressed }) => [styles.btn, !ready && { opacity: 0.35 }, pressed && { opacity: 0.7 }]}
        disabled={!ready || busy}
        onPress={confirm}
      >
        {busy ? (
          <ActivityIndicator color={colors.onPrimary} />
        ) : (
          <Text style={styles.btnText}>Agendar {plan.weeks.flat().length} treinos</Text>
        )}
      </Pressable>
    </BottomSheet>
  );
}

const mono = 'DMMono_400Regular';
const CIRCLE = 34;

const styles = themedStyles(() => ({
  label: { fontFamily: mono, fontSize: 12, letterSpacing: 3, color: colors.primaryText, ...labelTag },
  name: { fontFamily: 'DMSans_400Regular', fontSize: 17, color: colors.text, marginTop: spacing.xs },
  chips: { flexDirection: 'row', gap: 6, marginTop: spacing.sm, marginBottom: spacing.lg },
  chip: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontFamily: mono, fontSize: 14, color: colors.textMuted },
  chipTextOn: { color: colors.onPrimary },
  header: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.xs, marginBottom: spacing.sm },
  month: { flex: 1, fontFamily: 'BebasNeue_400Regular', fontSize: 30, color: colors.text, letterSpacing: 1 },
  year: { color: colors.textSubtle },
  arrow: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center' },
  arrowText: { fontSize: 30, lineHeight: 34, color: colors.text },
  row: { flexDirection: 'row' },
  weekday: { fontFamily: mono, fontSize: 12, color: colors.textSubtle, textAlign: 'center', marginBottom: spacing.sm },
  cell: { alignItems: 'center', height: 44 },
  circle: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, alignItems: 'center', justifyContent: 'center' },
  circleOn: { backgroundColor: colors.primary },
  day: { fontFamily: mono, fontSize: 15, color: colors.text },
  dayOff: { color: colors.textHint },
  dayToday: { color: colors.primaryText },
  dayOn: { color: colors.onPrimary },
  ring: { width: 6, height: 6, borderRadius: 3, borderWidth: 1, borderColor: colors.primaryBorder, marginTop: 1 },
  end: { fontFamily: mono, fontSize: 12, letterSpacing: 1, color: colors.textSubtle, marginTop: spacing.xs },
  btn: { ...primaryButtonStyle, marginTop: spacing.lg },
  btnText: primaryButtonText,
}));
