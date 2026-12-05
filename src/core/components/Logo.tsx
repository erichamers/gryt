import Svg, { Text as SvgText, TSpan } from 'react-native-svg';
import { colors } from '../theme';

// Logo "GRYT" com o Y na cor primária. `width` controla o tamanho (proporção 320x90).
export function Logo({ width = 160 }: { width?: number }) {
  return (
    <Svg width={width} height={(width * 90) / 320} viewBox="0 0 320 90">
      <SvgText
        x="0"
        y="80"
        fontFamily="Arial Black, Helvetica Neue, Arial, sans-serif"
        fontSize="96"
        fontWeight="900"
        letterSpacing="-3"
        fill={colors.text}
      >
        {'GR'}
        <TSpan fill={colors.primary}>Y</TSpan>
        {'T'}
      </SvgText>
    </Svg>
  );
}
