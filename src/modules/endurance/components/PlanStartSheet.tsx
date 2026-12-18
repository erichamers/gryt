import { useEffect, useMemo, useRef, useState } from 'react';
import { track } from '../../../core/analytics';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { colors, spacing, labelTag } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';
import { BottomSheet } from '../../../core/components/BottomSheet';
import { monthWeeks } from '../../../core/components/ScheduleSheet';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import { formatDayText } from '../../../core/format/dayLine';
import { todayKey, type DayKey } from '../domain/calendar';
import { materialize, perWeek, planDays, type Plan } from '../domain/plans';
import type { Context } from '../domain/workout';
import { nextPlanDay, scheduleMany } from '../data/workouts';

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const WEEKDAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']; // 0 = segunda
const WEEKDAY_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

type Props = {
  plan: Plan;
  ctx: Context;
  visible: boolean;
  onClose: () => void;
  /** Depois de agendar: primeiro dia e quantos treinos. */
  onScheduled: (firstDay: DayKey, count: number) => void;
};

// Começar um plano pronto: a folha abre com tudo preenchido (dias sugeridos do plano, início hoje) e um toque agenda
// todos os treinos. "Trocar" abre os dias da semana ou o mês na mesma folha e "Pronto" volta ao resumo.
export default function PlanStartSheet({ plan, ctx, visible, onClose, onScheduled }: Props) {
  const today = todayKey();
  const need = perWeek(plan);
  const [weekdays, setWeekdays] = useState<number[]>(plan.defaultDays);
  const [start, setStart] = useState<DayKey>(today);
  const [view, setView] = useState(() => ({ year: Number(start.slice(0, 4)), month: Number(start.slice(5, 7)) - 1 }));
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<'summary' | 'days' | 'start'>('summary');
  const [width, setWidth] = useState(0);
  const ids = useRef<string[]>([]);
  // Pronto e Agendar ficam no mesmo lugar: um toque duplo em Pronto não pode agendar.
  const backAt = useRef(0);
  const cell = width ? Math.floor(width / 7) : 0;

  useEffect(() => {
    if (!visible) return;
    setWeekdays(plan.defaultDays);
    setStart(today);
    setView({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) - 1 });
    setBusy(false);
    setStep('summary');
    ids.current = [];
    if (visible) track('plan_start_open', { plan: plan.id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, plan.id]);

  const ready = weekdays.length === need;
  const days = useMemo(
    () => (ready ? planDays(plan, start, [...weekdays].sort((a, b) => a - b)) : []),
    [plan, start, weekdays, ready],
  );
  const daySet = useMemo(() => new Set(days), [days]);
  const weeks = useMemo(() => monthWeeks(view.year, view.month), [view]);
  const isCurrentMonth = `${view.year}-${String(view.month + 1).padStart(2, '0')}` <= today.slice(0, 7);

  function shift(delta: number) {
    const d = new Date(view.year, view.month + delta, 1);
    setView({ year: d.getFullYear(), month: d.getMonth() });
  }

  function toggleWeekday(i: number) {
    ids.current = [];
    // Com os dias já completos, tocar num dia novo troca o escolhido há mais tempo (a ordem guarda os toques).
    setWeekdays((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i].slice(-need)));
  }

  async function confirm() {
    if (!ready || busy || !days.length || Date.now() - backAt.current < 600) return;
    setBusy(true);
    try {
      const workouts = plan.weeks.flat();
      // Plano já começado (outro toque, outra tela aberta): não agenda de novo.
      const existing = ids.current.length ? null : await nextPlanDay(plan.id, today);
      if (existing) {
        onScheduled(existing, workouts.length);
        return;
      }
      await scheduleMany(
        workouts.map((w, i) => ({ day: days[i], ...materialize(w, ctx) })),
        ids.current,
        plan.id,
      );
      track('plan_start_done', { plan: plan.id, workouts: days.length });
      onScheduled(days[0], days.length);
    } catch (e) {
      console.warn('scheduleMany falhou', e);
      Alert.alert('Não foi possível agendar o plano.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={() => {
        track('plan_start_close', { plan: plan.id, step });
        onClose();
      }}
    >
      {step === 'summary' ? (
        <>
          <Text style={styles.label}>COMEÇAR PLANO</Text>
          <Text style={styles.question}>
            {plan.name.toUpperCase()} · {plan.weeks.length} SEMANAS
          </Text>
          <View style={styles.lines}>
            <View style={styles.line}>
              <Text style={styles.lineKey}>DIAS</Text>
              <Text style={styles.lineValue}>
                {[...weekdays]
                  .sort((x, y) => x - y)
                  .map((i) => WEEKDAY_SHORT[i])
                  .join(' · ')}
              </Text>
              <Pressable onPress={() => setStep('days')} hitSlop={12} style={({ pressed }) => pressed && { opacity: 0.7 }}>
                <Text style={styles.change}>Trocar</Text>
              </Pressable>
            </View>
            <View style={[styles.line, styles.lineBorder]}>
              <Text style={styles.lineKey}>COMEÇA</Text>
              <Text style={styles.lineValue}>{days.length ? formatDayText(days[0]) : ''}</Text>
              <Pressable onPress={() => setStep('start')} hitSlop={12} style={({ pressed }) => pressed && { opacity: 0.7 }}>
                <Text style={styles.change}>Trocar</Text>
              </Pressable>
            </View>
            <View style={[styles.line, styles.lineBorder]}>
              <Text style={styles.lineKey}>TERMINA</Text>
              <Text style={styles.lineValue}>{days.length ? formatDayText(days[days.length - 1]) : ''}</Text>
            </View>
          </View>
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
        </>
      ) : step === 'days' ? (
        <>
          <Text style={styles.label}>COMEÇAR PLANO</Text>
          <Text style={styles.question}>QUAIS DIAS VOCÊ VAI TREINAR?</Text>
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
          <Text style={styles.count}>
            {weekdays.length} DE {need}
          </Text>
          <Pressable
            style={({ pressed }) => [styles.btn, !ready && { opacity: 0.35 }, pressed && { opacity: 0.7 }]}
            disabled={!ready}
            onPress={() => {
              backAt.current = Date.now();
              track('plan_start_change', { plan: plan.id, what: 'days' });
              setStep('summary');
            }}
          >
            <Text style={styles.btnText}>Pronto</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={styles.label}>COMEÇAR PLANO</Text>
          <Text style={styles.question}>QUANDO COMEÇAR?</Text>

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

          <Pressable
            style={({ pressed }) => [styles.btn, pressed && { opacity: 0.7 }]}
            onPress={() => {
              backAt.current = Date.now();
              track('plan_start_change', { plan: plan.id, what: 'start' });
              setStep('summary');
            }}
          >
            <Text style={styles.btnText}>Pronto</Text>
          </Pressable>
        </>
      )}
    </BottomSheet>
  );
}

const mono = 'DMMono_400Regular';
const CIRCLE = 34;

const styles = themedStyles(() => ({
  label: {
    fontFamily: mono,
    fontSize: 12,
    letterSpacing: 3,
    color: colors.primaryText,
    ...labelTag,
  },
  question: {
    fontFamily: 'BebasNeue_400Regular',
    fontSize: 30,
    letterSpacing: 1,
    color: colors.text,
    marginTop: spacing.xs,
  },
  chips: { flexDirection: 'row', gap: 6, marginTop: spacing.md },
  count: {
    fontFamily: mono,
    fontSize: 12,
    letterSpacing: 1,
    color: colors.textSubtle,
    marginTop: spacing.sm,
  },
  lines: { marginTop: spacing.md },
  line: { flexDirection: 'row', alignItems: 'center', minHeight: 52 },
  lineBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  lineKey: {
    fontFamily: mono,
    fontSize: 12,
    letterSpacing: 2,
    color: colors.textSubtle,
    width: 84,
  },
  lineValue: { flex: 1, fontFamily: 'DMSans_400Regular', fontSize: 17, color: colors.text },
  change: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 15,
    color: colors.primaryText,
  },
  chip: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontFamily: mono, fontSize: 14, color: colors.textMuted },
  chipTextOn: { color: colors.onPrimary },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
  month: {
    flex: 1,
    fontFamily: 'BebasNeue_400Regular',
    fontSize: 30,
    color: colors.text,
    letterSpacing: 1,
  },
  year: { color: colors.textSubtle },
  arrow: {
    width: 40,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowText: { fontSize: 30, lineHeight: 34, color: colors.text },
  row: { flexDirection: 'row' },
  weekday: {
    fontFamily: mono,
    fontSize: 12,
    color: colors.textSubtle,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  cell: { alignItems: 'center', height: 44 },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleOn: { backgroundColor: colors.primary },
  day: { fontFamily: mono, fontSize: 15, color: colors.text },
  dayOff: { color: colors.textHint },
  dayToday: { color: colors.primaryText },
  dayOn: { color: colors.onPrimary },
  ring: {
    width: 6,
    height: 6,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    marginTop: 1,
  },
  btn: { ...primaryButtonStyle, marginTop: spacing.lg },
  btnText: primaryButtonText,
}));
