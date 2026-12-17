import { Keyboard, Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors } from '../../../core/theme';
import { formatKg, parseKg } from '../domain/stats';
import type { SetEntry } from '../domain/types';
import { themedStyles } from '../../../core/theme/themedStyles';

type Props = {
  sets: SetEntry[];
  onChange: (sets: SetEntry[]) => void;
  /** plan: montar treino (KG, REPS, remover). live: treinando (ANTERIOR, check). */
  mode: 'plan' | 'live';
  /** Planejado (placeholder em cinza) e anterior, por índice da série. */
  planned?: SetEntry[];
  previous?: SetEntry[];
  onDone?: (index: number) => void;
  /** Treinando: tirar a série (também tira o planejado dela). */
  onRemove?: (index: number) => void;
};

const mono = 'DMMono_400Regular';

// Tabela de séries com peso e repetições digitáveis.
export default function SetTable({ sets, onChange, mode, planned, previous, onDone, onRemove }: Props) {
  const live = mode === 'live';
  // ANTERIOR: treinando, e também montando quando há histórico (treinador montando para o aluno).
  const showPrev = live || !!previous;
  // Com o × de série, as colunas apertam: número e entradas um pouco menores, para as caixas respirarem.
  const tight = live && !!onRemove;
  const update = (i: number, patch: Partial<SetEntry>) =>
    onChange(sets.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  // Montando: mudar peso/reps de uma série leva junto as seguintes que estavam iguais a ela (ou vazias).
  const cascade = (i: number, field: 'kg' | 'reps', value: number | null) => {
    if (live) return update(i, { [field]: value });
    const old = sets[i][field];
    onChange(
      sets.map((s, j) => {
        if (j === i) return { ...s, [field]: value };
        if (j > i && (s[field] === old || s[field] === null)) return { ...s, [field]: value };
        return s;
      }),
    );
  };

  return (
    <View>
      <View style={styles.row}>
        <Text numberOfLines={1} style={[styles.th, styles.colN, tight && styles.colNTight]}>SÉRIE</Text>
        {showPrev && <Text style={[styles.th, styles.colPrev, tight && styles.colPrevTight]}>ANTERIOR</Text>}
        <Text style={[styles.th, styles.colIn]}>KG</Text>
        <Text style={[styles.th, styles.colIn]}>REPS</Text>
        <View style={styles.colAct} />
        {live && onRemove ? <View style={styles.colX} /> : null}
      </View>
      {sets.map((s, i) => {
        const plan = planned?.[i];
        const prev = previous?.[i];
        const done = live && !!s.done;
        return (
          <View key={i} style={styles.row}>
            <Text style={[styles.cell, styles.colN, tight && styles.colNTight]}>{i + 1}</Text>
            {showPrev && (
              <Text style={[styles.cell, styles.colPrev, tight && styles.colPrevTight, styles.prev]}>
                {prev && prev.kg !== null && prev.reps !== null ? `${formatKg(prev.kg)}×${prev.reps}` : '—'}
              </Text>
            )}
            <View style={styles.colIn}>
              <TextInput
                style={[styles.input, tight && styles.inputTight, done && styles.inputDone]}
                value={formatKg(s.kg)}
                onChangeText={(t) => cascade(i, 'kg', parseKg(t))}
                placeholder={live ? formatKg(plan?.kg ?? null) : ''}
                placeholderTextColor={colors.textSubtle}
                keyboardType="decimal-pad"
                selectionColor={colors.primaryText}
                selectTextOnFocus
                maxLength={6}
              />
            </View>
            <View style={styles.colIn}>
              <TextInput
                style={[styles.input, tight && styles.inputTight, done && styles.inputDone]}
                value={s.reps === null ? '' : String(s.reps)}
                onChangeText={(t) => {
                  const v = parseInt(t.replace(/\D/g, ''), 10);
                  cascade(i, 'reps', Number.isFinite(v) ? v : null);
                }}
                placeholder={live && plan?.reps != null ? String(plan.reps) : ''}
                placeholderTextColor={colors.textSubtle}
                keyboardType="number-pad"
                selectionColor={colors.primaryText}
                selectTextOnFocus
                maxLength={3}
              />
            </View>
            <View style={styles.colAct}>
              {live ? (
                <Pressable
                  hitSlop={6}
                  onPress={() => {
                    Keyboard.dismiss();
                    if (!s.done) {
                      // Sem nada digitado, vale o planejado.
                      update(i, { done: true, kg: s.kg ?? plan?.kg ?? null, reps: s.reps ?? plan?.reps ?? null });
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                      onDone?.(i);
                    } else {
                      update(i, { done: false });
                    }
                  }}
                  style={[styles.check, s.done && styles.checkOn]}
                >
                  {s.done ? <Ionicons name="checkmark" size={20} color={colors.onPrimary} /> : null}
                </Pressable>
              ) : (
                <Pressable
                  hitSlop={8}
                  onPress={() => onChange(sets.filter((_, j) => j !== i))}
                  disabled={sets.length <= 1}
                >
                  <Ionicons name="close" size={18} color={sets.length <= 1 ? colors.textHint : colors.textSubtle} />
                </Pressable>
              )}
            </View>
            {live && onRemove ? (
              <View style={styles.colX}>
                <Pressable hitSlop={8} onPress={() => onRemove(i)} disabled={sets.length <= 1}>
                  <Ionicons name="close" size={16} color={sets.length <= 1 ? colors.textHint : colors.textSubtle} />
                </Pressable>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = themedStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 46 },
  th: { fontFamily: mono, fontSize: 11, letterSpacing: 2, color: colors.textSubtle, textAlign: 'center' },
  cell: { fontFamily: mono, fontSize: 16, color: colors.text, textAlign: 'center' },
  prev: { color: colors.textSubtle, fontSize: 14 },
  colN: { width: 52 },
  colNTight: { width: 46 },
  colPrev: { flex: 1.2 },
  colPrevTight: { flex: 1 },
  colIn: { flex: 1, alignItems: 'center' },
  colAct: { width: 44, alignItems: 'center' },
  colX: { width: 22, alignItems: 'flex-end' },
  input: {
    width: 72,
    height: 36,
    borderRadius: 8,
    backgroundColor: colors.surfaceAlt,
    color: colors.text,
    fontFamily: mono,
    fontSize: 16,
    textAlign: 'center',
    paddingVertical: 0,
  },
  inputTight: { width: 60 },
  inputDone: { backgroundColor: 'transparent', color: colors.primaryText },
  check: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
}));
