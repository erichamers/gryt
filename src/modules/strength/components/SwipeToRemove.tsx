import { useRef, type ReactNode } from 'react';
import { Pressable, Text } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { colors } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';

const WIDTH = 92;

// Série no treino: deslizar para a esquerda mostra "Remover" em vermelho (pedido do Eric, 17/12).
export default function SwipeToRemove(p: { enabled: boolean; onRemove: () => void; children: ReactNode }) {
  const ref = useRef<SwipeableMethods>(null);
  return (
    <Swipeable
      ref={ref}
      enabled={p.enabled}
      friction={1}
      rightThreshold={WIDTH / 2}
      overshootRight={false}
      renderRightActions={() => (
        <Pressable
          onPress={() => {
            // As linhas são por índice: fecha já, senão a linha seguinte herdaria o deslize.
            ref.current?.reset();
            p.onRemove();
          }}
          style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.text}>Remover</Text>
        </Pressable>
      )}
    >
      {p.children}
    </Swipeable>
  );
}

const styles = themedStyles(() => ({
  action: {
    width: WIDTH,
    backgroundColor: colors.danger,
    borderRadius: 8,
    marginVertical: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: '#FFFFFF' },
}));
