import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { colors } from '../../../core/theme';
import type { LongestRun } from '../domain/plans';

type Props = { points: LongestRun[]; height: number };

const PAD_X = 18;
const TOP = 28; // espaço para o valor em cima do ponto mais alto
const BOTTOM = 24; // eixo e S1, S2...

// Linha com pontos: a corrida mais longa de cada semana do plano, valor em cima e semana embaixo.
// O último ponto (o teste) é maior e com o valor em branco.
export default function PlanLineChart({ points, height }: Props) {
  const [width, setWidth] = useState(0);
  const max = Math.max(...points.map((p) => p.value), 1);
  const n = points.length;
  const xs = points.map((_, i) => PAD_X + (n > 1 ? (i * (width - 2 * PAD_X)) / (n - 1) : 0));
  const ys = points.map((p) => TOP + (1 - p.value / max) * (height - TOP - BOTTOM));
  return (
    <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <Svg width={width} height={height}>
          <Line x1={PAD_X} y1={height - BOTTOM} x2={width - PAD_X} y2={height - BOTTOM} stroke={colors.border} strokeWidth={1} />
          <Polyline
            points={xs.map((x, i) => `${x},${ys[i]}`).join(' ')}
            fill="none"
            stroke={colors.primaryGraphic}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          {points.map((p, i) => {
            const last = i === n - 1;
            return (
              <G key={i}>
                <Circle cx={xs[i]} cy={ys[i]} r={last ? 5 : 3.5} fill={colors.primaryGraphic} />
                <SvgText
                  x={xs[i]}
                  y={ys[i] - 10}
                  fill={last ? colors.text : colors.textMuted}
                  fontFamily="DMMono_400Regular"
                  fontSize={11}
                  textAnchor="middle"
                >
                  {p.label}
                </SvgText>
                <SvgText x={xs[i]} y={height - 6} fill={colors.textSubtle} fontFamily="DMMono_400Regular" fontSize={10} textAnchor="middle">
                  {`S${i + 1}`}
                </SvgText>
              </G>
            );
          })}
        </Svg>
      )}
    </View>
  );
}
