// src/components/ExerciseDetailModal.tsx
// Modal de detalhe de exercício — GIF animado, tags, músculos secundários, instruções.
// onAdd é opcional — quando fornecido, mostra botão "Adicionar ao treino" no fundo.

import { StyleSheet, Text, TouchableOpacity, View, ScrollView, Modal } from 'react-native';
import { Image } from 'expo-image';
import { ExerciseData } from '../data/exercises';
import { colors, spacing, typography } from '../../../core/theme';

interface ExerciseDetailModalProps {
  exercise: ExerciseData | null;
  visible: boolean;
  onClose: () => void;
  onAdd?: (exercise: ExerciseData) => void;
}

export function ExerciseDetailModal({ exercise, visible, onClose, onAdd }: ExerciseDetailModalProps) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <View style={styles.container}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={onClose}>
            <Text style={styles.back}>← Voltar</Text>
          </TouchableOpacity>
          <View style={{ width: 60 }} />
        </View>

        {exercise && (
          <>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: onAdd ? 100 : 60 }}>
              {exercise.gifUrl && !exercise.gifUrl.startsWith('gryt://') && (
                <View style={styles.gifContainer}>
                  <Image
                    source={{ uri: exercise.gifUrl }}
                    style={styles.gif}
                    contentFit="contain"
                    cachePolicy="disk"
                    autoplay={true}
                  />
                </View>
              )}

              <View style={styles.content}>
                <Text style={styles.name}>{exercise.name}</Text>

                <View style={styles.tags}>
                  <View style={styles.tag}><Text style={styles.tagText}>{exercise.targetLabel}</Text></View>
                  <View style={styles.tag}><Text style={styles.tagText}>{exercise.equipmentLabel}</Text></View>
                  {exercise.difficultyLabel && (
                    <View style={styles.tag}><Text style={styles.tagText}>{exercise.difficultyLabel}</Text></View>
                  )}
                </View>

                {exercise.secondaryMuscles?.length > 0 && (
                  <>
                    <Text style={styles.sectionTitle}>Músculos secundários</Text>
                    <Text style={styles.secondary}>{exercise.secondaryMuscles.join(', ')}</Text>
                  </>
                )}

                {exercise.instructions?.length > 0 && (
                  <>
                    <Text style={styles.sectionTitle}>Execução</Text>
                    {exercise.instructions.map((step, i) => (
                      <View key={i} style={styles.step}>
                        <Text style={styles.stepNumber}>{i + 1}</Text>
                        <Text style={styles.stepText}>{step}</Text>
                      </View>
                    ))}
                  </>
                )}
              </View>
            </ScrollView>

            {onAdd && (
              <View style={styles.footer}>
                <TouchableOpacity style={styles.addButton} onPress={() => onAdd(exercise)}>
                  <Text style={styles.addButtonText}>+ Adicionar ao treino</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
  },
  back: { ...typography.label, color: colors.textSubtle, minWidth: 80 },
  gifContainer: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gif: { width: '100%', height: '100%' },
  content: { padding: spacing.xl },
  name: { ...typography.appTitle, color: colors.text, marginBottom: spacing.md },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.xl },
  tag: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderWidth: 0.5,
    borderColor: colors.border,
  },
  tagText: { ...typography.small, color: colors.textSubtle },
  sectionTitle: {
    ...typography.tiny,
    color: colors.textSubtle,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: spacing.md,
    marginTop: spacing.lg,
  },
  secondary: { ...typography.small, color: colors.textMuted, lineHeight: 20 },
  step: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  stepNumber: { ...typography.small, color: colors.primary, fontWeight: '700', width: 20, marginTop: 1 },
  stepText: { ...typography.small, color: colors.textMuted, flex: 1, lineHeight: 20 },
  footer: {
    padding: spacing.xl,
    borderTopWidth: 0.5,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  addButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: spacing.lg,
    alignItems: 'center',
  },
  addButtonText: { ...typography.label, color: '#000', fontWeight: '700' },
});