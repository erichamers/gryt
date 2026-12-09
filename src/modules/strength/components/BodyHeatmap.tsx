import { StyleSheet, View } from 'react-native';
import Body, { type ExtendedBodyPart } from 'react-native-body-highlighter';
import type { Muscle } from '../domain/types';

// Corpo de frente e de costas com os músculos trabalhados: quanto mais séries, mais forte o verde.
const SHADES = ['#16521F', '#22A23A', '#3DFF5C'];
// Tudo que não foi treinado (cabeça, mãos, pés etc.) fica no mesmo cinza.
const BASE = '#262626';

function level(sets: number): number {
  if (sets >= 6) return 3;
  if (sets >= 3) return 2;
  return 1;
}

export default function BodyHeatmap({ work, height = 300 }: { work: Map<Muscle, number>; height?: number }) {
  const data: ExtendedBodyPart[] = [];
  work.forEach((sets, slug) => {
    if (sets > 0) data.push({ slug, intensity: level(sets) });
  });
  const scale = height / 400;
  return (
    <View style={styles.row}>
      {(['front', 'back'] as const).map((side) => (
        <Body key={side} side={side} data={data} colors={SHADES} scale={scale} border="none" defaultFill={BASE} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', justifyContent: 'center', gap: 4 } });
