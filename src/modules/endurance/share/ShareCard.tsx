import { forwardRef, useRef } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import MapView, { Polygon, Polyline } from 'react-native-maps';
import Svg, { Circle, Defs, LinearGradient, Polyline as SvgPolyline, Rect, Stop } from 'react-native-svg';
import { colors } from '../../../core/theme';
import { veil } from '../components/RouteMap';
import type { ActivityDetail } from '../data/activities';
import { formatActivityDay, formatDuration, formatInt, formatKm, formatPaceFromSpeed } from '../domain/format';
import { projectRoute, toSvgPoints } from '../domain/route';

// Artes de compartilhamento de uma corrida. Tudo é desenhado numa largura de referência de 360
// e escalado por `u`, para a prévia e a imagem final terem a mesma proporção.

export type ShareLayout = 'map' | 'card' | 'route' | 'stats';

export const SHARE_LAYOUTS: { key: ShareLayout; label: string; transparent: boolean }[] = [
  { key: 'map', label: 'MAPA', transparent: false },
  { key: 'card', label: 'CARTÃO', transparent: false },
  { key: 'route', label: 'TRAJETO', transparent: true },
  { key: 'stats', label: 'DADOS', transparent: true },
];

type Props = { activity: ActivityDetail; layout: ShareLayout; width: number; onReady?: () => void };

type Stat = { label: string; value: string; unit?: string };

const DISPLAY = 'BebasNeue_400Regular';
const MONO = 'DMMono_400Regular';

function statsOf(a: ActivityDetail): Stat[] {
  const all: Stat[] = [
    { label: 'PACE', value: formatPaceFromSpeed(a.avgSpeedMps), unit: '/km' },
    { label: 'TEMPO', value: formatDuration(a.durationS) },
    { label: 'FC MÉDIA', value: formatInt(a.avgHr), unit: 'bpm' },
    { label: 'ELEVAÇÃO', value: formatInt(a.elevationGainM), unit: 'm' },
  ];
  return all.filter((s) => s.value !== '—');
}

const ShareCard = forwardRef<View, Props>(function ShareCard({ activity, layout, width, onReady }, ref) {
  const u = width / 360;
  const hasRoute = activity.route.length >= 2;
  const effective: ShareLayout = !hasRoute && (layout === 'map' || layout === 'route') ? (layout === 'map' ? 'card' : 'stats') : layout;

  if (effective === 'map') return <MapLayout ref={ref} a={activity} u={u} width={width} onReady={onReady} />;
  if (effective === 'card') return <CardLayout ref={ref} a={activity} u={u} width={width} />;
  if (effective === 'route') return <RouteLayout ref={ref} a={activity} u={u} width={width} />;
  return <StatsLayout ref={ref} a={activity} u={u} width={width} />;
});

export default ShareCard;

type LayoutProps = { a: ActivityDetail; u: number; width: number; onReady?: () => void };

// ---------- Mapa: trajeto sobre o mapa escuro, dados embaixo ----------

const MapLayout = forwardRef<View, LayoutProps>(function MapLayout({ a, u, width, onReady }, ref) {
  const height = width * 1.25;
  const mapRef = useRef<MapView>(null);
  const coords = a.route.map(([latitude, longitude]) => ({ latitude, longitude }));
  const lats = a.route.map((p) => p[0]);
  const lons = a.route.map((p) => p[1]);
  const region = {
    latitude: (Math.min(...lats) + Math.max(...lats)) / 2,
    longitude: (Math.min(...lons) + Math.max(...lons)) / 2,
    latitudeDelta: (Math.max(...lats) - Math.min(...lats)) * 1.4 || 0.01,
    longitudeDelta: (Math.max(...lons) - Math.min(...lons)) * 1.4 || 0.01,
  };
  const bottom = 190 * u;

  return (
    <View ref={ref} collapsable={false} style={{ width, height, backgroundColor: colors.background, overflow: 'hidden' }}>
      {Platform.OS === 'ios' ? (
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFill}
          initialRegion={region}
          userInterfaceStyle="dark"
          mapType="mutedStandard"
          showsPointsOfInterest={false}
          showsBuildings={false}
          showsCompass={false}
          toolbarEnabled={false}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          key={width}
          onMapReady={() => {
            mapRef.current?.fitToCoordinates(coords, {
              edgePadding: { top: 70 * u, right: 36 * u, bottom: bottom + 10 * u, left: 36 * u },
              animated: false,
            });
            onReady?.();
          }}
        >
          <Polygon coordinates={veil(region)} fillColor="rgba(0,0,0,0.42)" strokeWidth={0} />
          <Polyline coordinates={coords} strokeColor={colors.primary} strokeWidth={4 * u} lineJoin="round" lineCap="round" />
        </MapView>
      ) : (
        <View style={[StyleSheet.absoluteFill, { bottom }]}>
          <RoutePath route={a.route} width={width} height={height - bottom} pad={36 * u} stroke={4 * u} />
        </View>
      )}
      <Svg style={StyleSheet.absoluteFill} width={width} height={height} pointerEvents="none">
        <Defs>
          <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000" stopOpacity={0} />
            <Stop offset="1" stopColor="#000" stopOpacity={1} />
          </LinearGradient>
          <LinearGradient id="top" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000" stopOpacity={0.7} />
            <Stop offset="1" stopColor="#000" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={70 * u} fill="url(#top)" />
        <Rect x={0} y={height - bottom - 70 * u} width={width} height={70 * u} fill="url(#fade)" />
        <Rect x={0} y={height - bottom} width={width} height={bottom} fill="#000" />
      </Svg>
      <Header a={a} u={u} />
      <View style={{ position: 'absolute', left: 24 * u, right: 24 * u, bottom: 24 * u }}>
        <Distance a={a} u={u} />
        <StatRow stats={statsOf(a).slice(0, 3)} u={u} />
      </View>
    </View>
  );
});

// ---------- Cartão: fundo preto, desenho do trajeto, dados ----------

const CardLayout = forwardRef<View, LayoutProps>(function CardLayout({ a, u, width }, ref) {
  const height = width * 1.25;
  const hasRoute = a.route.length >= 2;
  return (
    <View
      ref={ref}
      collapsable={false}
      style={{ width, height, backgroundColor: colors.background, padding: 24 * u, justifyContent: 'space-between' }}
    >
      <Header a={a} u={u} inline />
      {hasRoute ? (
        <View style={{ flex: 1, marginVertical: 12 * u }}>
          <RoutePath route={a.route} width={width - 48 * u} height={height - 48 * u - 230 * u} pad={8 * u} stroke={4 * u} />
        </View>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      <View>
        <Distance a={a} u={u} />
        <StatRow stats={statsOf(a).slice(0, 3)} u={u} />
      </View>
    </View>
  );
});

// ---------- Trajeto (transparente): desenho + três números ----------

const RouteLayout = forwardRef<View, LayoutProps>(function RouteLayout({ a, u, width }, ref) {
  const stats: Stat[] = [{ label: 'DISTÂNCIA', value: formatKm(a.distanceM), unit: 'km' }, ...statsOf(a)].slice(0, 3);
  return (
    <View ref={ref} collapsable={false} style={{ width, paddingVertical: 20 * u, paddingHorizontal: 24 * u, alignItems: 'center' }}>
      <StatRow stats={stats} u={u} centered />
      <View style={{ marginVertical: 18 * u }}>
        <RoutePath route={a.route} width={width - 48 * u} height={220 * u} pad={6 * u} stroke={4.5 * u} />
      </View>
      <Wordmark u={u} size={30} />
    </View>
  );
});

// ---------- Dados (transparente): números empilhados ----------

const StatsLayout = forwardRef<View, LayoutProps>(function StatsLayout({ a, u, width }, ref) {
  const stats: Stat[] = [{ label: 'DISTÂNCIA', value: formatKm(a.distanceM), unit: 'km' }, ...statsOf(a)];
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

// ---------- Peças ----------

function Header({ a, u, inline }: { a: ActivityDetail; u: number; inline?: boolean }) {
  return (
    <View
      style={[
        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
        !inline && { position: 'absolute', top: 20 * u, left: 24 * u, right: 24 * u },
      ]}
    >
      <Text style={[styles.label, { fontSize: 11 * u, letterSpacing: 1.5 * u, color: colors.text }]}>
        {formatActivityDay(a.startTime, a.utcOffsetS)}
      </Text>
      <Wordmark u={u} size={26} />
    </View>
  );
}

function Distance({ a, u }: { a: ActivityDetail; u: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', marginBottom: 14 * u }}>
      <Text style={[styles.big, { fontSize: 96 * u, lineHeight: 96 * u, color: colors.primary }]}>{formatKm(a.distanceM)}</Text>
      <Text style={[styles.unit, { fontSize: 20 * u, marginLeft: 8 * u }]}>km</Text>
    </View>
  );
}

function StatRow({ stats, u, centered }: { stats: Stat[]; u: number; centered?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignSelf: 'stretch' }}>
      {stats.map((s) => (
        <View key={s.label} style={{ flex: 1, alignItems: centered ? 'center' : 'flex-start' }}>
          <Text style={[styles.label, { fontSize: 11 * u, letterSpacing: 1.5 * u, marginBottom: 2 * u }]}>{s.label}</Text>
          <Text style={[styles.big, { fontSize: 34 * u, lineHeight: 38 * u }]} numberOfLines={1}>
            {s.value}
            {s.unit ? <Text style={[styles.unit, { fontSize: 12 * u }]}> {s.unit}</Text> : null}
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
