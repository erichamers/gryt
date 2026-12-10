import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { colors } from '../../../core/theme';
import { gifUrl, thumbUrl } from '../domain/catalog';

// Miniatura do exercício: primeiro quadro em WebP leve, com fundo transparente (cai para o GIF parado se faltar).
// `framed` põe a figura num quadrado escuro (cartões da biblioteca). Tocar abre a animação.
export default function ExerciseThumb({
  id,
  size = 44,
  framed = false,
  onPress,
}: {
  id: string;
  size?: number;
  framed?: boolean;
  onPress?: () => void;
}) {
  const [fallback, setFallback] = useState(false);
  const radius = size * 0.2;
  const img = (
    <Image
      source={{ uri: fallback ? gifUrl(id) : thumbUrl(id) }}
      onError={() => setFallback(true)}
      autoplay={false}
      cachePolicy="disk"
      contentFit="contain"
      style={{ width: size, height: size, borderRadius: fallback ? radius : 0 }}
    />
  );
  const body = framed ? <View style={[styles.frame, { borderRadius: radius }]}>{img}</View> : img;
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} hitSlop={6}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({ frame: { backgroundColor: colors.surfaceAlt, overflow: 'hidden' } });
