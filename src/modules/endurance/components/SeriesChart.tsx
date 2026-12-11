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
    // Pausas (vão grande no tempo) quebram a linha em vez de ligar os dois lados.
    const gaps = xs.slice(1).map((x, i) => x - xs[i]).sort((a, b) => a - b);
    const maxGap = Math.max(30, 4 * (gaps[Math.floor(gaps.length / 2)] ?? 0));
    const segments: [number, number][][] = [];
    valid.forEach((p, i) => {
      if (i === 0 || p[0] - valid[i - 1][0] > maxGap) segments.push([]);
      segments[segments.length - 1].push(p);
    });
    const toLine = (seg: [number, number][]) =>
      seg.map((p, i) => `${i ? 'L' : 'M'}${px(p[0]).toFixed(1)} ${py(p[1]).toFixed(1)}`).join(' ');
    paths = {
      line: segments.map(toLine).join(' '),
      area: segments
        .filter((seg) => seg.length > 1)
        .map((seg) => `${toLine(seg)} L${px(seg[seg.length - 1][0]).toFixed(1)} ${height} L${px(seg[0][0]).toFixed(1)} ${height} Z`)
        .join(' '),
    };
  }

  return (
    <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {paths && (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={`g-${id}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.primaryGraphic} stopOpacity={0.25} />
              <Stop offset="1" stopColor={colors.primaryGraphic} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path d={paths.area} fill={`url(#g-${id})`} />
          <Path d={paths.line} fill="none" stroke={colors.primaryGraphic} strokeWidth={1.6} strokeLinejoin="round" />
        </Svg>
      )}
    </View>
  );
}
