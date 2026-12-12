import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { colors, spacing } from '../../../core/theme';
import { MONTH_NAMES, WEEKDAY_LABELS, type DayKey, type GridDay } from '../domain/calendar';
import { formatKm } from '../domain/format';
import { themedStyles } from '../../../core/theme/themedStyles';

/** O que mostrar num dia: hoje só atividades feitas; depois, treinos planejados também. */
export type DayMark = { distanceKm: number | null; count: number; planned?: boolean };

type Props = {
  year: number;
  month: number;
  weeks: GridDay[][];
  selected: DayKey;
  today: DayKey;
  marks: Record<DayKey, DayMark>;
  onSelect: (key: DayKey) => void;
  onPrev: () => void;
  onNext: () => void;
};

export default function MonthCalendar({ year, month, weeks, selected, today, marks, onSelect, onPrev, onNext }: Props) {
  // Largura medida: flex:1 em linhas de 7 colunas já rendeu colunas desiguais no RN.
  const [width, setWidth] = useState(0);
  const cell = width ? Math.floor(width / 7) : 0;

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.header}>
        <Text style={styles.month}>
          {MONTH_NAMES[month]} <Text style={styles.year}>{year}</Text>
        </Text>
        <View style={styles.arrows}>
          <Pressable onPress={onPrev} hitSlop={12} style={styles.arrow}>
            <Text style={styles.arrowText}>‹</Text>
          </Pressable>
          <Pressable onPress={onNext} hitSlop={12} style={styles.arrow}>
            <Text style={styles.arrowText}>›</Text>
          </Pressable>
        </View>
      </View>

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
                const mark = marks[d.key];
                const isSelected = d.key === selected;
                const isToday = d.key === today;
                return (
                  <Pressable key={d.key} onPress={() => onSelect(d.key)} style={[styles.cell, { width: cell }]}>
                    <View style={[styles.dayCircle, isSelected && styles.dayCircleSelected]}>
                      <Text
                        style={[
                          styles.day,
                          !d.inMonth && styles.dayOut,
                          isToday && styles.dayToday,
                          isSelected && styles.daySelected,
                        ]}
                      >
                        {d.day}
                      </Text>
                    </View>
                    {mark && mark.count === 0 && mark.planned ? (
                      <View style={[styles.ring, !d.inMonth && { opacity: 0.4 }]} />
                    ) : mark ? (
                      mark.distanceKm ? (
                        <Text style={[styles.km, !d.inMonth && styles.dayOut]} numberOfLines={1}>
                          {formatKm(mark.distanceKm * 1000)}
                        </Text>
                      ) : (
                        <View style={[styles.dot, !d.inMonth && { opacity: 0.4 }]} />
                      )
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
  );
}

const mono = 'DMMono_400Regular';
const CIRCLE = 34;

const styles = themedStyles(() => ({
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  month: { flex: 1, fontFamily: 'BebasNeue_400Regular', fontSize: 30, color: colors.text, letterSpacing: 1 },
  year: { color: colors.textSubtle },
  arrows: { flexDirection: 'row' },
  arrow: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center' },
  arrowText: { fontSize: 30, lineHeight: 34, color: colors.text },
  row: { flexDirection: 'row' },
  weekday: { fontFamily: mono, fontSize: 12, color: colors.textSubtle, textAlign: 'center', marginBottom: spacing.sm },
  cell: { alignItems: 'center', paddingTop: 2, height: 52 },
  dayCircle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleSelected: { backgroundColor: colors.primary },
  day: { fontFamily: mono, fontSize: 15, color: colors.text },
  dayOut: { color: colors.textHint },
  dayToday: { color: colors.primaryText },
  daySelected: { color: colors.onPrimary },
  km: { fontFamily: mono, fontSize: 10, color: colors.primaryText, marginTop: 2 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primaryGraphic, marginTop: 6 },
  ring: { width: 6, height: 6, borderRadius: 3, borderWidth: 1, borderColor: colors.primaryBorder, marginTop: 6 },
  markSpace: { height: 12 },
}));
