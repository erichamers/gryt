import { useState } from 'react';
import { View } from 'react-native';
import { colors } from '../../../core/theme';

type Props = { values: number[]; height: number; gap?: number };

// Barras do volume semanal de um plano pronto (uma por semana).
export default function PlanBars({ values, height, gap = 3 }: Props) {
  const [width, setWidth] = useState(0);
  const max = Math.max(...values, 1);
  const bar = width ? (width - gap * (values.length - 1)) / values.length : 0;
  return (
    <View style={{ height, flexDirection: 'row', alignItems: 'flex-end' }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {bar > 0 &&
        values.map((v, i) => (
          <View
            key={i}
            style={{
              width: bar,
              height: Math.max(3, (v / max) * height),
              marginRight: i === values.length - 1 ? 0 : gap,
              backgroundColor: colors.primaryGraphic,
              borderTopLeftRadius: 2,
              borderTopRightRadius: 2,
            }}
          />
        ))}
    </View>
  );
}
