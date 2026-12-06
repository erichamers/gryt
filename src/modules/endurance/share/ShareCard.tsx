import { forwardRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Polyline as SvgPolyline } from 'react-native-svg';
import { colors } from '../../../core/theme';
import type { ActivityDetail, Lap } from '../data/activities';
import { formatDuration, formatInt, formatKm, formatPaceFromSpeed } from '../domain/format';
import { projectRoute, toSvgPoints } from '../domain/route';

// Artes de compartilhamento de uma corrida. Tudo é desenhado numa largura de referência de 360
// e escalado por `u`, para a prévia e a imagem final terem a mesma proporção.
// Todos têm fundo transparente, para virar adesivo no Stories.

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
  return { label: 'DISTÂNCIA', value: formatKm(a.distanceM), unit: 'km' };
}
function paceStat(a: ActivityDetail): Stat {
  return { label: 'PACE', value: formatPaceFromSpeed(a.avgSpeedMps), unit: '/km' };
}
function timeStat(a: ActivityDetail): Stat {
  return { label: 'TEMPO', value: formatDuration(a.durationS) };
}
function hrStat(a: ActivityDetail): Stat {
  return { label: 'FC MÉDIA', value: formatInt(a.avgHr), unit: 'bpm' };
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

// ---------- Trajeto (transparente): três números + desenho ----------

const RouteLayout = forwardRef<View, LayoutProps>(function RouteLayout({ a, u, width }, ref) {
  return (
    <View ref={ref} collapsable={false} style={{ width, paddingVertical: 20 * u, paddingHorizontal: 24 * u, alignItems: 'center' }}>
      <StatRow stats={[distanceStat(a), paceStat(a), timeStat(a)]} u={u} centered size={30} />
      <View style={{ marginVertical: 18 * u }}>
        <RoutePath route={a.route} width={width - 48 * u} height={220 * u} pad={6 * u} stroke={4.5 * u} />
      </View>
      <Wordmark u={u} size={30} />
    </View>
  );
});

// ---------- Dados (transparente): números empilhados ----------

const StatsLayout = forwardRef<View, LayoutProps>(function StatsLayout({ a, u, width }, ref) {
  const stats = [distanceStat(a), paceStat(a), timeStat(a), hrStat(a)].filter(present);
  return (
    <View ref={ref} collapsable={false} style={{ width, paddingVertical: 20 * u, alignItems: 'center' }}>
      {stats.map((s) => (
        <View key={s.label} style={{ alignItems: 'center', marginBottom: 14 * u }}>
          <Text style={[styles.label, { fontSize: 12 * u, letterSpacing: 2 * u }]}>{s.label}</Text>
          <Text style={[styles.big, { fontSize: 58 * u, lineHeight: 62 * u }]}>
            {s.value}
            {s.unit ? <Text style={[styles.unit, { fontSize: 16 * u }]}> {s.unit}</Text> : null}
          </Text>
        </View>
      ))}
      <View style={{ marginTop: 6 * u }}>
        <Wordmark u={u} size={30} />
      </View>
    </View>
  );
});

// ---------- Laps (transparente): pace por lap em barras horizontais ----------

const LapsLayout = forwardRef<View, LayoutProps>(function LapsLayout({ a, u, width }, ref) {
  const laps = shareLaps(a);
  const speeds = laps.map((l) => l.speed);
  const max = Math.max(...speeds);
  const min = Math.min(...speeds);
  const best = speeds.indexOf(max);
  const inner = width - 48 * u;
  const numW = 30 * u;
  const paceW = 46 * u;
  const barMax = inner - numW - paceW;
  // Até ~24 laps cabem no tamanho cheio; acima disso as linhas afinam.
  const rowH = Math.min(13.5, 324 / laps.length) * u;
  const fs = Math.min(11, rowH / u - 2.5) * u;
  const len = (s: number) => barMax * (max > min ? 0.25 + 0.75 * ((s - min) / (max - min)) : 1);
  const avg = a.avgSpeedMps;
  const avgX = avg ? numW + paceW + len(Math.min(max, Math.max(min, avg))) : null;
  const small = { fontSize: 11 * u, letterSpacing: 1.5 * u };

  return (
    <View ref={ref} collapsable={false} style={{ width, paddingVertical: 20 * u, paddingHorizontal: 24 * u, alignItems: 'center' }}>
      <StatRow stats={[distanceStat(a), paceStat(a), timeStat(a)]} u={u} centered size={30} />
      <View style={{ alignSelf: 'stretch', flexDirection: 'row', marginTop: 18 * u, marginBottom: 4 * u }}>
        <Text style={[styles.label, small, { width: numW }]}>KM</Text>
        <Text style={[styles.label, small, { flex: 1 }]}>PACE</Text>
        {avgX !== null && (
          <Text style={[styles.label, small]}>
            <Text style={{ color: colors.text }}>┆</Text> MÉDIA {formatPaceFromSpeed(avg)}
          </Text>
        )}
      </View>
      <View style={{ alignSelf: 'stretch', marginBottom: 16 * u }}>
        {laps.map((l, i) => {
          const on = i === best;
          const d = l.distance_m as number;
          return (
            <View key={l.index ?? i} style={{ flexDirection: 'row', alignItems: 'center', height: rowH }}>
              <Text style={[styles.label, { width: numW, fontSize: fs * 0.92 }]} numberOfLines={1}>
                {d < 950 ? formatKm(d) : String(i + 1)}
              </Text>
              <Text style={{ width: paceW, fontFamily: MONO, fontSize: fs, color: on ? colors.primary : colors.text }}>
                {formatPaceFromSpeed(l.speed)}
              </Text>
              <View
                style={{
                  width: len(l.speed),
                  height: rowH - 4 * u,
                  borderRadius: 2 * u,
                  backgroundColor: colors.primary,
                  opacity: on ? 1 : 0.45,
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
              borderColor: 'rgba(255,255,255,0.8)',
            }}
          />
        )}
      </View>
      <Wordmark u={u} size={30} />
    </View>
  );
});

// ---------- Peças ----------

function StatRow({ stats, u, centered, size = 34 }: { stats: Stat[]; u: number; centered?: boolean; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignSelf: 'stretch' }}>
      {stats.map((s) => (
        <View key={s.label} style={{ flex: 1, alignItems: centered ? 'center' : 'flex-start' }}>
          <Text style={[styles.label, { fontSize: 11 * u, letterSpacing: 1.5 * u, marginBottom: 2 * u }]}>{s.label}</Text>
          <Text style={[styles.big, { fontSize: size * u, lineHeight: (size + 4) * u }]} numberOfLines={1}>
            {s.value}
            {s.unit && s.value !== '—' ? <Text style={[styles.unit, { fontSize: 12 * u }]}> {s.unit}</Text> : null}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Wordmark({ u, size }: { u: number; size: number }) {
  const fs = size * u;
  return (
    <Text style={{ fontFamily: DISPLAY, fontSize: fs, lineHeight: fs * 1.05, letterSpacing: fs * 0.02, color: colors.text }}>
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
}: {
  route: [number, number][];
  width: number;
  height: number;
  pad: number;
  stroke: number;
}) {
  const proj = projectRoute(route, width, height, pad);
  if (!proj) return null;
  return (
    <Svg width={width} height={height}>
      <SvgPolyline
        points={toSvgPoints(proj.points)}
        fill="none"
        stroke={colors.primary}
        strokeWidth={stroke}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <Circle cx={proj.start[0]} cy={proj.start[1]} r={stroke * 1.3} fill={colors.primary} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: MONO, color: colors.textMuted },
  big: { fontFamily: DISPLAY, color: colors.text },
  unit: { fontFamily: MONO, color: colors.textMuted },
});
