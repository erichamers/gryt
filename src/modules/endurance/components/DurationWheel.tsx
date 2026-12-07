import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../../../core/theme';

type Props = { visible: boolean; seconds: number; onChange: (seconds: number) => void; onClose: () => void };

const HOURS = Array.from({ length: 6 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const SECONDS = Array.from({ length: 12 }, (_, i) => i * 5);

// Seletor de duração que sobe da parte de baixo da tela, como o teclado do sistema,
// com as rodinhas nativas do iOS (UIPickerView): horas, minutos e segundos de 5 em 5.
export default function DurationWheel({ visible, seconds, onChange, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const total = Math.round(seconds / 5) * 5;
  const h = Math.min(5, Math.floor(total / 3600));
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const set = (nh: number, nm: number, ns: number) => onChange(nh * 3600 + nm * 60 + ns);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.fill} onPress={onClose} />
      <View style={[styles.panel, { paddingBottom: insets.bottom }]}>
        <View style={styles.toolbar}>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={styles.ok}>OK</Text>
          </Pressable>
        </View>
        <View style={styles.row}>
          <Column value={h} values={HOURS} unit="h" format={String} onChange={(v) => set(v, m, s)} />
          <Column value={m} values={MINUTES} unit="min" format={String} onChange={(v) => set(h, v, s)} />
          <Column value={s} values={SECONDS} unit="s" format={(v) => String(v).padStart(2, '0')} onChange={(v) => set(h, m, v)} />
        </View>
      </View>
    </Modal>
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
  fill: { flex: 1 },
  // Mesmo cinza do teclado escuro do iOS.
  panel: { backgroundColor: '#1C1C1E', borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#3A3A3C' },
  toolbar: {
    height: 44,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#3A3A3C',
  },
  ok: { fontFamily: 'DMSans_500Medium', fontSize: 17, color: colors.primary },
  row: { flexDirection: 'row', paddingHorizontal: 8 },
  col: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  picker: { flex: 1 },
  item: { fontSize: 22, color: colors.text, height: 216 },
  unit: { fontSize: 15, color: colors.textMuted, marginRight: 8 },
});
