import { Text } from 'react-native';
import { colors } from '../theme';

// Wordmark "GRYT" em Bebas Neue com o Y verde, conforme a marca.
// A fonte é carregada no App.tsx (useFonts). `size` é o tamanho da fonte; o padrão casa com os títulos das abas.
export function Logo({ size = 36 }: { size?: number }) {
  const fontSize = size;
  return (
    <Text
      style={{
        fontFamily: 'BebasNeue_400Regular',
        fontSize,
        lineHeight: fontSize * 1.05,
        letterSpacing: fontSize * 0.02,
        color: colors.text,
      }}
      accessibilityRole="header"
      accessibilityLabel="Gryt"
    >
      GR<Text style={{ color: colors.primaryText }}>Y</Text>T
    </Text>
  );
}
