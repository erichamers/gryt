import { Text } from 'react-native';
import { colors } from '../theme';

// Wordmark "GRYT" em Bebas Neue com o Y verde, conforme a marca.
// A fonte é carregada no App.tsx (useFonts). `width` dá a largura aproximada do wordmark.
export function Logo({ width = 160 }: { width?: number }) {
  const fontSize = width / 1.6;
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
      GR<Text style={{ color: colors.primary }}>Y</Text>T
    </Text>
  );
}
