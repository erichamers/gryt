import { useEffect, useState } from 'react';
import { Platform, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { colors } from '../theme';

// Roda de carregamento do Gryt (opção "Marca G", Eric 18/12): anel apagado com um arco que gira.
// Com `mark` (tela ou lista inteira carregando) o G do Gryt pulsa no meio; em botão e linha, só o anel.
// Substitui o ActivityIndicator do sistema em todo o app. No botão verde: color={colors.onPrimary}.
// Com `mark` só aparece se o carregamento passar de MARK_DELAY ms (Eric, 18/12: nada de roda em load curto);
// até lá ocupa o mesmo espaço vazio, para a tela não pular. No botão aparece na hora (confirma o toque).
const MARK_DELAY = 600;
export function Spinner({
  color,
  mark,
  onFill,
  style,
}: {
  color?: string;
  mark?: boolean;
  /** Sobre cor (botão verde, vermelho, login): trilho vira a própria cor apagada, não o cinza da tela. */
  onFill?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = color ?? colors.primaryText;
  const size = mark ? 48 : 22;
  const stroke = mark ? 3 : 2.5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const neutral = !onFill;

  const [visible, setVisible] = useState(!mark);
  useEffect(() => {
    if (visible) return;
    const t = setTimeout(() => setVisible(true), MARK_DELAY);
    return () => clearTimeout(t);
  }, [visible]);

  const spin = useSharedValue(0);
  const pulse = useSharedValue(1);
  useEffect(() => {
    spin.value = withRepeat(withTiming(360, { duration: 1000, easing: Easing.linear }), -1, false);
    pulse.value = withRepeat(
      withSequence(
        withTiming(0.5, { duration: 700, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 700, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
    return () => {
      cancelAnimation(spin);
      cancelAnimation(pulse);
    };
  }, [spin, pulse]);

  const rot = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));
  const fade = useAnimatedStyle(() => ({ opacity: pulse.value }));

  if (!visible) return <View style={[{ alignSelf: 'center', width: size, height: size }, style]} />;

  return (
    <View style={[{ alignSelf: 'center', width: size, height: size }, style]}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={neutral ? colors.border : c}
          strokeOpacity={neutral ? 1 : 0.22}
          strokeWidth={stroke}
        />
      </Svg>
      <Animated.View style={[{ width: size, height: size }, rot]}>
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={c}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={[circ * 0.28, circ]}
          />
        </Svg>
      </Animated.View>
      {mark && (
        <Animated.View
          style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }, fade]}
        >
          <Text style={{ fontFamily: 'BebasNeue_400Regular', fontSize: 27, lineHeight: 30, color: c, marginTop: Platform.OS === 'android' ? 3 : 5 }}>G</Text>
        </Animated.View>
      )}
    </View>
  );
}
