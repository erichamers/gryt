import { Text, View } from 'react-native';
import { darkColors as colors } from '../theme';

// Peças das artes de compartilhamento (corrida e força): tudo desenhado numa largura de referência de 360
// e escalado por `u`. Fundo transparente, rótulos verdes, números brancos e sombra para destacar sobre a foto.

export type Stat = { label: string; value: string; unit?: string };

export const DISPLAY = 'BebasNeue_400Regular';
export const MONO = 'DMMono_400Regular';

/** Sombra de texto proporcional à escala. */
export const shadow = (u: number, strong = false) => ({
  textShadowColor: strong ? 'rgba(0,0,0,0.9)' : 'rgba(0,0,0,0.65)',
  textShadowOffset: { width: 0, height: 1 * u },
  textShadowRadius: (strong ? 3 : 4) * u,
});

export function Label({ text, u, size = 11 }: { text: string; u: number; size?: number }) {
  return (
    <Text
      style={[
        shadow(u, true),
        { fontFamily: 'DMMono_500Medium', fontSize: size * u, letterSpacing: 2.5 * u, color: colors.primaryText },
      ]}
    >
      {text}
    </Text>
  );
}

export function Value({ stat, u, size }: { stat: Stat; u: number; size: number }) {
  return (
    <Text
      style={[shadow(u), { fontFamily: DISPLAY, fontSize: size * u, lineHeight: size * 1.05 * u, color: colors.text }]}
      numberOfLines={1}
    >
      {stat.value}
      {stat.unit && stat.value !== '—' ? <Text style={{ fontSize: size * 0.42 * u }}>{` ${stat.unit}`}</Text> : null}
    </Text>
  );
}

export function StatRow({ stats, u }: { stats: Stat[]; u: number }) {
  return (
    <View style={{ flexDirection: 'row', alignSelf: 'stretch' }}>
      {stats.map((s) => (
        <View key={s.label} style={{ flex: 1, alignItems: 'center' }}>
          <Label text={s.label} u={u} />
          <Value stat={s} u={u} size={32} />
        </View>
      ))}
    </View>
  );
}

export function Wordmark({ u, size = 34 }: { u: number; size?: number }) {
  const fs = size * u;
  return (
    <Text
      style={[
        shadow(u),
        { fontFamily: DISPLAY, fontSize: fs, lineHeight: fs * 1.05, letterSpacing: fs * 0.02, color: colors.text },
      ]}
    >
      GR<Text style={{ color: colors.primaryText }}>Y</Text>T
    </Text>
  );
}
