import { useEffect, useMemo, useState } from 'react';
import { track } from '../analytics';
import { Pressable, Text, View } from 'react-native';
import { Spinner } from './Spinner';
import { colors, spacing, labelTag } from '../theme';
import { primaryButtonStyle, primaryButtonText } from './PrimaryButton';
import { themedStyles } from '../theme/themedStyles';
import { BottomSheet } from './BottomSheet';

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const WEEKDAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']; // semana começa na segunda

const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** "21 dez" (com ano se não for o atual). */
const shortDay = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return `${d} ${MONTHS_SHORT[m - 1]}${y !== new Date().getFullYear() ? ` ${y}` : ''}`;
};
const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Semanas (segunda a domingo) que cobrem o mês. */
export function monthWeeks(year: number, month: number): { key: string; day: number; inMonth: boolean }[][] {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - ((first.getDay() + 6) % 7));
  const weeks = [];
  for (let w = 0; w < 6; w++) {
    const week = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + i);
      week.push({ key: keyOf(d), day: d.getDate(), inMonth: d.getMonth() === month });
    }
    if (w > 0 && !week.some((d) => d.inMonth)) break;
    weeks.push(week);
  }
  return weeks;
}

type Props = {
  visible: boolean;
  /** Nome do treino, embaixo do rótulo. */
  name: string;
  onClose: () => void;
  /** Recebe os dias escolhidos (YYYY-MM-DD, em ordem). Fecha a folha quando termina sem erro. */
  onConfirm: (days: string[]) => Promise<void>;
  /** Um dia só: tocar outro dia troca a escolha. */
  single?: boolean;
  /** Reagendar: dia em que o treino está hoje (contorno cinza, não se escolhe). Troca os textos para mover. */
  moveFrom?: string;
};

// Agendar um treino da biblioteca em um ou mais dias (corrida e força). Folha de baixo no padrão do app.
export default function ScheduleSheet({ visible, name, onClose, onConfirm, single, moveFrom }: Props) {
  const today = keyOf(new Date());
  const ev = moveFrom ? 'reschedule' : 'schedule';
  const [view, setView] = useState(() => ({ year: new Date().getFullYear(), month: new Date().getMonth() }));
  const [days, setDays] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [width, setWidth] = useState(0);
  const cell = width ? Math.floor(width / 7) : 0;

  useEffect(() => {
    if (!visible) return;
    track(`${ev}_open`);
    // Reagendar um treino de mês futuro: abre no mês dele (dia atual com contorno à vista).
    const d = moveFrom && moveFrom > today ? new Date(`${moveFrom}T12:00:00`) : new Date();
    setView({ year: d.getFullYear(), month: d.getMonth() });
    setDays([]);
    setBusy(false);
  }, [visible]);

  const weeks = useMemo(() => monthWeeks(view.year, view.month), [view]);
  // Não volta para antes do mês atual: dias passados não se agendam.
  const isCurrentMonth = `${view.year}-${pad(view.month + 1)}` <= today.slice(0, 7);

  function shift(delta: number) {
    const d = new Date(view.year, view.month + delta, 1);
    setView({ year: d.getFullYear(), month: d.getMonth() });
  }

  function toggle(key: string) {
    if (!days.length) track(`${ev}_pick_day`);
    if (single || moveFrom) setDays((prev) => (prev.includes(key) ? [] : [key]));
    else setDays((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key].sort()));
  }

  async function confirm() {
    if (!days.length || busy) return;
    setBusy(true);
    track(`${ev}_confirm`, { days: days.length });
    try {
      await onConfirm(days);
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={() => {
        track(`${ev}_close`, { picked: days.length });
        onClose();
      }}
    >
      <Text style={styles.label}>{moveFrom ? 'REAGENDAR' : 'AGENDAR'}</Text>
      <Text style={styles.name} numberOfLines={1}>
        {name}
      </Text>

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
                  const on = days.includes(d.key);
                  const from = d.key === moveFrom && d.inMonth;
                  return (
                    <Pressable
                      key={d.key}
                      disabled={past || from}
                      onPress={() => toggle(d.key)}
                      style={[styles.cell, { width: cell }]}
                    >
                      {/* key: no Android, pintar a bolinha que já existe sai quadrado; recriada, sai redonda. */}
                      <View key={on ? 'on' : 'off'} style={[styles.circle, from && styles.circleFrom, on && styles.circleOn]}>
                        <Text
                          style={[
                            styles.day,
                            (!d.inMonth || past) && styles.dayOff,
                            d.key === today && styles.dayToday,
                            from && styles.dayFrom,
                            on && styles.dayOn,
                          ]}
                        >
                          {d.day}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </>
        )}
      </View>

      <Pressable
        style={({ pressed }) => [styles.btn, !days.length && { opacity: 0.35 }, pressed && { opacity: 0.7 }]}
        disabled={!days.length || busy}
        onPress={confirm}
      >
        {busy ? (
          <Spinner onFill color={colors.onPrimary} />
        ) : (
          <Text style={styles.btnText}>
            {moveFrom
              ? days.length
                ? `Mover para ${shortDay(days[0])}`
                : 'Mover'
              : days.length > 1
                ? `Agendar ${days.length} dias`
                : 'Agendar'}
          </Text>
        )}
      </Pressable>
    </BottomSheet>
  );
}

const mono = 'DMMono_400Regular';
const CIRCLE = 36;

const styles = themedStyles(() => ({
  label: { fontFamily: mono, fontSize: 12, letterSpacing: 3, color: colors.primaryText, ...labelTag },
  name: { fontFamily: 'DMSans_400Regular', fontSize: 17, color: colors.text, marginTop: spacing.xs },
  header: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg, marginBottom: spacing.md },
  month: { flex: 1, fontFamily: 'BebasNeue_400Regular', fontSize: 30, color: colors.text, letterSpacing: 1 },
  year: { color: colors.textSubtle },
  arrow: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center' },
  arrowText: { fontSize: 30, lineHeight: 34, color: colors.text },
  row: { flexDirection: 'row' },
  weekday: { fontFamily: mono, fontSize: 12, color: colors.textSubtle, textAlign: 'center', marginBottom: spacing.sm },
  cell: { alignItems: 'center', height: 44 },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleOn: { backgroundColor: colors.primary },
  circleFrom: { borderWidth: 1.5, borderColor: colors.textHint },
  day: { fontFamily: mono, fontSize: 15, color: colors.text },
  dayOff: { color: colors.textHint },
  dayToday: { color: colors.primaryText },
  dayFrom: { color: colors.textSubtle },
  dayOn: { color: colors.onPrimary },
  btn: { ...primaryButtonStyle, marginTop: spacing.lg },
  btnText: primaryButtonText,
}));
