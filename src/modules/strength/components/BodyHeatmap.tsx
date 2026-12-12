import { View } from 'react-native';
import Body, { type ExtendedBodyPart } from 'react-native-body-highlighter';
import type { Muscle } from '../domain/types';
import { isLight } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';

// Corpo de frente e de costas com os músculos trabalhados: quanto mais séries, mais forte o verde.
const shades = () => isLight() ? ['#B9F5C4', '#3DFF5C', '#1A9E3A'] : ['#16521F', '#22A23A', '#3DFF5C'];
// Tudo que não foi treinado (cabeça, mãos, pés etc.) fica no mesmo cinza.
const base = () => isLight() ? '#D6D6D6' : '#3f3f3f';
// A biblioteca traz cor própria em algumas partes (rosto, cabelo); pintamos todas explicitamente.
const ALL_PARTS = [
  'abs',
  'adductors',
  'ankles',
  'biceps',
  'calves',
  'chest',
  'deltoids',
  'feet',
  'forearm',
  'gluteal',
  'hair',
  'hamstring',
  'hands',
  'head',
  'knees',
  'lower-back',
  'neck',
  'obliques',
  'quadriceps',
  'tibialis',
  'trapezius',
  'triceps',
  'upper-back',
] as const;

function level(sets: number): number {
  if (sets >= 6) return 3;
  if (sets >= 3) return 2;
  return 1;
}

export default function BodyHeatmap({ work, height = 300 }: { work: Map<Muscle, number>; height?: number }) {
  const data: ExtendedBodyPart[] = ALL_PARTS.map((slug) => {
    const sets = work.get(slug as Muscle) ?? 0;
    return sets > 0 ? { slug, intensity: level(sets) } : { slug, styles: { fill: base() } };
  });
  const scale = height / 400;
  return (
    <View style={styles.row}>
      {(['front', 'back'] as const).map((side) => (
        <Body key={side} side={side} data={data} colors={shades()} scale={scale} border="none" defaultFill={base()} />
      ))}
    </View>
  );
}

const styles = themedStyles(() => ({ row: { flexDirection: 'row', justifyContent: 'center', gap: 4 } }));
