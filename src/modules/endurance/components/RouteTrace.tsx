import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { colors } from '../../../core/theme';

const PAD = 16;

// Desenho do trajeto (sem mapa de fundo): projeção equirretangular corrigida pela latitude.
export default function RouteTrace({ route, height = 220 }: { route: [number, number][]; height?: number }) {
  const [width, setWidth] = useState(0);
  if (route.length < 2) return null;

  const lat0 = (route.reduce((s, p) => s + p[0], 0) / route.length) * (Math.PI / 180);
  const xy = route.map(([lat, lon]) => [lon * Math.cos(lat0), -lat] as const);
  const xs = xy.map((p) => p[0]);
  const ys = xy.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX || 1e-9;
  const spanY = Math.max(...ys) - minY || 1e-9;

  let points = '';
  let start = [0, 0];
  let end = [0, 0];
  if (width) {
    const scale = Math.min((width - PAD * 2) / spanX, (height - PAD * 2) / spanY);
    const offX = (width - spanX * scale) / 2;
    const offY = (height - spanY * scale) / 2;
    const proj = xy.map(([x, y]) => [offX + (x - minX) * scale, offY + (y - minY) * scale]);
    points = proj.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    start = proj[0];
    end = proj[proj.length - 1];
  }

  return (
    <View style={[styles.box, { height }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <Svg width={width} height={height}>
          <Polyline
            points={points}
            fill="none"
            stroke={colors.primary}
            strokeWidth={3}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <Circle cx={end[0]} cy={end[1]} r={5} fill={colors.background} stroke={colors.primary} strokeWidth={2} />
          <Circle cx={start[0]} cy={start[1]} r={5} fill={colors.primary} />
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.surface, borderRadius: 12, marginBottom: 20, overflow: 'hidden' },
});
