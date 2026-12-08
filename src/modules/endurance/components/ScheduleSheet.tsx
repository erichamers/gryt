import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../../../core/theme';
import { fetchPlannedBetween, scheduleWorkoutOnDays } from '../data/workouts';
import { MONTH_NAMES, WEEKDAY_LABELS, monthGrid, todayKey, type DayKey } from '../domain/calendar';
import type { Workout } from '../domain/workout';

type Props = {
  workout: Workout | null;
  /** Dia já marcado ao abrir (ex.: o dia tocado no calendário). */
  initialDay?: DayKey;
  onDone: () => void;
  onClose: () => void;
};

// Folha para agendar um treino em vários dias: toca nos dias e confirma.
export default function ScheduleSheet({ workout, initialDay, onDone, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const today = todayKey();
  const [view, setView] = useState(() => monthOf(initialDay ?? today));
  const [selected, setSelected] = useState<DayKey[]>([]);
  const [planned, setPlanned] = useState<Set<DayKey>>(new Set());
  const [saving, setSaving] = useState(false);
  const [width, setWidth] = useState(0);
  // Ids dos agendamentos desta abertura: uma nova tentativa depois de erro não duplica.
  const ids = useRef<Record<DayKey, string>>({});

  useEffect(() => {
    if (!workout) return;
    ids.current = {};
    setSelected(initialDay && initialDay >= today ? [initialDay] : []);
    setView(monthOf(initialDay ?? today));
  }, [workout, initialDay, today]);

  const weeks = useMemo(() => monthGrid(view.year, view.month), [view]);

  useEffect(() => {
    if (!workout) return;
    let alive = true;
    fetchPlannedBetween(weeks[0][0].key, weeks[weeks.length - 1][6].key)
      .then((list) => alive && setPlanned(new Set(list.map((p) => p.day))))
      .catch((e) => console.warn('fetchPlannedBetween falhou', e));
    return () => {
      alive = false;
    };
  }, [weeks, workout]);

  function toggle(key: DayKey) {
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  async function confirm() {
    if (!workout || !selected.length) return;
    setSaving(true);
    try {
      const templateId = workout.templateId !== undefined ? workout.templateId : workout.id;
      await scheduleWorkoutOnDays({ templateId, name: workout.name, steps: workout.steps }, [...selected].sort(), ids.current);
      onDone();
    } catch (e) {
      console.warn('scheduleWorkoutOnDays falhou', e);
      Alert.alert('Não foi possível agendar o treino.');
    } finally {
      setSaving(false);
    }
  }

  const cell = width ? Math.floor(width / 7) : 0;
  const n = selected.length;

  return (
    <Modal visible={!!workout} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.fill}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.handle} />
          <Text style={styles.label}>AGENDAR</Text>
          <Text style={styles.name} numberOfLines={1}>
            {workout?.name}
          </Text>

          <View style={styles.header}>
            <Text style={styles.month}>
              {MONTH_NAMES[view.month].toUpperCase()} <Text style={styles.year}>{view.year}</Text>
            </Text>
            <Pressable onPress={() => setView(shift(view, -1))} hitSlop={12} style={styles.arrow}>
              <Text style={styles.arrowText}>‹</Text>
            </Pressable>
            <Pressable onPress={() => setView(shift(view, 1))} hitSlop={12} style={styles.arrow}>
              <Text style={styles.arrowText}>›</Text>
            </Pressable>
          </View>

          <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
            {cell > 0 && (
              <>
                <View style={styles.row}>
                  {WEEKDAY_LABELS.map((d, i) => (
                    <Text key={i} style={[styles.weekday, { width: cell }]}>
                      {d}
                    </Text>
                  ))}
                </View>
                {weeks.map((week) => (
                  <View key={week[0].key} style={styles.row}>
                    {week.map((d) => {
                      const past = d.key < today;
                      const on = selected.includes(d.key);
                      return (
                        <Pressable
                          key={d.key}
                          disabled={past || !d.inMonth}
                          onPress={() => toggle(d.key)}
                          style={[styles.cell, { width: cell }]}
                        >
                          <View style={[styles.circle, on && styles.circleOn]}>
                            <Text
                              style={[
                                styles.day,
                                d.key === today && styles.dayToday,
                                (past || !d.inMonth) && styles.dayOff,
                                on && styles.dayOn,
                              ]}
                            >
                              {d.inMonth ? d.day : ''}
                            </Text>
                          </View>
                          {d.inMonth && planned.has(d.key) ? (
                            <View style={styles.ring} />
                          ) : (
                            <View style={styles.markSpace} />
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </>
            )}
          </View>

          <Pressable
            style={[styles.btn, (!n || saving) && { opacity: 0.35 }]}
            disabled={!n || saving}
            onPress={confirm}
          >
            {saving ? (
              <ActivityIndicator color={colors.background} />
            ) : (
              <Text style={styles.btnText}>{n > 1 ? `Agendar em ${n} dias` : 'Agendar'}</Text>
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function monthOf(key: DayKey) {
  const [y, m] = key.split('-').map(Number);
  return { year: y, month: m - 1 };
}

function shift(v: { year: number; month: number }, delta: number) {
  const d = new Date(v.year, v.month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

const mono = 'DMMono_400Regular';
const CIRCLE = 34;

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.screenHorizontal,
    paddingTop: spacing.md,
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  label: { fontFamily: mono, fontSize: 12, letterSpacing: 3, color: colors.primary, marginBottom: spacing.xs },
  name: { fontFamily: 'DMSans_400Regular', fontSize: 19, color: colors.text, marginBottom: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  month: { flex: 1, fontFamily: 'BebasNeue_400Regular', fontSize: 30, color: colors.text, letterSpacing: 1 },
  year: { color: colors.textSubtle },
  arrow: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center' },
  arrowText: { fontSize: 30, lineHeight: 34, color: colors.text },
  row: { flexDirection: 'row' },
  weekday: { fontFamily: mono, fontSize: 12, color: colors.textSubtle, textAlign: 'center', marginBottom: spacing.sm },
  cell: { alignItems: 'center', paddingTop: 2, height: 50 },
  circle: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, alignItems: 'center', justifyContent: 'center' },
  circleOn: { backgroundColor: colors.primary },
  day: { fontFamily: mono, fontSize: 15, color: colors.text },
  dayToday: { color: colors.primary },
  dayOff: { color: colors.textHint },
  dayOn: { color: colors.background },
  ring: { width: 6, height: 6, borderRadius: 3, borderWidth: 1, borderColor: colors.primary, marginTop: 4 },
  markSpace: { height: 10 },
  btn: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  btnText: { fontFamily: 'DMSans_500Medium', fontSize: 17, color: colors.background },
});
