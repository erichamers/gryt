import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { gifUrl, thumbUrl } from '../domain/catalog';

// Miniatura do exercício: primeiro quadro em JPG leve (cai para o GIF parado se faltar). Tocar abre a animação.
export default function ExerciseThumb({ id, size = 44, onPress }: { id: string; size?: number; onPress?: () => void }) {
  const [fallback, setFallback] = useState(false);
  const img = (
    <Image
      source={{ uri: fallback ? gifUrl(id) : thumbUrl(id) }}
      onError={() => setFallback(true)}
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
