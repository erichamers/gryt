import { forwardRef } from 'react';
import { Text, View } from 'react-native';
import Svg, { G, Polyline as SvgPolyline } from 'react-native-svg';
import { colors } from '../../../core/theme';
import type { ActivityDetail, Lap } from '../data/activities';
import { formatDuration, formatInt, formatKm, formatPaceFromSpeed } from '../domain/format';
import { projectRoute, toSvgPoints } from '../domain/route';

// Artes de compartilhamento de uma corrida. Tudo é desenhado numa largura de referência de 360
// e escalado por `u`, para a prévia e a imagem final terem a mesma proporção.
// Todos têm fundo transparente, para virar adesivo no Stories: rótulos verdes, números brancos e sombra
// em tudo para destacar sobre a foto.

export type ShareLayout = 'route' | 'stats' | 'laps';

const SHARE_LAYOUTS: ShareLayout[] = ['route', 'stats', 'laps'];

/** Layouts que fazem sentido para a corrida (sem GPS não há trajeto; sem laps não há gráfico). */
export function availableLayouts(a: ActivityDetail): ShareLayout[] {
  return SHARE_LAYOUTS.filter((k) => {
    if (k === 'route') return a.route.length >= 2;
    if (k === 'laps') return shareLaps(a).length >= 2;
    return true;
  });
}

type Props = { activity: ActivityDetail; layout: ShareLayout; width: number };
type Stat = { label: string; value: string; unit?: string };

const DISPLAY = 'BebasNeue_400Regular';
const MONO = 'DMMono_400Regular';

function distanceStat(a: ActivityDetail): Stat {
  return { label: 'DISTÂNCIA', value: formatKm(a.distanceM), unit: 'KM' };
}
function paceStat(a: ActivityDetail): Stat {
  return { label: 'PACE', value: formatPaceFromSpeed(a.avgSpeedMps), unit: '/KM' };
}
function timeStat(a: ActivityDetail): Stat {
  return { label: 'TEMPO', value: formatDuration(a.durationS) };
}
function hrStat(a: ActivityDetail): Stat {
  return { label: 'FC MÉDIA', value: formatInt(a.avgHr), unit: 'BPM' };
}
const present = (s: Stat) => s.value !== '—';

/** Laps com distância e tempo válidos (descarta o fiapo final de poucos metros). */
function shareLaps(a: ActivityDetail): (Lap & { speed: number })[] {
  return a.laps
    .filter((l) => (l.distance_m ?? 0) >= 100 && (l.duration_s ?? 0) > 0)
    .map((l) => ({ ...l, speed: (l.distance_m as number) / (l.duration_s as number) }));
}

const ShareCard = forwardRef<View, Props>(function ShareCard({ activity, layout, width }, ref) {
  const u = width / 360;
  const p = { a: activity, u, width };
  if (layout === 'route') return <RouteLayout ref={ref} {...p} />;
  if (layout === 'laps') return <LapsLayout ref={ref} {...p} />;
  return <StatsLayout ref={ref} {...p} />;
});

export default ShareCard;

type LayoutProps = { a: ActivityDetail; u: number; width: number };

/** Sombra de texto proporcional à escala. */
const shadow = (u: number, strong = false) => ({
  textShadowColor: strong ? 'rgba(0,0,0,0.9)' : 'rgba(0,0,0,0.65)',
  textShadowOffset: { width: 0, height: 1 * u },
  textShadowRadius: (strong ? 3 : 4) * u,
});

// ---------- Trajeto: GRYT, três números e o desenho ----------

const RouteLayout = forwardRef<View, LayoutProps>(function RouteLayout({ a, u, width }, ref) {
  return (
    <View
      ref={ref}
      collapsable={false}
      style={{ width, paddingVertical: 20 * u, paddingHorizontal: 24 * u, alignItems: 'center' }}
    >
      <Wordmark u={u} />
      <View style={{ height: 14 * u }} />
      <StatRow stats={[distanceStat(a), paceStat(a), timeStat(a)]} u={u} />
      <View style={{ marginTop: 16 * u }}>
        <RoutePath route={a.route} width={width - 48 * u} height={220 * u} pad={8 * u} stroke={5 * u} u={u} />
      </View>
    </View>
  );
});

// ---------- Dados: números empilhados ----------

const StatsLayout = forwardRef<View, LayoutProps>(function StatsLayout({ a, u, width }, ref) {
  const stats = [distanceStat(a), paceStat(a), timeStat(a), hrStat(a)].filter(present);
  return (
    <View ref={ref} collapsable={false} style={{ width, paddingVertical: 20 * u, alignItems: 'center' }}>
      <Wordmark u={u} />
      <View style={{ height: 12 * u }} />
      {stats.map((s) => (
        <View key={s.label} style={{ alignItems: 'center', marginBottom: 10 * u }}>
          <Label text={s.label} u={u} size={12} />
          <Value stat={s} u={u} size={58} />
        </View>
      ))}
    </View>
  );
});

// ---------- Laps: pace por lap em barras horizontais ----------

const LapsLayout = forwardRef<View, LayoutProps>(function LapsLayout({ a, u, width }, ref) {
  const laps = shareLaps(a);
  const speeds = laps.map((l) => l.speed);
  const max = Math.max(...speeds);
  const min = Math.min(...speeds);
  const best = speeds.indexOf(max);
  const inner = width - 48 * u;
  const numW = 36 * u;
  const paceW = 46 * u;
  const barMax = inner - numW - paceW;
  // Até ~24 laps cabem no tamanho cheio; acima disso as linhas afinam.
  const rowH = Math.min(13.5, 324 / laps.length) * u;
  const fs = Math.min(11, rowH / u - 2.5) * u;
  const len = (s: number) => barMax * (max > min ? 0.25 + 0.75 * ((s - min) / (max - min)) : 1);
  const avg = a.avgSpeedMps;
  const avgX = avg ? numW + paceW + len(Math.min(max, Math.max(min, avg))) : null;
  const sh = shadow(u);

  return (
    <View
      ref={ref}
      collapsable={false}
      style={{ width, paddingVertical: 20 * u, paddingHorizontal: 24 * u, alignItems: 'center' }}
    >
      <Wordmark u={u} />
      <View style={{ height: 14 * u }} />
      <StatRow stats={[distanceStat(a), paceStat(a), timeStat(a)]} u={u} />
      <View style={{ alignSelf: 'stretch', flexDirection: 'row', marginTop: 16 * u, marginBottom: 4 * u }}>
        <View style={{ width: numW }}>
          <Label text="KM" u={u} />
        </View>
        <View style={{ flex: 1 }}>
          <Label text="PACE" u={u} />
        </View>
        {avgX !== null && <Label text={`┆ MÉDIA ${formatPaceFromSpeed(avg)}`} u={u} />}
      </View>
      <View style={{ alignSelf: 'stretch' }}>
        {laps.map((l, i) => {
          const on = i === best;
          const d = l.distance_m as number;
          return (
            <View key={l.index ?? i} style={{ flexDirection: 'row', alignItems: 'center', height: rowH }}>
              <Text
                style={[sh, { width: numW, fontFamily: MONO, fontSize: fs * 0.92, color: colors.text }]}
                numberOfLines={1}
              >
                {d < 950 ? formatKm(d) : String(i + 1)}
              </Text>
              <Text style={[sh, { width: paceW, fontFamily: MONO, fontSize: fs, color: colors.text }]}>
                {formatPaceFromSpeed(l.speed)}
              </Text>
              <View
                style={{
                  width: len(l.speed),
                  height: rowH - 4 * u,
                  borderRadius: 2 * u,
                  backgroundColor: on ? colors.highlight : colors.primary,
                  shadowColor: '#000',
                  shadowOpacity: 0.45,
                  shadowRadius: 3 * u,
                  shadowOffset: { width: 0, height: 1 * u },
                }}
              />
            </View>
          );
        })}
        {avgX !== null && (
          <View
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: avgX,
              borderLeftWidth: Math.max(1, u),
              borderStyle: 'dashed',
              borderColor: 'rgba(255,255,255,0.85)',
            }}
          />
        )}
      </View>
    </View>
  );
});

// ---------- Peças ----------

function Label({ text, u, size = 11 }: { text: string; u: number; size?: number }) {
  return (
    <Text
      style={[
        shadow(u, true),
        { fontFamily: 'DMMono_500Medium', fontSize: size * u, letterSpacing: 2.5 * u, color: colors.primary },
      ]}
    >
      {text}
    </Text>
  );
}

function Value({ stat, u, size }: { stat: Stat; u: number; size: number }) {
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

function StatRow({ stats, u }: { stats: Stat[]; u: number }) {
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

function Wordmark({ u }: { u: number }) {
  const fs = 34 * u;
  return (
    <Text
      style={[
        shadow(u),
        { fontFamily: DISPLAY, fontSize: fs, lineHeight: fs * 1.05, letterSpacing: fs * 0.02, color: colors.text },
      ]}
    >
      GR<Text style={{ color: colors.primary }}>Y</Text>T
    </Text>
  );
}

function RoutePath({
  route,
  width,
  height,
  pad,
  stroke,
  u,
}: {
  route: [number, number][];
  width: number;
  height: number;
  pad: number;
  stroke: number;
  u: number;
}) {
  const proj = projectRoute(route, width, height, pad);
  if (!proj) return null;
  const pts = toSvgPoints(proj.points);
  const common = { points: pts, fill: 'none', strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  return (
    <Svg width={width} height={height}>
      {/* Sombra: a mesma linha, preta e mais grossa, levemente deslocada para baixo. */}
      <G transform={`translate(0, ${1.5 * u})`} opacity={0.35}>
        <SvgPolyline {...common} stroke="#000" strokeWidth={stroke + 4 * u} />
      </G>
      <SvgPolyline {...common} stroke={colors.primary} strokeWidth={stroke} />
    </Svg>
  );
}
