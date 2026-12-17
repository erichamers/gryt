import { forwardRef, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { darkColors as colors } from '../../../core/theme';
import { formatDayLine } from '../../../core/format/dayLine';
import { DISPLAY, Label, MONO, StatRow, Value, Wordmark, shadow, type Stat } from '../../../core/share/ShareParts';
import type { ActivityDetail } from '../data/activities';
import { timeInHrZones } from '../domain/advancedData';
import { activityDayKey } from '../domain/calendar';
import { formatActivityTime, formatDuration, formatInt, formatKm, formatPaceFromSpeed } from '../domain/format';
import { durationLabel, hrRangeText, isRepeat, resolveTarget, formatPaceS, type WorkoutStep } from '../domain/workout';
import { activeSteps, avgSpeed, commonPaceTarget, type ExecutedStep, type ShareExtras } from './shareData';

// Artes novas de compartilhar (dez/2026): Título, Estrutura, Séries, Selo, Recibo, Curva e Zonas.
// Mesmo padrão do ShareCard: largura de referência 360 escalada por `u`, fundo transparente
// (menos o Recibo, que é um papel), rótulos verdes, números brancos e sombra.

export type NewLayoutProps = {
  a: ActivityDetail;
  x: ShareExtras;
  u: number;
  width: number;
};

const MEDIUM = 'DMMono_500Medium';
const dayOf = (a: ActivityDetail) => activityDayKey(a.startTime, a.utcOffsetS);
const dist = (a: ActivityDetail): Stat => ({
  label: 'DISTÂNCIA',
  value: formatKm(a.distanceM),
  unit: 'KM',
});
const pace = (a: ActivityDetail): Stat => ({
  label: 'PACE',
  value: formatPaceFromSpeed(a.avgSpeedMps),
  unit: '/KM',
});
const time = (a: ActivityDetail): Stat => ({
  label: 'TEMPO',
  value: formatDuration(a.durationS),
});
const upper = (s: string) => s.toLocaleUpperCase('pt-BR');

function Frame({
  u,
  width,
  children,
  pad = 24,
  refEl,
}: {
  u: number;
  width: number;
  children: ReactNode;
  pad?: number;
  refEl: React.Ref<View>;
}) {
  return (
    <View
      ref={refEl}
      collapsable={false}
      style={{
        width,
        paddingVertical: 20 * u,
        paddingHorizontal: pad * u,
        alignItems: 'center',
      }}
    >
      {children}
    </View>
  );
}

function Title({ text, u, size, lines = 2 }: { text: string; u: number; size: number; lines?: number }) {
  return (
    <Text
      numberOfLines={lines}
      adjustsFontSizeToFit
      minimumFontScale={0.5}
      style={{
        fontFamily: DISPLAY,
        fontSize: size * u,
        lineHeight: size * 0.98 * u,
        paddingTop: size * 0.06 * u,
        color: colors.text,
        textAlign: 'center',
        alignSelf: 'stretch',
        textShadowColor: 'rgba(0,0,0,0.6)',
        textShadowOffset: { width: 0, height: 2 * u },
        textShadowRadius: 6 * u,
      }}
    >
      {upper(text)}
    </Text>
  );
}

// ---------- A · Título: nome do treino grande e três números ----------

export const TitleLayout = forwardRef<View, NewLayoutProps>(function TitleLayout({ a, x, u, width }, ref) {
  return (
    <Frame refEl={ref} u={u} width={width}>
      <Label text={formatDayLine(dayOf(a))} u={u} />
      <View style={{ height: 8 * u }} />
      <Title text={x.name ?? 'Corrida'} u={u} size={66} />
      <View style={{ height: 14 * u }} />
      <StatRow stats={[dist(a), pace(a), time(a)]} u={u} />
      <View style={{ height: 18 * u }} />
      <Wordmark u={u} size={26} />
    </Frame>
  );
});

// ---------- B · Estrutura: o treino feito em blocos (largura = tempo, altura = ritmo) ----------

export const StructureLayout = forwardRef<View, NewLayoutProps>(function StructureLayout({ a, x, u, width }, ref) {
  const ex = x.executed ?? [];
  const inner = width - 48 * u;
  const H = 120 * u;
  const total = ex.reduce((s, e) => s + (e.lap.duration_s ?? 0), 0) || 1;
  const speeds = ex.map((e) => e.speed ?? 0).filter((s) => s > 0);
  const lo = Math.min(...speeds);
  const hi = Math.max(...speeds);
  const hOf = (s: number) => H * (0.18 + 0.82 * (hi > lo ? (Math.min(hi, Math.max(lo, s)) - lo) / (hi - lo) : 1));
  const act = activeSteps(ex);
  const bestSpeed = Math.max(...act.map((e) => e.speed ?? 0));
  const target = x.ctx ? commonPaceTarget(ex, x.ctx) : null;
  const targetY = target ? H - hOf(1000 / target) : null;
  const actSpeed = act.length >= 2 ? avgSpeed(act) : null;

  let cx = 0;
  const rects = ex.map((e, i) => {
    const w = ((e.lap.duration_s ?? 0) / total) * inner;
    const h = hOf(e.speed ?? lo);
    const fill =
      e.kind === 'active'
        ? act.length > 1 && e.speed === bestSpeed
          ? colors.highlight
          : colors.primary
        : e.kind === 'recovery'
          ? 'rgba(255,255,255,0.32)'
          : 'rgba(255,255,255,0.55)';
    const r = {
      key: i,
      x: cx + 0.8 * u,
      y: H - h,
      w: Math.max(1, w - 1.6 * u),
      h,
      fill,
    };
    cx += w;
    return r;
  });

  return (
    <Frame refEl={ref} u={u} width={width}>
      <Title text={x.name ?? 'Treino'} u={u} size={44} />
      <View style={{ height: 4 * u }} />
      <Label text={formatDayLine(dayOf(a))} u={u} />
      <View
        style={{
          alignSelf: 'stretch',
          flexDirection: 'row',
          justifyContent: 'space-between',
          marginTop: 14 * u,
          marginBottom: 4 * u,
        }}
      >
        <Label text="TREINO" u={u} />
        {target ? <Label text={`┆ ALVO ${formatPaceS(target)}`} u={u} /> : null}
      </View>
      <Svg width={inner} height={H}>
        <G transform={`translate(0, ${1.5 * u})`} opacity={0.35}>
          {rects.map((r) => (
            <Rect key={r.key} x={r.x} y={r.y} width={r.w} height={r.h} rx={2 * u} fill="#000" />
          ))}
        </G>
        {rects.map((r) => (
          <Rect key={r.key} x={r.x} y={r.y} width={r.w} height={r.h} rx={2 * u} fill={r.fill} />
        ))}
        {targetY !== null && (
          <Line
            x1={0}
            x2={inner}
            y1={targetY}
            y2={targetY}
            stroke="#fff"
            strokeOpacity={0.85}
            strokeWidth={Math.max(1, u)}
            strokeDasharray={`${3 * u} ${3 * u}`}
          />
        )}
      </Svg>
      <View style={{ height: 14 * u }} />
      <StatRow
        stats={[
          dist(a),
          actSpeed
            ? {
                label: 'TIROS',
                value: formatPaceFromSpeed(actSpeed),
                unit: '/KM',
              }
            : pace(a),
          time(a),
        ]}
        u={u}
      />
      <View style={{ height: 14 * u }} />
      <Wordmark u={u} size={24} />
    </Frame>
  );
});

// ---------- C · Séries: planejado × feito, tiro a tiro ----------

/** Alvo do tiro em texto curto; hr = o feito é mostrado em bpm. */
function targetText(step: WorkoutStep, x: ShareExtras): { text: string; hr: boolean } {
  const r = x.ctx ? resolveTarget(step.target, x.ctx) : null;
  if (!r) return { text: '—', hr: false };
  if (r.kind === 'hr')
    return {
      text: hrRangeText(r),
      hr: true,
    };
  return {
    text: r.fast === r.slow ? formatPaceS(r.fast) : `${formatPaceS(r.slow)}–${formatPaceS(r.fast)}`,
    hr: false,
  };
}

export const SeriesLayout = forwardRef<View, NewLayoutProps>(function SeriesLayout({ a, x, u, width }, ref) {
  const act = activeSteps(x.executed ?? []);
  const rows = act.map((e) => ({ e, t: targetText(e.step, x) }));
  const hr = rows.length > 0 && rows.every((r) => r.t.hr);
  const best = hr ? -1 : act.reduce((b, e, i) => ((e.speed ?? 0) > (act[b]?.speed ?? 0) ? i : b), 0);
  const rowH = Math.min(30, 330 / Math.max(rows.length, 1)) * u;
  const fs = Math.min(13, rowH / u - 6) * u;
  const vs = Math.min(26, rowH / u - 3) * u;
  const sh = shadow(u);
  const cols = { n: 28 * u, step: 74 * u, target: 92 * u };
  const avgHr = (() => {
    const hrs = act.map((e) => e.lap.avg_hr).filter((v): v is number => !!v);
    return hrs.length ? hrs.reduce((s, v) => s + v, 0) / hrs.length : null;
  })();
  const done = (e: ExecutedStep) => (hr ? formatInt(e.lap.avg_hr ?? null) : formatPaceFromSpeed(e.speed));
  const unit = hr ? ' BPM' : ' /KM';
  const line = {
    borderBottomWidth: Math.max(1, 0.8 * u),
    borderColor: 'rgba(255,255,255,0.22)',
  };

  return (
    <Frame refEl={ref} u={u} width={width} pad={26}>
      <Label text={formatDayLine(dayOf(a))} u={u} />
      <View style={{ height: 6 * u }} />
      <Title text={x.name ?? 'Treino'} u={u} size={50} />
      <View
        style={{
          alignSelf: 'stretch',
          flexDirection: 'row',
          marginTop: 14 * u,
          paddingBottom: 4 * u,
          borderBottomWidth: Math.max(1, u),
          borderColor: 'rgba(255,255,255,0.45)',
        }}
      >
        <View style={{ width: cols.n }}>
          <Label text="#" u={u} />
        </View>
        <View style={{ width: cols.step }}>
          <Label text="TIRO" u={u} />
        </View>
        <View style={{ width: cols.target }}>
          <Label text="ALVO" u={u} />
        </View>
        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          <Label text="FEITO" u={u} />
        </View>
      </View>
      {rows.map(({ e, t }, i) => (
        <View
          key={i}
          style={[
            {
              alignSelf: 'stretch',
              flexDirection: 'row',
              alignItems: 'center',
              height: rowH,
            },
            line,
          ]}
        >
          <Text
            style={[
              sh,
              {
                width: cols.n,
                fontFamily: MONO,
                fontSize: fs,
                color: colors.text,
              },
            ]}
          >
            {i + 1}
          </Text>
          <Text
            numberOfLines={1}
            style={[
              sh,
              {
                width: cols.step,
                fontFamily: MONO,
                fontSize: fs,
                color: 'rgba(255,255,255,0.8)',
              },
            ]}
          >
            {upper(durationLabel(e.step.duration))}
          </Text>
          <Text
            numberOfLines={1}
            style={[
              sh,
              {
                width: cols.target,
                fontFamily: MONO,
                fontSize: fs,
                color: 'rgba(255,255,255,0.8)',
              },
            ]}
          >
            {t.text}
          </Text>
          <Text
            style={[
              sh,
              {
                flex: 1,
                textAlign: 'right',
                fontFamily: DISPLAY,
                fontSize: vs,
                color: i === best ? colors.highlight : colors.text,
              },
            ]}
          >
            {done(e)}
            <Text style={{ fontFamily: MONO, fontSize: fs * 0.9 }}>{unit}</Text>
          </Text>
        </View>
      ))}
      <View
        style={{
          alignSelf: 'stretch',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: 10 * u,
        }}
      >
        <Label text="MÉDIA DOS TIROS" u={u} />
        <Value
          stat={{
            label: '',
            value: hr ? formatInt(avgHr) : formatPaceFromSpeed(avgSpeed(act)),
            unit: hr ? 'BPM' : '/KM',
          }}
          u={u}
          size={26}
        />
      </View>
      <View style={{ height: 16 * u }} />
      <Wordmark u={u} size={24} />
    </Frame>
  );
});

// ---------- E · Selo: nome e data na borda, distância no centro ----------

export const SealLayout = forwardRef<View, NewLayoutProps>(function SealLayout({ a, x, u, width }, ref) {
  const S = 300 * u;
  const km = formatKm(a.distanceM);
  const c = S / 2;
  const R = 128 * u;
  const unitText = `${x.name ? `${upper(x.name)} · ` : ''}${formatDayLine(dayOf(a))} · ${formatKm(a.distanceM)} KM · `;
  const circ = 2 * Math.PI * R;
  // Repete o texto até dar a volta toda; a fonte cresce ou encolhe para fechar o círculo, letras por igual.
  const adv = 0.6 * 1.3; // largura do DM Mono (0,6 em) com folga entre as letras
  const reps = Math.max(1, Math.round(circ / (unitText.length * 14 * u * adv)));
  const text = unitText.repeat(reps);
  const fs = Math.min(19 * u, circ / (text.length * adv));
  const chars = [...text];
  const step = 360 / chars.length;

  const draw = (shade: boolean) => {
    const green = shade ? '#000' : colors.primary;
    const white = shade ? '#000' : colors.text;
    return (
      <G key={shade ? 's' : 'f'} transform={shade ? `translate(0, ${1.5 * u})` : undefined} opacity={shade ? 0.4 : 1}>
        <Circle cx={c} cy={c} r={146 * u} fill="none" stroke={green} strokeWidth={2.5 * u} />
        <Circle
          cx={c}
          cy={c}
          r={110 * u}
          fill="none"
          stroke={white}
          strokeOpacity={shade ? 1 : 0.7}
          strokeWidth={Math.max(1, u)}
        />
        {chars.map((ch, i) => (
          <G key={i} transform={`rotate(${i * step} ${c} ${c})`}>
            <SvgText x={c} y={c - R + fs * 0.35} fontFamily={MEDIUM} fontSize={fs} fill={green} textAnchor="middle">
              {ch}
            </SvgText>
          </G>
        ))}
      </G>
    );
  };

  // Pace e tempo numa linha fixa abaixo do centro. A fonte encolhe para caber na corda do anel
  // interno naquela altura, com margem, seja qual for o tamanho do texto (ex.: 10:04/KM · 1:02:35).
  const inner = 110 * u;
  const bottomText = `${formatPaceFromSpeed(a.avgSpeedMps)}/KM · ${formatDuration(a.durationS)}`;
  const lineTop = 54 * u; // topo da linha, medido do centro
  const lineMaxH = 17 * u; // altura máxima da linha (fonte 12 + folga)
  const yEdge = lineTop + lineMaxH; // ponto mais baixo da linha, onde a corda é mais estreita
  const room = 2 * (Math.sqrt(inner * inner - yEdge * yEdge) - 12 * u);
  const n = bottomText.length;
  const bottomFs = Math.min(12 * u, room / (n * 0.6 + (n - 1) * 0.125)); // DM Mono 0,6 em + espaçamento 0,125 em
  const numFs = (km.length > 5 ? 72 : 84) * u;

  return (
    <View ref={ref} collapsable={false} style={{ width, paddingVertical: 24 * u, alignItems: 'center' }}>
      <View style={{ width: S, height: S }}>
        <Svg width={S} height={S} style={{ position: 'absolute' }}>
          {draw(true)}
          {draw(false)}
        </Svg>
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: c - inner,
            height: inner + lineTop - 4 * u,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Wordmark u={u} size={26} />
          <Text
            style={[
              shadow(u),
              { fontFamily: DISPLAY, fontSize: numFs, lineHeight: numFs, paddingTop: 4 * u, color: colors.text },
            ]}
          >
            {km}
          </Text>
          <Label text="KM" u={u} size={12} />
        </View>
        <Text
          numberOfLines={1}
          style={[
            shadow(u),
            {
              position: 'absolute',
              left: 0,
              right: 0,
              top: c + lineTop,
              textAlign: 'center',
              fontFamily: MONO,
              fontSize: bottomFs,
              lineHeight: bottomFs * 1.3,
              letterSpacing: bottomFs * 0.125,
              color: colors.text,
            },
          ]}
        >
          {bottomText}
        </Text>
      </View>
    </View>
  );
});

// ---------- F · Recibo: comprovante do treino em papel ----------

const INK = '#111111';
const PAPER = '#F4F2EC';

function ReceiptLine({ left, right, u, bold }: { left: string; right: string; u: number; bold?: boolean }) {
  const st = {
    fontFamily: bold ? MEDIUM : MONO,
    fontSize: 12.5 * u,
    lineHeight: 21 * u,
    color: INK,
  };
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text numberOfLines={1} style={[st, { flex: 1, marginRight: 8 * u }]}>
        {left}
      </Text>
      <Text style={st}>{right}</Text>
    </View>
  );
}

function Dash({ u, w }: { u: number; w: number }) {
  return (
    <Svg width={w} height={18 * u}>
      <Line
        x1={0}
        x2={w}
        y1={9 * u}
        y2={9 * u}
        stroke="#999"
        strokeWidth={1.5 * u}
        strokeDasharray={`${4 * u} ${3 * u}`}
      />
    </Svg>
  );
}

/** Linhas do treino no recibo: uma por etapa solta e uma por etapa de cada repetição. */
function receiptSteps(x: ShareExtras): { left: string; right: string }[] {
  if (!x.executed || !x.blocks) return [];
  const out: { left: string; right: string }[] = [];
  let i = 0;
  for (const b of x.blocks) {
    if (isRepeat(b)) {
      const done = x.executed.slice(i, i + b.count * b.steps.length);
      i += b.count * b.steps.length;
      b.steps.forEach((s, j) => {
        const mine = done.filter((_, k) => k % b.steps.length === j);
        const secs = mine.reduce((t, e) => t + (e.lap.duration_s ?? 0), 0);
        const strong = mine[0]?.kind === 'active';
        const what = strong ? `@ ${formatPaceFromSpeed(avgSpeed(mine))}` : upper(s.name);
        out.push({
          left: `${b.count}× ${upper(durationLabel(s.duration))} ${what}`,
          right: formatDuration(secs),
        });
      });
    } else {
      const e = x.executed[i++];
      if (!e) continue;
      out.push({
        left: `${upper(b.name)} ${formatKm(e.lap.distance_m ?? null)} KM`,
        right: formatDuration(e.lap.duration_s ?? null),
      });
    }
  }
  return out;
}

export const ReceiptLayout = forwardRef<View, NewLayoutProps>(function ReceiptLayout({ a, x, u, width }, ref) {
  const paperW = 270 * u;
  const pad = 20 * u;
  const inner = paperW - 2 * pad;
  const day = dayOf(a);
  const [y, m, d] = day.split('-');
  const steps = receiptSteps(x);
  // Código de barras com cara de aleatório, fixo por corrida.
  const seed = [...a.id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const bars: { x: number; w: number }[] = [];
  for (let bx = 0, k = seed; bx < inner - 4 * u; ) {
    k = (k * 1103515245 + 12345) >>> 0;
    const w = (1 + ((k >> 8) % 3)) * u;
    bars.push({ x: bx, w });
    bx += w + (1 + ((k >> 16) % 3)) * u;
  }
  const teeth = Math.round(paperW / (12 * u));
  const tw = paperW / teeth;
  const zig = Array.from({ length: teeth }, (_, i) => `${i * tw},0 ${(i + 0.5) * tw},${6 * u} ${(i + 1) * tw},0`).join(
    ' ',
  );
  const mono = (size: number, extra: object = {}) => ({
    fontFamily: MONO,
    fontSize: size * u,
    color: INK,
    textAlign: 'center' as const,
    ...extra,
  });

  return (
    <View ref={ref} collapsable={false} style={{ width, paddingVertical: 30 * u, alignItems: 'center' }}>
      <View
        style={{
          transform: [{ rotate: '-2.2deg' }],
          shadowColor: '#000',
          shadowOpacity: 0.5,
          shadowRadius: 14 * u,
          shadowOffset: { width: 0, height: 10 * u },
        }}
      >
        <View
          style={{
            width: paperW,
            backgroundColor: PAPER,
            paddingHorizontal: pad,
            paddingTop: pad,
            paddingBottom: 14 * u,
          }}
        >
          <Text
            style={{
              fontFamily: DISPLAY,
              fontSize: 34 * u,
              lineHeight: 36 * u,
              color: '#000',
              textAlign: 'center',
            }}
          >
            GRYT
          </Text>
          <Text style={mono(10, { letterSpacing: 2 * u })}>COMPROVANTE DE TREINO</Text>
          <Text style={mono(10.5, { color: '#555', marginTop: 4 * u })}>
            {`${d}/${m}/${y} · ${formatActivityTime(a.startTime, a.utcOffsetS)}`}
          </Text>
          <Dash u={u} w={inner} />
          <Text
            numberOfLines={2}
            style={{
              fontFamily: DISPLAY,
              fontSize: 26 * u,
              lineHeight: 27 * u,
              paddingTop: 2 * u,
              color: INK,
            }}
          >
            {upper(x.name ?? 'Corrida')}
          </Text>
          <Dash u={u} w={inner} />
          {steps.length > 0 && (
            <>
              {steps.map((s, i) => (
                <ReceiptLine key={i} left={s.left} right={s.right} u={u} />
              ))}
              <Dash u={u} w={inner} />
            </>
          )}
          {a.avgHr ? <ReceiptLine left="FC MÉDIA" right={`${formatInt(a.avgHr)} BPM`} u={u} /> : null}
          {a.elevationGainM != null ? (
            <ReceiptLine left="ELEVAÇÃO" right={`+${formatInt(a.elevationGainM)} M`} u={u} />
          ) : null}
          <ReceiptLine left="PACE MÉDIO" right={`${formatPaceFromSpeed(a.avgSpeedMps)} /KM`} u={u} />
          <Dash u={u} w={inner} />
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'baseline',
            }}
          >
            <Text style={{ fontFamily: MEDIUM, fontSize: 13 * u, color: INK }}>TOTAL</Text>
            <Text
              style={{
                fontFamily: DISPLAY,
                fontSize: 34 * u,
                lineHeight: 36 * u,
                color: INK,
              }}
            >{`${formatKm(a.distanceM)} KM`}</Text>
          </View>
          <ReceiptLine left="TEMPO" right={formatDuration(a.durationS)} u={u} />
          <Svg width={inner} height={34 * u} style={{ marginTop: 12 * u }}>
            {bars.map((b, i) => (
              <Rect key={i} x={b.x + 2 * u} y={0} width={b.w} height={34 * u} fill={INK} />
            ))}
          </Svg>
        </View>
        <Svg width={paperW} height={6 * u}>
          <Polygon points={zig} fill={PAPER} />
        </Svg>
      </View>
    </View>
  );
});

// ---------- H · Curva: pace ao longo da corrida, altimetria atrás ----------

export const CurveLayout = forwardRef<View, NewLayoutProps>(function CurveLayout({ a, x, u, width }, ref) {
  const series = (x.advanced?.series ?? []).filter((p) => p.speed !== null && p.speed > 0.5);
  const inner = width - 48 * u;
  const H = 110 * u;
  // Média móvel para tirar o serrilhado do GPS.
  const win = 5;
  const sm = series.map((_, i) => {
    const g = series.slice(Math.max(0, i - win), i + win + 1);
    return g.reduce((s, p) => s + (p.speed as number), 0) / g.length;
  });
  const sorted = [...sm].sort((p, q) => p - q);
  const lo = sorted[Math.floor(sorted.length * 0.03)] ?? 0;
  const hi = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.995))] ?? 1;
  const t0 = series[0]?.t ?? 0;
  const span = (series[series.length - 1]?.t ?? 1) - t0 || 1;
  const px = (t: number) => ((t - t0) / span) * inner;
  const top = 24 * u;
  const py = (s: number) => top + (1 - (Math.min(hi, Math.max(lo, s)) - lo) / (hi - lo || 1)) * (H - top - 8 * u);
  const pts = series.map((p, i) => `${px(p.t).toFixed(1)},${py(sm[i]).toFixed(1)}`).join(' ');
  const alts = series.map((p) => p.altitude);
  const hasAlt = alts.filter((v) => v !== null).length > series.length / 2;
  const aMin = Math.min(...(alts.filter((v) => v !== null) as number[]));
  const aMax = Math.max(...(alts.filter((v) => v !== null) as number[]));
  const ay = (v: number) => H - (aMax > aMin ? 0.12 + 0.43 * ((v - aMin) / (aMax - aMin)) : 0.2) * H;
  let area = '';
  if (hasAlt) {
    area =
      `M0,${H} ` +
      series.map((p) => (p.altitude !== null ? `L${px(p.t).toFixed(1)},${ay(p.altitude).toFixed(1)}` : '')).join(' ') +
      ` L${inner},${H} Z`;
  }
  let bi = 0;
  sm.forEach((s, i) => {
    if (s > sm[bi]) bi = i;
  });
  const bx = series.length ? px(series[bi].t) : 0;
  const by = series.length ? py(sm[bi]) : 0;
  const labelLeft = bx > inner / 2;
  const sw = 3 * u;

  return (
    <Frame refEl={ref} u={u} width={width}>
      <Wordmark u={u} size={26} />
      <View style={{ height: 12 * u }} />
      <StatRow stats={[dist(a), pace(a), time(a)]} u={u} />
      <View
        style={{
          alignSelf: 'stretch',
          flexDirection: 'row',
          justifyContent: 'space-between',
          marginTop: 16 * u,
          marginBottom: 6 * u,
        }}
      >
        <Label text="PACE" u={u} />
        {a.elevationGainM != null && hasAlt ? (
          <Label text={`ELEVAÇÃO +${formatInt(a.elevationGainM)} M`} u={u} />
        ) : null}
      </View>
      <Svg width={inner} height={H}>
        {hasAlt && <Path d={area} fill="rgba(255,255,255,0.22)" />}
        <G transform={`translate(0, ${1.5 * u})`} opacity={0.45}>
          <Polyline
            points={pts}
            fill="none"
            stroke="#000"
            strokeWidth={sw + 2 * u}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </G>
        <Polyline
          points={pts}
          fill="none"
          stroke={colors.primary}
          strokeWidth={sw}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <Circle cx={bx} cy={by} r={4.5 * u} fill={colors.highlight} />
        <SvgText
          x={labelLeft ? bx - 9 * u : bx + 9 * u}
          y={by + 4 * u}
          textAnchor={labelLeft ? 'end' : 'start'}
          fontFamily={MONO}
          fontSize={11 * u}
          fill={colors.highlight}
        >
          {formatPaceFromSpeed(sm[bi] ?? null)}
        </SvgText>
      </Svg>
      <View
        style={{
          alignSelf: 'stretch',
          flexDirection: 'row',
          justifyContent: 'space-between',
          marginTop: 4 * u,
        }}
      >
        <Text style={[shadow(u), { fontFamily: MONO, fontSize: 10 * u, color: colors.text }]}>0</Text>
        <Text
          style={[shadow(u), { fontFamily: MONO, fontSize: 10 * u, color: colors.text }]}
        >{`${formatKm(a.distanceM)} KM`}</Text>
      </View>
    </Frame>
  );
});

// ---------- I · Zonas: tempo em cada zona de FC ----------

export const ZonesLayout = forwardRef<View, NewLayoutProps>(function ZonesLayout({ a, x, u, width }, ref) {
  // Só até a zona mais alta em que houve tempo (de Z1 em diante): corrida leve mostra Z1 e Z2.
  const all = x.hrZones ?? [];
  const allSecs = timeInHrZones(x.advanced?.hrSamples ?? [], all);
  const lastUsed = allSecs.reduce((last, v, i) => (v >= 30 ? i : last), allSecs.length - 1);
  const zones = all.slice(0, lastUsed + 1);
  const secs = allSecs.slice(0, lastUsed + 1);
  const tot = secs.reduce((s, v) => s + v, 0) || 1;
  const max = Math.max(...secs, 1);
  const sh = shadow(u);
  const rowH = Math.min(30, 230 / Math.max(zones.length, 1)) * u;
  return (
    <Frame refEl={ref} u={u} width={width} pad={26}>
      <Wordmark u={u} size={26} />
      <View style={{ height: 12 * u }} />
      <StatRow stats={[dist(a), { label: 'FC MÉDIA', value: formatInt(a.avgHr), unit: 'BPM' }, time(a)]} u={u} />
      <View
        style={{
          alignSelf: 'stretch',
          marginTop: 18 * u,
          marginBottom: 6 * u,
        }}
      >
        <Label text="ZONAS DE FC" u={u} />
      </View>
      {zones.map((z, i) => {
        const op = zones.length > 1 ? 0.25 + (0.75 * i) / (zones.length - 1) : 1;
        return (
          <View
            key={z.id}
            style={{
              alignSelf: 'stretch',
              flexDirection: 'row',
              alignItems: 'center',
              height: rowH,
            }}
          >
            <View style={{ width: 40 * u }}>
              <Label text={upper(z.id)} u={u} />
            </View>
            <View style={{ flex: 1, height: Math.min(16 * u, rowH - 10 * u) }}>
              <View
                style={{
                  width: `${(secs[i] / max) * 100}%`,
                  minWidth: secs[i] > 0 ? 2 * u : 0,
                  height: '100%',
                  borderRadius: 3 * u,
                  backgroundColor: colors.primary,
                  opacity: op,
                  shadowColor: '#000',
                  shadowOpacity: 0.45,
                  shadowRadius: 3 * u,
                  shadowOffset: { width: 0, height: 1 * u },
                }}
              />
            </View>
            <Text
              style={[
                sh,
                {
                  width: 52 * u,
                  textAlign: 'right',
                  fontFamily: DISPLAY,
                  fontSize: 22 * u,
                  color: colors.text,
                },
              ]}
            >
              {`${Math.round((secs[i] / tot) * 100)}%`}
            </Text>
            <Text
              style={[
                sh,
                {
                  width: 52 * u,
                  textAlign: 'right',
                  fontFamily: MONO,
                  fontSize: 11 * u,
                  color: 'rgba(255,255,255,0.8)',
                },
              ]}
            >
              {`${Math.round(secs[i] / 60)} MIN`}
            </Text>
          </View>
        );
      })}
    </Frame>
  );
});
