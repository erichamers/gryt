import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, isLight } from '../theme';
import { themedStyles } from '../theme/themedStyles';

// Painel que sobe da parte de baixo da tela, como o teclado do sistema, com rodinhas nativas
// do iOS (UIPickerView). Usado no tempo da etapa e no número de repetições.
export function WheelPanel({
  visible,
  onClose,
  children,
  destructive,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Ação de apagar o item aberto, em texto vermelho à esquerda (ex.: "Excluir repetição"). */
  destructive?: { label: string; onPress: () => void };
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.fill} onPress={onClose} />
      <View style={[styles.panel, { paddingBottom: insets.bottom }]}>
        <View style={[styles.toolbar, destructive && { justifyContent: 'space-between' }]}>
          {destructive ? (
            <Pressable onPress={destructive.onPress} hitSlop={12}>
              <Text style={styles.destructive}>{destructive.label}</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={styles.ok}>OK</Text>
          </Pressable>
        </View>
        <View style={styles.row}>{children}</View>
      </View>
    </Modal>
  );
}

export function WheelColumn(props: {
  value: number;
  values: number[];
  unit: string;
  format?: (v: number) => string;
  onChange: (v: number) => void;
  /** Coluna mais larga que as outras (ex.: dia com dia da semana). */
  wide?: boolean;
}) {
  const format = props.format ?? String;
  return (
    <View style={[styles.col, props.wide && styles.colWide]}>
      <Picker
        style={styles.picker}
        itemStyle={styles.item}
        selectedValue={props.value}
        onValueChange={(v) => props.onChange(Number(v))}
        dropdownIconColor={colors.textMuted}
      >
        {props.values.map((v) => (
          <Picker.Item key={v} label={format(v)} value={v} color={colors.text} />
        ))}
      </Picker>
      <Text style={styles.unit}>{props.unit}</Text>
    </View>
  );
}

const styles = themedStyles(() => ({
  fill: { flex: 1 },
  // Mesmo cinza do teclado do iOS (escuro ou claro, conforme o tema).
  panel: { backgroundColor: isLight() ? '#D1D3D9' : '#1C1C1E', borderTopWidth: StyleSheet.hairlineWidth, borderColor: isLight() ? '#B5B5B5' : '#3A3A3C' },
  toolbar: {
    height: 44,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: isLight() ? '#B5B5B5' : '#3A3A3C',
  },
  ok: { fontFamily: 'DMSans_500Medium', fontSize: 17, color: colors.primaryText },
  destructive: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.danger },
  row: { flexDirection: 'row', justifyContent: 'center', paddingHorizontal: 8 },
  col: { flex: 1, maxWidth: 200, flexDirection: 'row', alignItems: 'center' },
  colWide: { flex: 1.6, maxWidth: 200 },
  picker: { flex: 1 },
  item: { fontSize: 22, color: colors.text, height: 216 },
  unit: { fontSize: 15, color: colors.textMuted, marginRight: 8 },
}));
