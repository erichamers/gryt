// src/components/ExercisePicker.tsx
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useState, useEffect } from 'react';
import {
  StyleSheet, Text, TouchableOpacity, View, TextInput,
  Modal, FlatList, KeyboardAvoidingView, Platform, ScrollView, Alert,
} from 'react-native';
import { Image } from 'expo-image';
import { ExerciseTemplate } from '../types';
import {
  ExerciseData, MUSCLE_GROUPS, searchExercises,
  getCustomExercises, saveCustomExercise, createCustomExercise,
} from '../data/exercises';
import { colors, spacing, typography } from '../../../core/theme';
import { ExerciseDetailModal } from './ExerciseDetailModal';

interface ExercisePickerProps {
  visible: boolean;
  onClose: () => void;
  onPick: (exercise: ExerciseTemplate) => void;
}

export function ExercisePicker({ visible, onClose, onPick }: ExercisePickerProps) {
  const [query, setQuery] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState('Todos');
  const [detailExercise, setDetailExercise] = useState<ExerciseData | null>(null);
  const [customExercises, setCustomExercises] = useState<ExerciseData[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMuscle, setNewMuscle] = useState('');
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (visible) {
      getCustomExercises().then(setCustomExercises);
    }
  }, [visible]);

  const filtered = searchExercises(query, customExercises).filter(
    (ex) => selectedMuscle === 'Todos' || ex.muscleGroup === selectedMuscle
  );

  function handleClose() {
    setQuery('');
    setSelectedMuscle('Todos');
    setDetailExercise(null);
    onClose();
  }

  function handlePick(exercise: ExerciseTemplate) {
    setQuery('');
    setSelectedMuscle('Todos');
    if (detailExercise) {
      setDetailExercise(null);
      setTimeout(() => onPick(exercise), 300);
    } else {
      onPick(exercise);
    }
  }

  async function handleCreateExercise() {
    if (!newName.trim()) {
      Alert.alert('Nome obrigatório', 'Dá um nome pro exercício.');
      return;
    }
    if (!newMuscle) {
      Alert.alert('Grupo muscular obrigatório', 'Seleciona o grupo muscular.');
      return;
    }
    const exercise = createCustomExercise(newName.trim(), newMuscle);
    await saveCustomExercise(exercise);
    const updated = await getCustomExercises();
    setCustomExercises(updated);
    setShowCreate(false);
    setNewName('');
    setNewMuscle('');
    handlePick(exercise);
  }

  const muscleOptions = MUSCLE_GROUPS.filter((m) => m !== 'Todos');

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen">
      <KeyboardAvoidingView
        style={[styles.container, { paddingTop: insets.top }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.topBar}>
          <TouchableOpacity onPress={handleClose}>
            <Text style={styles.cancel}>Cancelar</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Exercícios</Text>
          <TouchableOpacity onPress={() => setShowCreate(true)}>
            <Text style={styles.createBtn}>Criar</Text>
          </TouchableOpacity>
        </View>

        <TextInput
          style={styles.searchInput}
          placeholder="Buscar exercício..."
          placeholderTextColor={colors.textHint}
          value={query}
          onChangeText={setQuery}
          autoFocus
        />

        <View style={styles.filterRow}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterContent}
            keyboardShouldPersistTaps="handled"
          >
            {MUSCLE_GROUPS.map((muscle) => (
              <TouchableOpacity
                key={muscle}
                style={[styles.filterChip, selectedMuscle === muscle && styles.filterChipActive]}
                onPress={() => setSelectedMuscle(muscle)}
              >
                <Text style={[styles.filterChipText, selectedMuscle === muscle && styles.filterChipTextActive]}>
                  {muscle}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.exerciseRow}
              onPress={() => handlePick(item)}
              onLongPress={() => setDetailExercise(item)}
            >
              <View style={styles.thumb}>
                {item.gifUrl && !item.gifUrl.startsWith('gryt://') ? (
                  <Image source={{ uri: item.gifUrl }} style={styles.thumbImage} contentFit="contain" cachePolicy="disk" autoplay={false} />
                ) : (
                  <Image source={require('../../../../assets/exercise-placeholder.png')} style={styles.thumbImage} contentFit="contain" cachePolicy="memory" />
                )}
              </View>

              <View style={styles.exerciseInfo}>
                <Text style={styles.exerciseName}>{item.name}</Text>
                <Text style={styles.exerciseMeta}>
                  {item.targetLabel} · {item.isCustom ? 'Personalizado' : item.equipmentLabel}
                </Text>
              </View>

              {!item.isCustom && (
                <TouchableOpacity
                  style={styles.detailBtn}
                  onPress={() => setDetailExercise(item)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.detailBtnText}>ⓘ</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.addBtn}
                onPress={() => handlePick(item)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.addBtnText}>+</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          )}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={styles.empty}>Nenhum exercício encontrado.</Text>}
        />
      </KeyboardAvoidingView>

      <ExerciseDetailModal
        exercise={detailExercise}
        visible={!!detailExercise}
        onClose={() => setDetailExercise(null)}
        onAdd={(ex) => handlePick(ex)}
      />

      {/* Modal criar exercício */}
      <Modal visible={showCreate} animationType="slide" presentationStyle="pageSheet">
        <View style={styles.createContainer}>
          <View style={styles.createTopBar}>
            <TouchableOpacity onPress={() => { setShowCreate(false); setNewName(''); setNewMuscle(''); }}>
              <Text style={styles.cancel}>Cancelar</Text>
            </TouchableOpacity>
            <Text style={styles.title}>Novo exercício</Text>
            <View style={{ width: 60 }} />
          </View>

          <View style={styles.createContent}>
            <Text style={styles.createLabel}>Nome</Text>
            <TextInput
              style={styles.createInput}
              placeholder="ex: Leg Press Horizontal"
              placeholderTextColor={colors.textHint}
              value={newName}
              onChangeText={setNewName}
              autoFocus
            />

            <Text style={styles.createLabel}>Grupo muscular</Text>
            <ScrollView style={styles.muscleList} showsVerticalScrollIndicator={false}>
              {muscleOptions.map((muscle) => (
                <TouchableOpacity
                  key={muscle}
                  style={[styles.muscleOption, newMuscle === muscle && styles.muscleOptionActive]}
                  onPress={() => setNewMuscle(muscle)}
                >
                  <Text style={[styles.muscleOptionText, newMuscle === muscle && styles.muscleOptionTextActive]}>
                    {muscle}
                  </Text>
                  {newMuscle === muscle && <Text style={styles.muscleOptionCheck}>✓</Text>}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          <View style={styles.createFooter}>
            <TouchableOpacity style={styles.createSaveButton} onPress={handleCreateExercise}>
              <Text style={styles.createSaveButtonText}>Criar exercício</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.xl, paddingTop: spacing.xl, marginBottom: spacing.lg,
  },
  cancel: { ...typography.label, color: colors.textSubtle, minWidth: 60 },
  title: { ...typography.label, color: colors.text },
  createBtn: { ...typography.label, color: colors.primary, minWidth: 60, textAlign: 'right' },
  searchInput: {
    backgroundColor: colors.surface, color: colors.text, borderRadius: 10,
    padding: spacing.lg, fontSize: 15, marginHorizontal: spacing.xl,
    marginBottom: spacing.md, borderWidth: 0.5, borderColor: colors.border,
  },
  filterRow: { height: 44, marginBottom: spacing.sm },
  filterContent: { paddingHorizontal: spacing.xl, gap: spacing.sm, alignItems: 'center' },
  filterChip: { paddingHorizontal: spacing.lg, paddingVertical: 6, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 0.5, borderColor: colors.border },
  filterChipActive: { backgroundColor: colors.primaryDim, borderColor: colors.primaryBorder },
  filterChipText: { ...typography.small, color: colors.textSubtle },
  filterChipTextActive: { ...typography.small, color: colors.primary, fontWeight: '500' },
  exerciseRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, paddingHorizontal: spacing.xl, gap: spacing.md },
  thumb: { width: 48, height: 48, borderRadius: 8, backgroundColor: colors.surfaceAlt, overflow: 'hidden', flexShrink: 0 },
  thumbImage: { width: 48, height: 48 },
  exerciseInfo: { flex: 1 },
  exerciseName: { ...typography.body, color: colors.text, fontWeight: '500' },
  exerciseMeta: { ...typography.small, color: colors.textSubtle, marginTop: 2 },
  detailBtn: { paddingHorizontal: spacing.xs },
  detailBtnText: { color: colors.textSubtle, fontSize: 18 },
  addBtn: { paddingHorizontal: spacing.xs },
  addBtnText: { color: colors.primary, fontSize: 22, fontWeight: '300' },
  separator: { height: 0.5, backgroundColor: colors.border, marginHorizontal: spacing.xl },
  empty: { ...typography.small, color: colors.textSubtle, textAlign: 'center', marginTop: 40 },

  // Criar exercício
  createContainer: { flex: 1, backgroundColor: colors.background },
  createTopBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.xl, paddingTop: spacing.xl, paddingBottom: spacing.lg,
  },
  createContent: { flex: 1, paddingHorizontal: spacing.xl },
  createLabel: {
    ...typography.tiny, color: colors.textSubtle, textTransform: 'uppercase',
    letterSpacing: 0.5, marginBottom: spacing.sm, marginTop: spacing.lg,
  },
  createInput: {
    backgroundColor: colors.surface, color: colors.text, borderRadius: 10,
    padding: spacing.lg, fontSize: 15, borderWidth: 0.5, borderColor: colors.border,
  },
  muscleList: { flex: 1, marginTop: spacing.xs },
  muscleOption: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: spacing.md, borderBottomWidth: 0.5, borderBottomColor: colors.border,
  },
  muscleOptionActive: {},
  muscleOptionText: { ...typography.body, color: colors.textMuted },
  muscleOptionTextActive: { ...typography.body, color: colors.primary, fontWeight: '500' },
  muscleOptionCheck: { color: colors.primary, fontSize: 16 },
  createFooter: {
    padding: spacing.xl, borderTopWidth: 0.5, borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  createSaveButton: {
    backgroundColor: colors.primary, borderRadius: 12, paddingVertical: spacing.lg, alignItems: 'center',
  },
  createSaveButtonText: { ...typography.label, color: '#000', fontWeight: '700' },
});