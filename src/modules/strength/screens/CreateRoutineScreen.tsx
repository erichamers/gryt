import { Image } from 'expo-image';
import { useState, useRef } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ScrollView,
  TextInput,
  Alert,
  Keyboard,
  Modal,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { UserRoutine, UserRoutineExercise, RoutineSet, ExerciseTemplate } from '../types';
import { saveUserRoutine, updateUserRoutine } from '../data/storage';
import { EXERCISES, getExerciseById } from '../data/exercises';
import { colors, spacing, typography } from '../../../core/theme';
import { HomeStackParamList } from '../navigation/types';
import { ExercisePicker } from '../components/ExercisePicker';

type CreateRoutineRoute = RouteProp<{ CreateRoutine: { editingRoutine?: UserRoutine } }, 'CreateRoutine'>;

const DEFAULT_SET: RoutineSet = { weight: 0, reps: 10, restSeconds: 90 };

function formatRest(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s}s`;
  if (s === 0) return `${m}min`;
  return `${m}min ${s}s`;
}

export default function CreateRoutineScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const route = useRoute<CreateRoutineRoute>();
  const editingRoutine = route.params?.editingRoutine ?? null;

  const [name, setName] = useState(editingRoutine?.name ?? '');
  const [subtitle, setSubtitle] = useState(editingRoutine?.subtitle ?? '');
  const [exercises, setExercises] = useState<UserRoutineExercise[]>(editingRoutine?.exercises ?? []);
  const [showPicker, setShowPicker] = useState(false);
  const [showRestModal, setShowRestModal] = useState(false);
  const [editingRestIndex, setEditingRestIndex] = useState<number | null>(null);
  const [tempMinutes, setTempMinutes] = useState(1);
  const [tempSeconds, setTempSeconds] = useState(30);
  const nameInputRef = useRef<TextInput>(null);
  const subtitleInputRef = useRef<TextInput>(null);

  const isEditing = editingRoutine !== null;

  function openRestModal(exerciseIndex: number) {
    const current = exercises[exerciseIndex]?.sets[0]?.restSeconds ?? 90;
    setTempMinutes(Math.floor(current / 60));
    setTempSeconds(current % 60);
    setEditingRestIndex(exerciseIndex);
    setShowRestModal(true);
  }

  function confirmRest() {
    if (editingRestIndex === null) return;
    const total = tempMinutes * 60 + tempSeconds;
    setExercises((prev) => {
      const updated = [...prev];
      updated[editingRestIndex] = {
        ...updated[editingRestIndex],
        sets: updated[editingRestIndex].sets.map((s) => ({ ...s, restSeconds: total })),
      };
      return updated;
    });
    setShowRestModal(false);
    setEditingRestIndex(null);
  }

  function handlePickExercise(template: ExerciseTemplate) {
    nameInputRef.current?.blur();
    subtitleInputRef.current?.blur();
    setExercises((prev) => [
      ...prev,
      { exerciseTemplateId: template.id, name: template.name, sets: [{ ...DEFAULT_SET }] },
    ]);
    setShowPicker(false);
  }

  function updateSet(exerciseIndex: number, setIndex: number, field: keyof RoutineSet, value: string) {
    setExercises((prev) => {
      const updated = [...prev];
      const sets = [...updated[exerciseIndex].sets];
      sets[setIndex] = { ...sets[setIndex], [field]: parseFloat(value) || 0 };
      updated[exerciseIndex] = { ...updated[exerciseIndex], sets };
      return updated;
    });
  }

  function addSet(exerciseIndex: number) {
    setExercises((prev) => {
      const updated = [...prev];
      const sets = [...updated[exerciseIndex].sets];
      sets.push({ ...sets[sets.length - 1] });
      updated[exerciseIndex] = { ...updated[exerciseIndex], sets };
      return updated;
    });
  }

  function removeSet(exerciseIndex: number, setIndex: number) {
    setExercises((prev) => {
      const updated = [...prev];
      const sets = [...updated[exerciseIndex].sets];
      if (sets.length <= 1) return prev;
      sets.splice(setIndex, 1);
      updated[exerciseIndex] = { ...updated[exerciseIndex], sets };
      return updated;
    });
  }

  function updateNotes(exerciseIndex: number, value: string) {
    setExercises((prev) => {
      const updated = [...prev];
      updated[exerciseIndex] = { ...updated[exerciseIndex], notes: value };
      return updated;
    });
  }

  function removeExercise(index: number) {
    Alert.alert('Remover exercício?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Remover', style: 'destructive', onPress: () => setExercises((prev) => prev.filter((_, i) => i !== index)) },
    ]);
  }

  async function handleSave() {
    if (!name.trim()) { Alert.alert('Nome obrigatório', 'Dá um nome pro treino antes de salvar.'); return; }
    if (exercises.length === 0) { Alert.alert('Sem exercícios', 'Adiciona pelo menos um exercício.'); return; }

    const autoSubtitle = subtitle.trim() || [...new Set(exercises.map((e) => {
      const template = EXERCISES.find((t) => t.id === e.exerciseTemplateId);
      return template?.muscleGroup ?? '';
    }).filter(Boolean))].slice(0, 3).join(' · ');

    if (isEditing && editingRoutine) {
      await updateUserRoutine({ ...editingRoutine, name: name.trim(), subtitle: autoSubtitle, exercises });
    } else {
      await saveUserRoutine({ id: Date.now().toString(), name: name.trim(), subtitle: autoSubtitle, exercises, createdAt: new Date().toISOString() });
    }
    navigation.goBack();
  }

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backButton}>← Voltar</Text>
        </TouchableOpacity>
        <Text style={styles.screenTitle}>{isEditing ? 'Editar treino' : 'Novo treino'}</Text>
        <TouchableOpacity onPress={handleSave}>
          <Text style={styles.saveButton}>Salvar</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Nome do treino</Text>
        <TextInput ref={nameInputRef} style={styles.input} placeholder="ex: Treino A, Push Day..." placeholderTextColor={colors.textHint} value={name} onChangeText={setName} />

        <Text style={styles.label}>Descrição (opcional)</Text>
        <TextInput ref={subtitleInputRef} style={styles.input} placeholder="ex: Peito + Tríceps" placeholderTextColor={colors.textHint} value={subtitle} onChangeText={setSubtitle} />

        <Text style={styles.label}>Exercícios</Text>

        {exercises.map((ex, exerciseIndex) => {
          const currentRest = ex.sets[0]?.restSeconds ?? 90;
          return (
            <View key={exerciseIndex} style={styles.exerciseCard}>
              <View style={styles.exerciseHeader}>
                {(() => {
                  const gifUrl = getExerciseById(ex.exerciseTemplateId)?.gifUrl;
                  return gifUrl ? (
                    <Image source={{ uri: gifUrl }} style={styles.thumb} contentFit="contain" cachePolicy="disk" autoplay={false} />
                  ) : (
                    <View style={[styles.thumb, { backgroundColor: colors.surfaceAlt }]} />
                  );
                })()}
                <Text style={styles.exerciseName}>{ex.name}</Text>
                <TouchableOpacity onPress={() => removeExercise(exerciseIndex)}>
                  <Text style={styles.removeButton}>Remover</Text>
                </TouchableOpacity>
              </View>

              {/* Descanso */}
              <View style={styles.restRow}>
                <Text style={styles.restRowLabel}>Descanso</Text>
                <TouchableOpacity style={styles.restValue} onPress={() => openRestModal(exerciseIndex)}>
                  <Text style={styles.restValueText}>{formatRest(currentRest)}</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.setsHeader}>
                <View style={{ width: 20 }} />
                <Text style={styles.setsHeaderText}>Kg</Text>
                <Text style={styles.setsHeaderText}>Reps</Text>
                <View style={{ width: 32 }} />
              </View>

              {ex.sets.map((set, setIndex) => (
                <View key={setIndex} style={styles.setRow}>
                  <Text style={styles.setNumber}>{setIndex + 1}</Text>
                  <TextInput style={styles.setInput} value={String(set.weight)} onChangeText={(v) => updateSet(exerciseIndex, setIndex, 'weight', v)} keyboardType="numeric" selectTextOnFocus />
                  <TextInput style={styles.setInput} value={String(set.reps)} onChangeText={(v) => updateSet(exerciseIndex, setIndex, 'reps', v)} keyboardType="numeric" selectTextOnFocus />
                  <TouchableOpacity style={styles.removeSetButton} onPress={() => removeSet(exerciseIndex, setIndex)}>
                    <Text style={styles.removeSetText}>−</Text>
                  </TouchableOpacity>
                </View>
              ))}

              <TouchableOpacity style={styles.addSetButton} onPress={() => addSet(exerciseIndex)}>
                <Text style={styles.addSetText}>+ Adicionar série</Text>
              </TouchableOpacity>

              <TextInput style={styles.notesInput} placeholder="Observações (opcional)" placeholderTextColor={colors.textHint} value={ex.notes ?? ''} onChangeText={(v) => updateNotes(exerciseIndex, v)} />
            </View>
          );
        })}

        <TouchableOpacity style={styles.addButton} onPress={() => { Keyboard.dismiss(); setShowPicker(true); }}>
          <Text style={styles.addButtonText}>+ Adicionar exercício</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>

      <ExercisePicker visible={showPicker} onClose={() => setShowPicker(false)} onPick={handlePickExercise} />

      {/* Modal picker de descanso */}
      <Modal visible={showRestModal} transparent animationType="slide">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowRestModal(false)}>
          <TouchableOpacity activeOpacity={1} onPress={() => {}}>
            <View style={styles.modalContainer}>
              <Text style={styles.modalTitle}>Tempo de descanso</Text>
              <View style={styles.pickerRow}>
                <Picker
                  selectedValue={tempMinutes}
                  onValueChange={(v) => setTempMinutes(v)}
                  style={styles.picker}
                  itemStyle={styles.pickerItem}
                >
                  {Array.from({ length: 10 }, (_, i) => (
                    <Picker.Item key={i} label={`${i} min`} value={i} />
                  ))}
                </Picker>
                <Picker
                  selectedValue={tempSeconds}
                  onValueChange={(v) => setTempSeconds(v)}
                  style={styles.picker}
                  itemStyle={styles.pickerItem}
                >
                  {[0, 15, 30, 45].map((s) => (
                    <Picker.Item key={s} label={`${s} seg`} value={s} />
                  ))}
                </Picker>
              </View>
              <TouchableOpacity style={styles.confirmButton} onPress={confirmRest}>
                <Text style={styles.confirmButtonText}>Confirmar</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, paddingTop: spacing.screenTop, paddingHorizontal: spacing.screenHorizontal },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.xxl },
  backButton: { ...typography.label, color: colors.textSubtle },
  screenTitle: { ...typography.label, color: colors.text },
  saveButton: { ...typography.label, color: colors.primary, fontWeight: '600', width: 60, textAlign: 'right' },
  scroll: { flex: 1 },
  label: { ...typography.tiny, color: colors.textSubtle, marginBottom: spacing.sm, marginTop: spacing.lg, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { backgroundColor: colors.surface, color: colors.text, borderRadius: 10, padding: spacing.lg, fontSize: 15, borderWidth: 0.5, borderColor: colors.border },
  exerciseCard: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, marginBottom: 10, borderWidth: 0.5, borderColor: colors.border },
  exerciseHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md, gap: spacing.sm },
  exerciseName: { ...typography.label, color: colors.text, fontWeight: '600', flex: 1, marginRight: spacing.sm },
  removeButton: { ...typography.small, color: colors.danger },
  thumb: { width: 36, height: 36, borderRadius: 18, overflow: 'hidden', flexShrink: 0 },
  restRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.lg, marginTop: spacing.sm },
  restRowLabel: { ...typography.small, color: colors.textSubtle },
  restValue: {},
  restValueText: { ...typography.small, color: colors.textMuted },
  setsHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 6, paddingHorizontal: 2 },
  setsHeaderText: { flex: 1, ...typography.tiny, color: colors.textSubtle, textAlign: 'center' },
  setRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6, gap: spacing.xs },
  setNumber: { ...typography.small, color: colors.textSubtle, width: 20, textAlign: 'center' },
  setInput: { flex: 1, backgroundColor: colors.surfaceAlt, color: colors.text, borderRadius: 6, textAlign: 'center', paddingVertical: 6, fontSize: 13 },
  removeSetButton: { width: 32, alignItems: 'center', justifyContent: 'center' },
  removeSetText: { color: colors.danger, fontSize: 18, fontWeight: '300' },
  addSetButton: { paddingVertical: spacing.sm, alignItems: 'center', marginTop: spacing.xs, marginBottom: spacing.sm },
  addSetText: { ...typography.small, color: colors.primary },
  notesInput: { backgroundColor: colors.surfaceAlt, color: colors.text, borderRadius: 6, padding: spacing.sm, fontSize: 12 },
  addButton: { borderWidth: 0.5, borderColor: colors.primary, borderRadius: 12, paddingVertical: spacing.lg, alignItems: 'center', marginTop: spacing.sm },
  addButtonText: { ...typography.label, color: colors.primary },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalContainer: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: spacing.xl, paddingBottom: 48 },
  modalTitle: { ...typography.label, color: colors.text, textAlign: 'center', marginBottom: spacing.lg },
  pickerRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  picker: { width: 140, color: colors.text },
  pickerItem: { color: colors.text },
  confirmButton: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: spacing.lg, alignItems: 'center', marginTop: spacing.lg },
  confirmButtonText: { ...typography.label, color: '#000', fontWeight: '700' },
});