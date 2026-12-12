import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../../../core/theme';
import { exerciseById, gifUrl, MUSCLE_LABEL } from '../domain/catalog';
import { BackButton } from '../../../core/components/BackButton';
import { themedStyles } from '../../../core/theme/themedStyles';

// Animação do exercício em tela cheia, com músculo, equipamento e execução. ‹ volta.
export default function ExerciseViewer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const ex = id ? exerciseById(id) : null;
  return (
    <Modal visible={!!ex} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={[styles.fill, { paddingTop: insets.top }]}>
        <View style={styles.topBar}>
          <BackButton onPress={onClose} />
        </View>
        {ex ? (
          <ScrollView
            contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxxl }}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.name}>{ex.name.toUpperCase()}</Text>
            <Text style={styles.meta}>
              {MUSCLE_LABEL[ex.target].toUpperCase()}
              {ex.equipment ? ` · ${ex.equipment.toUpperCase()}` : ''}
            </Text>
            <Image
              source={{ uri: gifUrl(ex.id) }}
              autoplay
              cachePolicy="disk"
              contentFit="contain"
              style={styles.gif}
            />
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

const styles = themedStyles(() => ({
  fill: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  topBar: { height: 48, justifyContent: 'center' },
  gif: {
    width: '100%',
    aspectRatio: 1,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
    borderRadius: 16,
    backgroundColor: '#fff',
  },
  name: {
    fontFamily: 'BebasNeue_400Regular',
    fontSize: 40,
    letterSpacing: 1,
    color: colors.text,
    marginTop: spacing.xs,
  },
  meta: {
    fontFamily: 'DMMono_400Regular',
    fontSize: 12,
    letterSpacing: 2,
    color: colors.primaryText,
    marginBottom: spacing.lg,
  },
  step: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  stepN: { fontFamily: 'DMMono_400Regular', fontSize: 14, color: colors.textSubtle, width: 16 },
  stepText: { flex: 1, fontFamily: 'DMSans_300Light', fontSize: 15, lineHeight: 22, color: colors.textMuted },
}));
