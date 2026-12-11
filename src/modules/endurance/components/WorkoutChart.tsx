import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { colors } from '../../../core/theme';
import { chartBars, type Context, type WorkoutBlock } from '../domain/workout';

type Props = { steps: WorkoutBlock[]; ctx: Context; height: number };

const GAP = 2;

// Perfil do treino: uma barra por etapa, largura pelo tempo e altura pela intensidade.
export default function WorkoutChart({ steps, ctx, height }: Props) {
  // Largura medida: flex em linhas no RN já rendeu barras desiguais.
  const [width, setWidth] = useState(0);
  const bars = useMemo(() => chartBars(steps, ctx), [steps, ctx]);
  const total = bars.reduce((s, b) => s + b.weight, 0);
  const usable = width - GAP * Math.max(0, bars.length - 1);

  return (
    <View
      style={{ height, flexDirection: 'row', alignItems: 'flex-end' }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {width > 0 &&
        total > 0 &&
        bars.map((b, i) => (
          <View
            key={i}
            style={{
              width: Math.max(1, (b.weight / total) * usable),
              height: Math.max(3, b.height * height),
              marginRight: i === bars.length - 1 ? 0 : GAP,
              backgroundColor: colors.primaryGraphic,
              opacity: 0.35 + 0.65 * b.height,
              borderTopLeftRadius: 2,
              borderTopRightRadius: 2,
            }}
          />
        ))}
    </View>
  );
}
