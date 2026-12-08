import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { colors } from '../../../core/theme';

type Props = {
  id: string;
  /** Pares [x, y]; y null = sem dado naquele ponto. */
  points: [number, number | null][];
  height?: number;
};

// Linha verde com preenchimento em degradê; escala Y pelos próprios valores.
export default function SeriesChart({ id, points, height = 70 }: Props) {
  const [width, setWidth] = useState(0);
  const valid = points.filter((p): p is [number, number] => p[1] !== null);
  let paths: { line: string; area: string } | null = null;

  if (width > 0 && valid.length > 1) {
    const xs = valid.map((p) => p[0]);
    const ys = valid.map((p) => p[1]);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const lo = Math.min(...ys);
    const hi = Math.max(...ys);
    const pad = (hi - lo) * 0.1 || 1;
    const px = (x: number) => ((x - x0) / (x1 - x0 || 1)) * width;
    const py = (y: number) => height - ((y - (lo - pad)) / (hi + pad - (lo - pad))) * height;
    const line = valid.map((p, i) => `${i ? 'L' : 'M'}${px(p[0]).toFixed(1)} ${py(p[1]).toFixed(1)}`).join(' ');
    paths = { line, area: `${line} L${px(x1).toFixed(1)} ${height} L${px(x0).toFixed(1)} ${height} Z` };
  }

  return (
    <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {paths && (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={`g-${id}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.primary} stopOpacity={0.25} />
              <Stop offset="1" stopColor={colors.primary} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path d={paths.area} fill={`url(#g-${id})`} />
          <Path d={paths.line} fill="none" stroke={colors.primary} strokeWidth={1.6} strokeLinejoin="round" />
        </Svg>
      )}
    </View>
  );
}
