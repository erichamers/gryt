import { forwardRef } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, G, Mask, Path, Rect, Text as SvgText } from 'react-native-svg';
import { darkColors as colors } from '../../../core/theme';
import { DISPLAY } from '../../../core/share/ShareParts';
import { RECORD_LABEL, type RecordDistance } from '../domain/bestEfforts';
import { formatRecordTime } from '../domain/records';

// Carimbo de recorde pessoal (imagem própria de compartilhar, fundo transparente): carimbo de borracha
// redondo em laranja, "RECORDE PESSOAL" no arco de cima, estrelas embaixo, a distância e o tempo no meio.
// O desgaste da tinta é uma máscara de riscos e pontos (sempre igual para a mesma distância).
// Desenhado num quadro de 180 e escalado.

const MEDIUM = 'DMMono_500Medium';
const ORANGE = colors.highlight;
const C = 90;
const STAR = 'M0,-1 L0.29,-0.4 L0.95,-0.31 L0.48,0.15 L0.59,0.81 L0,0.5 L-0.59,0.81 L-0.48,0.15 L-0.95,-0.31 L-0.29,-0.4Z';

/** Pseudoaleatório com semente (o desgaste não muda entre a prévia e a imagem final). */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function wear(seed: number) {
  const r = rng(seed);
  const dots: { x: number; y: number; r: number }[] = [];
  const scratches: { x: number; y: number; w: number; h: number; a: number }[] = [];
  for (let i = 0; i < 160; i++) {
    const ang = r() * Math.PI * 2;
    const rad = Math.sqrt(r()) * 88;
    dots.push({ x: C + Math.cos(ang) * rad, y: C + Math.sin(ang) * rad, r: 0.3 + r() * r() * 1.6 });
  }
  for (let i = 0; i < 26; i++) {
    const ang = r() * Math.PI * 2;
    const rad = Math.sqrt(r()) * 86;
    scratches.push({ x: C + Math.cos(ang) * rad, y: C + Math.sin(ang) * rad, w: 4 + r() * 12, h: 0.5 + r() * 0.9, a: -30 + r() * 60 });
  }
  return { dots, scratches };
}

/** Letras de `text` distribuídas no arco de cima (centro em -90°), de pé para fora. */
function arcLetters(text: string, radius: number, fs: number, spacing: number) {
  const widths = [...text].map((ch) => (ch === ' ' ? fs * 0.25 : fs * 0.42) + spacing);
  const total = widths.reduce((a, b) => a + b, 0) - spacing;
  let pos = -total / 2;
  return [...text].map((ch, i) => {
    const mid = pos + (widths[i] - spacing) / 2;
    pos += widths[i];
    return { ch, deg: (mid / radius) * (180 / Math.PI) };
  });
}

type Props = { distance: RecordDistance; seconds: number; width: number };

const RpStamp = forwardRef<View, Props>(function RpStamp({ distance, seconds, width }, ref) {
  const u = width / 360;
  const S = 290 * u;
  const { dots, scratches } = wear(Math.round(distance));
  const letters = arcLetters('RECORDE PESSOAL', 58, 19, 3);
  const stars = [
    { a: -40, s: 6 },
    { a: -20, s: 7.5 },
    { a: 0, s: 9 },
    { a: 20, s: 7.5 },
    { a: 40, s: 6 },
  ];

  const ink = (shade: boolean) => {
    const fill = shade ? '#000' : ORANGE;
    return (
      <G key={shade ? 's' : 'f'} mask="url(#wear)" opacity={shade ? 0.35 : 1} transform={shade ? 'translate(0, 1.2)' : undefined}>
        <Circle cx={C} cy={C} r={82} fill="none" stroke={fill} strokeWidth={6} />
        <Circle cx={C} cy={C} r={74} fill="none" stroke={fill} strokeWidth={2} />
        <Circle cx={C} cy={C} r={46} fill="none" stroke={fill} strokeWidth={2} />
        {letters.map((l, i) => (
          <G key={i} transform={`rotate(${l.deg} ${C} ${C})`}>
            <SvgText x={C} y={C - 58} fontFamily={DISPLAY} fontSize={19} fill={fill} textAnchor="middle">
              {l.ch}
            </SvgText>
          </G>
        ))}
        <Circle cx={C - 63} cy={C} r={2.5} fill={fill} />
        <Circle cx={C + 63} cy={C} r={2.5} fill={fill} />
        {stars.map((st) => {
          const t = (st.a * Math.PI) / 180;
          return (
            <Path
              key={st.a}
              d={STAR}
              fill={fill}
              transform={`translate(${C + 60 * Math.sin(t)}, ${C + 60 * Math.cos(t) + 1}) rotate(${-st.a}) scale(${st.s})`}
            />
          );
        })}
        <SvgText x={C} y={C + 10} fontFamily={DISPLAY} fontSize={50} letterSpacing={1} fill={fill} textAnchor="middle">
          {RECORD_LABEL[distance]}
        </SvgText>
        <SvgText x={C} y={C + 29} fontFamily={MEDIUM} fontSize={seconds >= 3600 ? 13 : 15} letterSpacing={1.5} fill={fill} textAnchor="middle">
          {formatRecordTime(seconds)}
        </SvgText>
      </G>
    );
  };

  return (
    <View ref={ref} collapsable={false} style={{ width, paddingVertical: 30 * u, alignItems: 'center' }}>
      <Svg width={S} height={S} viewBox="0 0 180 180" style={{ transform: [{ rotate: '-8deg' }] }}>
        <Defs>
          <Mask id="wear" maskUnits="userSpaceOnUse" x="0" y="0" width="180" height="180">
            <Rect x="0" y="0" width="180" height="180" fill="#fff" />
            {dots.map((d, i) => (
              <Circle key={`d${i}`} cx={d.x} cy={d.y} r={d.r} fill="#000" />
            ))}
            {scratches.map((s, i) => (
              <Rect
                key={`s${i}`}
                x={s.x - s.w / 2}
                y={s.y - s.h / 2}
                width={s.w}
                height={s.h}
                rx={s.h / 2}
                fill="#000"
                transform={`rotate(${s.a} ${s.x} ${s.y})`}
              />
            ))}
          </Mask>
        </Defs>
        {ink(true)}
        {ink(false)}
      </Svg>
    </View>
  );
});

export default RpStamp;
