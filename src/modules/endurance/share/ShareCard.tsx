import { forwardRef } from 'react';
import { Text, View } from 'react-native';
import Svg, { G, Polyline as SvgPolyline } from 'react-native-svg';
import { darkColors as colors } from '../../../core/theme';
import { Label, MONO, StatRow, Value, Wordmark, shadow, type Stat } from '../../../core/share/ShareParts';
import type { ActivityDetail, Lap } from '../data/activities';
import { formatDuration, formatInt, formatKm, formatPaceFromSpeed } from '../domain/format';
import { projectRoute, toSvgPoints } from '../domain/route';
import { CurveLayout, ReceiptLayout, SealLayout, SeriesLayout, StructureLayout, TitleLayout, ZonesLayout } from './NewLayouts';
import { activeSteps, type ShareExtras } from './shareData';
import RpStamp from './RpStamp';
import type { RecordDistance } from '../domain/bestEfforts';

// Artes de compartilhamento de uma corrida. Tudo é desenhado numa largura de referência de 360
// e escalado por `u`, para a prévia e a imagem final terem a mesma proporção.
// Todos têm fundo transparente, para virar adesivo no Stories: rótulos verdes, números brancos e sombra
// em tudo para destacar sobre a foto.

/** rp-<metros>: só o carimbo de um recorde batido na corrida (um por recorde). */
export type ShareLayout =
  | 'title' | 'route' | 'structure' | 'series' | 'stats' | 'laps' | 'curve' | 'zones' | 'seal' | 'receipt'
  | `rp-${number}`;

const SHARE_LAYOUTS: ShareLayout[] = ['title', 'route', 'structure', 'series', 'stats', 'laps', 'curve', 'zones', 'seal', 'receipt'];

/**
 * Layouts que fazem sentido para a corrida: sem GPS não há trajeto; sem laps não há gráfico; sem nome
 * não há Título; Estrutura e Séries só com o treino agendado casado com os laps; Curva e Zonas pedem o .FIT.
 */
export function availableLayouts(a: ActivityDetail, x: ShareExtras): ShareLayout[] {
  const stamps = (x.rps ?? []).map((r) => `rp-${r.distance}` as ShareLayout);
  return [...SHARE_LAYOUTS.filter((k) => {
    if (k === 'route') return a.route.length >= 2;
    if (k === 'laps') return shareLaps(a).length >= 2;
    if (k === 'title') return !!x.name;
    if (k === 'structure') return !!x.executed && x.executed.some((e) => e.speed);
    if (k === 'series') return !!x.executed && activeSteps(x.executed).length >= 2;
    if (k === 'curve') return !!x.advanced && x.advanced.series.filter((p) => p.speed).length >= 10;
    if (k === 'zones') return !!x.hrZones && x.hrZones.length > 0;
    return true;
  }), ...stamps];
}

type Props = { activity: ActivityDetail; extras: ShareExtras; layout: ShareLayout; width: number };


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

const ShareCard = forwardRef<View, Props>(function ShareCard({ activity, extras, layout, width }, ref) {
  const u = width / 360;
  const p = { a: activity, u, width };
  const n = { ...p, x: extras };
  if (layout.startsWith('rp-')) {
    const rp = extras.rps?.find((r) => `rp-${r.distance}` === layout);
    if (rp) return <RpStamp ref={ref} distance={rp.distance} seconds={rp.seconds} width={width} />;
  }
  if (layout === 'title') return <TitleLayout ref={ref} {...n} />;
  if (layout === 'structure') return <StructureLayout ref={ref} {...n} />;
  if (layout === 'series') return <SeriesLayout ref={ref} {...n} />;
  if (layout === 'seal') return <SealLayout ref={ref} {...n} />;
  if (layout === 'receipt') return <ReceiptLayout ref={ref} {...n} />;
  if (layout === 'curve') return <CurveLayout ref={ref} {...n} />;
  if (layout === 'zones') return <ZonesLayout ref={ref} {...n} />;
  if (layout === 'route') return <RouteLayout ref={ref} {...p} />;
  if (layout === 'laps') return <LapsLayout ref={ref} {...p} />;
  return <StatsLayout ref={ref} {...p} />;
});

export default ShareCard;

type LayoutProps = { a: ActivityDetail; u: number; width: number };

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
