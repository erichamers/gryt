import { StyleSheet, Text, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { colors } from '../../../core/theme';

type Props = { seconds: number; onChange: (seconds: number) => void };

const HOURS = Array.from({ length: 6 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const SECONDS = Array.from({ length: 12 }, (_, i) => i * 5);

// Rodinhas nativas do iOS (UIPickerView) para a duração: horas, minutos e segundos de 5 em 5.
export default function DurationWheel({ seconds, onChange }: Props) {
  const total = Math.round(seconds / 5) * 5;
  const h = Math.min(5, Math.floor(total / 3600));
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const set = (nh: number, nm: number, ns: number) => onChange(nh * 3600 + nm * 60 + ns);

  return (
    <View style={styles.box}>
      <Column value={h} values={HOURS} unit="h" format={String} onChange={(v) => set(v, m, s)} />
      <Column value={m} values={MINUTES} unit="min" format={String} onChange={(v) => set(h, v, s)} />
      <Column value={s} values={SECONDS} unit="s" format={(v) => String(v).padStart(2, '0')} onChange={(v) => set(h, m, v)} />
    </View>
  );
}

function Column(props: {
  value: number;
  values: number[];
  unit: string;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <View style={styles.col}>
      <Picker
        style={styles.picker}
        itemStyle={styles.item}
        selectedValue={props.value}
        onValueChange={(v) => props.onChange(Number(v))}
        dropdownIconColor={colors.textMuted}
      >
        {props.values.map((v) => (
          <Picker.Item key={v} label={props.format(v)} value={v} color={colors.text} />
        ))}
      </Picker>
      <Text style={styles.unit}>{props.unit}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', marginTop: 4 },
  col: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  picker: { flex: 1 },
  item: { fontFamily: 'DMMono_400Regular', fontSize: 22, color: colors.text, height: 150 },
  unit: { fontFamily: 'DMMono_400Regular', fontSize: 13, color: colors.textSubtle, marginRight: 10 },
});
