import { Text, View } from 'react-native';
import { darkColors as colors } from '../../../core/theme';
import { DISPLAY, Label, MONO, StatRow, Value, Wordmark, shadow, type Stat } from '../../../core/share/ShareParts';
import BodyHeatmap from '../components/BodyHeatmap';
import { exerciseById } from '../domain/catalog';
import { formatClock, formatKg, muscleWork, volumeKg } from '../domain/stats';
import type { SetEntry, StrengthSession } from '../domain/types';

// Artes de compartilhamento de um treino de força, no mesmo estilo da corrida (core/share).
// Corpo: quadro escuro meio transparente com números e bonecos. Dados e Exercícios: só texto sobre a foto.

export type StrengthShareLayout = 'body' | 'stats' | 'exercises';
export const STRENGTH_SHARE_LAYOUTS: StrengthShareLayout[] = ['body', 'stats', 'exercises'];

type Props = { session: StrengthSession; records: Set<string>; layout: StrengthShareLayout; width: number };

const fmtThousands = (n: number) => Math.round(n).toLocaleString('pt-BR');

function seconds(s: StrengthSession): number {
  return s.startedAt && s.endedAt ? (Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 1000 : 0;
}
const timeStat = (s: StrengthSession): Stat => ({ label: 'TEMPO', value: formatClock(seconds(s)) });
const volumeStat = (s: StrengthSession): Stat => ({
  label: 'VOLUME',
  value: fmtThousands(volumeKg(s.exercises)),
  unit: 'KG',
});
const setsStat = (s: StrengthSession): Stat => ({
  label: 'SÉRIES',
  value: String(s.exercises.reduce((n, e) => n + e.sets.length, 0)),
});

/** Série mais pesada (desempate: mais reps). */
function topSet(sets: SetEntry[]): SetEntry | null {
  let best: SetEntry | null = null;
  for (const x of sets) {
    if (!best || (x.kg ?? 0) > (best.kg ?? 0) || ((x.kg ?? 0) === (best.kg ?? 0) && (x.reps ?? 0) > (best.reps ?? 0)))
      best = x;
  }
  return best;
}

/** Altura / largura do layout mais alto (para a grade da tela de compartilhar). */
export function strengthShareRatio(s: StrengthSession): number {
  return Math.max(1.3, (190 + 34 * s.exercises.length) / 360);
}

export default function StrengthShareCard({ session: s, records, layout, width }: Props) {
  const u = width / 360;
  if (layout === 'body') {
    return (
      <View style={{ width, padding: 12 * u }}>
        <View
          style={{
            backgroundColor: 'rgba(0,0,0,0.45)',
            borderRadius: 24 * u,
            paddingVertical: 20 * u,
            paddingHorizontal: 16 * u,
            alignItems: 'center',
          }}
        >
          <Wordmark u={u} />
          <View style={{ height: 12 * u }} />
          <StatRow stats={[timeStat(s), volumeStat(s), setsStat(s)]} u={u} />
          <View style={{ marginTop: 18 * u }}>
            <BodyHeatmap work={muscleWork(s.exercises)} height={250 * u} />
          </View>
        </View>
      </View>
    );
  }
  if (layout === 'stats') {
    const stats = [timeStat(s), volumeStat(s), setsStat(s), { label: 'EXERCÍCIOS', value: String(s.exercises.length) }];
    return (
      <View style={{ width, paddingVertical: 20 * u, alignItems: 'center' }}>
        <Wordmark u={u} />
        <View style={{ height: 12 * u }} />
        {stats.map((st) => (
          <View key={st.label} style={{ alignItems: 'center', marginBottom: 10 * u }}>
            <Label text={st.label} u={u} size={12} />
            <Value stat={st} u={u} size={58} />
          </View>
        ))}
      </View>
    );
  }
  const sh = shadow(u);
  const setsW = 66 * u;
  const kgW = 64 * u;
  const anyRecord = s.exercises.some((e) => records.has(e.exerciseId));
  return (
    <View style={{ width, paddingVertical: 20 * u, paddingHorizontal: 24 * u, alignItems: 'center' }}>
      <Wordmark u={u} />
      <View style={{ height: 14 * u }} />
      <StatRow stats={[timeStat(s), volumeStat(s), setsStat(s)]} u={u} />
      <View style={{ alignSelf: 'stretch', flexDirection: 'row', marginTop: 18 * u, marginBottom: 4 * u }}>
        <View style={{ flex: 1 }}>
          <Label text="EXERCÍCIO" u={u} />
        </View>
        <View style={{ width: setsW }}>
          <Label text="SÉRIES" u={u} />
        </View>
        <View style={{ width: kgW, alignItems: 'flex-end' }}>
          <Label text="CARGA" u={u} />
        </View>
      </View>
      {s.exercises.map((e) => {
        const top = topSet(e.sets);
        const color = records.has(e.exerciseId) ? colors.highlight : colors.text;
        return (
          <View
            key={e.key}
            style={{ alignSelf: 'stretch', flexDirection: 'row', alignItems: 'baseline', height: 34 * u }}
          >
            <Text style={[sh, { flex: 1, marginRight: 10 * u, fontFamily: 'DMSans_400Regular', fontSize: 15 * u, color }]} numberOfLines={1}>
              {exerciseById(e.exerciseId).name}
            </Text>
            <Text style={[sh, { width: setsW, fontFamily: MONO, fontSize: 14 * u, color }]} numberOfLines={1}>
              {e.sets.length}×{top?.reps ?? '—'}
            </Text>
            <Text
              style={[sh, { width: kgW, textAlign: 'right', fontFamily: DISPLAY, fontSize: 25 * u, color }]}
              numberOfLines={1}
            >
              {top?.kg ? formatKg(top.kg) : '—'}
              {top?.kg ? <Text style={{ fontSize: 12 * u }}> KG</Text> : null}
            </Text>
          </View>
        );
      })}
      {anyRecord ? (
        <View style={{ alignSelf: 'stretch', marginTop: 4 * u }}>
          <Text
            style={[
              shadow(u, true),
              { fontFamily: 'DMMono_500Medium', fontSize: 10 * u, letterSpacing: 2.5 * u, color: colors.highlight },
            ]}
          >
            RECORDE
          </Text>
        </View>
      ) : null}
    </View>
  );
}
