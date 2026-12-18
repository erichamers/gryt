import { useEffect } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { colors } from '../theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const SIZE = 22;
const STROKE = 2.5;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;

// Roda de carregamento do Gryt (opção "Arco"): trilho apagado e um arco que gira e estica,
// como o anel de progresso do relógio. Substitui o ActivityIndicator do sistema em todo o app.
// Mesmo uso: <Spinner color={colors.primaryText} />; no botão verde, color={colors.onPrimary}.
export function Spinner({ color, style }: { color?: string; style?: StyleProp<ViewStyle> }) {
  const c = color ?? colors.primaryText;
  // Trilho cinza nas telas; em cima de cor (botão verde, vermelho) é a própria cor apagada.
  const neutral = c === colors.primaryText || c === colors.text;
  const spin = useSharedValue(0);
  const len = useSharedValue(0.08);

  useEffect(() => {
    spin.value = withRepeat(withTiming(360, { duration: 1100, easing: Easing.linear }), -1, false);
    len.value = withRepeat(
      withSequence(
        withTiming(0.7, { duration: 700, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.08, { duration: 700, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
    return () => {
      cancelAnimation(spin);
      cancelAnimation(len);
    };
  }, [spin, len]);

  const rot = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));
  const arc = useAnimatedProps(() => ({ strokeDasharray: [len.value * C, C] }));

  return (
    <View style={[{ alignSelf: 'center', width: SIZE, height: SIZE }, style]}>
      <Svg width={SIZE} height={SIZE} style={{ position: 'absolute' }}>
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={R}
          fill="none"
          stroke={neutral ? colors.border : c}
          strokeOpacity={neutral ? 1 : 0.22}
          strokeWidth={STROKE}
        />
      </Svg>
      <Animated.View style={[{ width: SIZE, height: SIZE }, rot]}>
        <Svg width={SIZE} height={SIZE}>
          <AnimatedCircle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            fill="none"
            stroke={c}
            strokeWidth={STROKE}
            strokeLinecap="round"
            animatedProps={arc}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}
