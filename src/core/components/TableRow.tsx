import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '../theme';
import { themedStyles } from '../theme/themedStyles';

type Props = {
  /** Posição da linha (0 = primeira). A primeira linha e as alternadas a partir dela ganham o fundo cinza. */
  index: number;
  /** Padding horizontal do card onde a tabela está: a faixa vai de borda a borda do card. */
  bleed?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

// Linha de tabela longa com fundo alternado (zebra) para facilitar a leitura.
export default function TableRow({ index, bleed = 0, style, children }: Props) {
  return (
    <View
      style={[
        styles.row,
        { marginHorizontal: -bleed, paddingHorizontal: bleed },
        index % 2 === 0 && styles.alt,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = themedStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center' },
  alt: { backgroundColor: colors.surfaceAlt },
}));
