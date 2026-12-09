import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../../../core/theme';
import { exerciseById, gifUrl, MUSCLE_LABEL } from '../domain/catalog';

// Animação do exercício em tela cheia, com músculo, equipamento e execução. ‹ volta.
export default function ExerciseViewer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const ex = id ? exerciseById(id) : null;
  return (
    <Modal visible={!!ex} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={[styles.fill, { paddingTop: insets.top }]}>
        <View style={styles.topBar}>
          <Pressable onPress={onClose} hitSlop={12} style={styles.back}>
            <Text style={styles.backText}>‹</Text>
          </Pressable>
        </View>
        {ex ? (
          <ScrollView
            contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxxl }}
            showsVerticalScrollIndicator={false}
          >
            <Image
              source={{ uri: gifUrl(ex.id) }}
              autoplay
              cachePolicy="disk"
              contentFit="contain"
              style={styles.gif}
            />
            <Text style={styles.name}>{ex.name.toUpperCase()}</Text>
            <Text style={styles.meta}>
              {MUSCLE_LABEL[ex.target].toUpperCase()}
              {ex.equipment ? ` · ${ex.equipment.toUpperCase()}` : ''}
            </Text>
            {ex.instructions.map((s, i) => (
              <View key={i} style={styles.step}>
                <Text style={styles.stepN}>{i + 1}</Text>
                <Text style={styles.stepText}>{s}</Text>
              </View>
            ))}
          </ScrollView>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  topBar: { height: 48, justifyContent: 'center' },
  back: { width: 40, height: 40, justifyContent: 'center' },
  backText: { fontSize: 34, lineHeight: 38, color: colors.text },
  gif: { width: '100%', aspectRatio: 1, borderRadius: 16, backgroundColor: '#fff' },
  name: {
    fontFamily: 'BebasNeue_400Regular',
    fontSize: 34,
    letterSpacing: 1,
    color: colors.text,
    marginTop: spacing.lg,
  },
  meta: {
    fontFamily: 'DMMono_400Regular',
    fontSize: 12,
    letterSpacing: 2,
    color: colors.primary,
    marginBottom: spacing.lg,
  },
  step: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  stepN: { fontFamily: 'DMMono_400Regular', fontSize: 14, color: colors.textSubtle, width: 16 },
  stepText: { flex: 1, fontFamily: 'DMSans_300Light', fontSize: 15, lineHeight: 22, color: colors.textMuted },
});
