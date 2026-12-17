import { useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { colors } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';

const WIDTH = 64;

// Só uma série aberta por vez: abrir outra fecha a anterior.
let openRow: SwipeableMethods | null = null;

// Série no treino: deslizar para a esquerda mostra a lixeira sobre o vermelho (pedido do Eric, 17/12).
export default function SwipeToRemove(p: { enabled: boolean; onRemove: () => void; children: ReactNode }) {
  const ref = useRef<SwipeableMethods>(null);
  // No Android, a caixa onde o dedo começou o deslize fica presa e perde o valor em cinza;
  // remontar a linha ao abrir/fechar devolve o estado normal.
  const [rev, setRev] = useState(0);
  return (
    <Swipeable
      ref={ref}
      enabled={p.enabled}
      friction={1}
      rightThreshold={WIDTH / 2}
      overshootRight={false}
      onSwipeableOpenStartDrag={() => {
        if (openRow && openRow !== ref.current) openRow.close();
      }}
      onSwipeableWillOpen={() => {
        if (openRow && openRow !== ref.current) openRow.close();
        openRow = ref.current;
      }}
      onSwipeableOpen={() => setRev((r) => r + 1)}
      onSwipeableClose={() => {
        if (openRow === ref.current) openRow = null;
        setRev((r) => r + 1);
      }}
      renderRightActions={() => (
        <Pressable
          onPress={() => {
            // As linhas são por índice: fecha já, senão a linha seguinte herdaria o deslize.
            ref.current?.reset();
            if (openRow === ref.current) openRow = null;
            setRev((r) => r + 1);
            p.onRemove();
          }}
          style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]}
        >
          <Ionicons name="trash-outline" size={22} color="#FFFFFF" />
        </Pressable>
      )}
    >
      <View key={rev}>{p.children}</View>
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
}));
