import { Pressable, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { gifUrl } from '../domain/catalog';

// Miniatura do exercício: primeiro quadro da animação, parado. Tocar abre a animação (onPress).
export default function ExerciseThumb({ id, size = 44, onPress }: { id: string; size?: number; onPress?: () => void }) {
  const img = (
    <Image
      source={{ uri: gifUrl(id) }}
      autoplay={false}
      cachePolicy="disk"
      contentFit="cover"
      style={[styles.img, { width: size, height: size, borderRadius: size * 0.2 }]}
    />
  );
  if (!onPress) return img;
  return (
    <Pressable onPress={onPress} hitSlop={6}>
      {img}
    </Pressable>
  );
}

// Cinza enquanto carrega (o GIF tem fundo branco).
const styles = StyleSheet.create({ img: { backgroundColor: '#1a1a1a' } });
