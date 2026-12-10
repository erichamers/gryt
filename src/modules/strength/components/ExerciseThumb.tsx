import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { gifUrl, thumbUrl } from '../domain/catalog';

// Miniatura do exercício: primeiro quadro em WebP leve (cai para o GIF parado se faltar), sempre num
// quadrado branco arredondado: o desenho do ExerciseDB é feito para fundo branco e no escuro as sombras
// somem e a figura fica apagada. Mesmo fundo da animação (ExerciseViewer). Tocar abre a animação.
export default function ExerciseThumb({
  id,
  size = 44,
  onPress,
}: {
  id: string;
  size?: number;
  onPress?: () => void;
}) {
  const [fallback, setFallback] = useState(false);
  const inset = Math.round(size * 0.06);
  const body = (
    <View style={[styles.frame, { width: size, height: size, borderRadius: size * 0.2, padding: inset }]}>
      <Image
        source={{ uri: fallback ? gifUrl(id) : thumbUrl(id) }}
        onError={() => setFallback(true)}
        autoplay={false}
        cachePolicy="disk"
        contentFit="contain"
        style={styles.img}
      />
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} hitSlop={6}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: { backgroundColor: '#fff', overflow: 'hidden' },
  img: { flex: 1 },
});
