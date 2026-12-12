import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { colors } from '../../../core/theme';
import { projectRoute, toSvgPoints } from '../domain/route';
import { themedStyles } from '../../../core/theme/themedStyles';

const PAD = 16;

// Desenho do trajeto (sem mapa de fundo).
export default function RouteTrace({ route, height = 220 }: { route: [number, number][]; height?: number }) {
  const [width, setWidth] = useState(0);
  if (route.length < 2) return null;
  const proj = projectRoute(route, width, height, PAD);

  return (
    <View style={[styles.box, { height }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {proj && (
        <Svg width={width} height={height}>
          <Polyline
            points={toSvgPoints(proj.points)}
            fill="none"
            stroke={colors.primaryGraphic}
            strokeWidth={3}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <Circle
            cx={proj.end[0]}
            cy={proj.end[1]}
            r={5}
            fill={colors.background}
            stroke={colors.primaryGraphic}
            strokeWidth={2}
          />
          <Circle cx={proj.start[0]} cy={proj.start[1]} r={5} fill={colors.primaryGraphic} />
        </Svg>
      )}
    </View>
  );
}

const styles = themedStyles(() => ({
  box: { backgroundColor: colors.surface, borderRadius: 12, marginBottom: 20, overflow: 'hidden' },
}));
