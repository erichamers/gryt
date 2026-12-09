import { StyleSheet, View } from 'react-native';
import Body, { type ExtendedBodyPart } from 'react-native-body-highlighter';
import type { Muscle } from '../domain/types';

// Corpo de frente e de costas com os músculos trabalhados: quanto mais séries, mais forte o verde.
const SHADES = ['#16521F', '#22A23A', '#3DFF5C'];
const MUTED: ExtendedBodyPart[] = (['head', 'hands', 'feet', 'ankles', 'knees', 'neck'] as const).map((slug) => ({
  slug,
  styles: { fill: '#1a1a1a' },
}));

function level(sets: number): number {
  if (sets >= 6) return 3;
  if (sets >= 3) return 2;
  return 1;
}

export default function BodyHeatmap({ work, height = 300 }: { work: Map<Muscle, number>; height?: number }) {
  const data: ExtendedBodyPart[] = [...MUTED];
  work.forEach((sets, slug) => {
    if (sets > 0) data.push({ slug, intensity: level(sets) });
  });
  const scale = height / 400;
  return (
    <View style={styles.row}>
      {(['front', 'back'] as const).map((side) => (
        <Body
          key={side}
          side={side}
          data={data}
          colors={SHADES}
          scale={scale}
          border="none"
          defaultFill="#262626"
          hiddenParts={['hair']}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', justifyContent: 'center', gap: 4 } });
