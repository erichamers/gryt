import { ExerciseTemplate, MuscleGroup, Equipment } from '../types';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Dataset bundlado — 292 exercícios curados. GIFs no Cloudflare R2.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const RAW = require('./exercises.json') as RawExercise[];

const R2_BASE = 'https://pub-9814bad083004175811888db2045da5c.r2.dev';

interface RawExercise {
  id: string;
  name: string;
  bodyPart: string;
  target: string;
  equipment: string;
  difficulty: string;
  category: string;
  secondaryMuscles: string[];
  instructions: string[];
  description: string;
}

export interface ExerciseData extends ExerciseTemplate {
  gifUrl: string;
  bodyPart: string;
  bodyPartLabel: string;
  target: string;
  targetLabel: string;
  equipmentLabel: string;
  difficultyLabel: string | null;
  categoryLabel: string | null;
  secondaryMuscles: string[];
  instructions: string[];
  description: string;
  isCustom?: boolean;
}

// ── Label maps ───────────────────────────────────────────────────────────────

const BODY_PART_LABELS: Record<string, string> = {
  back: 'Costas',
  cardio: 'Cardio',
  chest: 'Peito',
  'lower arms': 'Antebraços',
  'lower legs': 'Pernas',
  neck: 'Pescoço',
  shoulders: 'Ombros',
  'upper arms': 'Braços',
  'upper legs': 'Coxas',
  waist: 'Abdômen',
};

const TARGET_LABELS: Record<string, string> = {
  abductors: 'Abdutores',
  abs: 'Abdômen',
  adductors: 'Adutores',
  biceps: 'Bíceps',
  calves: 'Panturrilha',
  'cardiovascular system': 'Cardio',
  delts: 'Ombros',
  forearms: 'Antebraços',
  glutes: 'Glúteo',
  hamstrings: 'Isquiotibiais',
  lats: 'Dorsais',
  pectorals: 'Peito',
  quads: 'Quadríceps',
  'serratus anterior': 'Serrátil',
  spine: 'Coluna',
  traps: 'Trapézio',
  triceps: 'Tríceps',
  'upper back': 'Costas Superiores',
};

const EQUIPMENT_LABELS: Record<string, string> = {
  barbell: 'Barra',
  'body weight': 'Peso Corporal',
  cable: 'Cabo',
  dumbbell: 'Haltere',
  'ez barbell': 'Barra EZ',
  kettlebell: 'Kettlebell',
  'leverage machine': 'Máquina',
  'smith machine': 'Smith',
  weighted: 'Com Peso',
};

const DIFFICULTY_LABELS: Record<string, string> = {
  beginner: 'Iniciante',
  intermediate: 'Intermediário',
  advanced: 'Avançado',
};

// ── Helpers ──────────────────────────────────────────────────────────────────

function toTitleCase(str: string): string {
  const minor = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'in', 'on', 'at', 'to', 'with', 'for', 'v.']);
  return str
    .split(' ')
    .map((word, i) => {
      const clean = word.replace(/^\(/, '').replace(/\)$/, '');
      const cap =
        minor.has(clean.toLowerCase()) && i !== 0
          ? word.toLowerCase()
          : word.charAt(0).toUpperCase() + word.slice(1);
      return cap;
    })
    .join(' ');
}

function toExerciseData(raw: RawExercise): ExerciseData {
  const gifUrl = `${R2_BASE}/${raw.id}.gif`;
  const targetLabel = TARGET_LABELS[raw.target] ?? raw.target;
  const equipmentLabel = EQUIPMENT_LABELS[raw.equipment] ?? raw.equipment;
  const bodyPartLabel = BODY_PART_LABELS[raw.bodyPart] ?? raw.bodyPart;
  const difficultyLabel = raw.difficulty ? (DIFFICULTY_LABELS[raw.difficulty] ?? raw.difficulty) : null;

  return {
    id: raw.id,
    name: toTitleCase(raw.name),
    aliases: [],
    muscleGroup: targetLabel as MuscleGroup,
    equipment: raw.equipment as Equipment,
    imageUrl: gifUrl,
    gifUrl,
    bodyPart: raw.bodyPart,
    bodyPartLabel,
    target: raw.target,
    targetLabel,
    equipmentLabel,
    difficultyLabel,
    categoryLabel: raw.category ?? null,
    secondaryMuscles: raw.secondaryMuscles ?? [],
    instructions: raw.instructions ?? [],
    description: raw.description ?? '',
  };
}

export const EXERCISES: ExerciseData[] = RAW.map(toExerciseData);

// ── Exercícios customizados (AsyncStorage) ───────────────────────────────────

const CUSTOM_EXERCISES_KEY = 'gryt_custom_exercises';

export async function getCustomExercises(): Promise<ExerciseData[]> {
  try {
    const data = await AsyncStorage.getItem(CUSTOM_EXERCISES_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export async function saveCustomExercise(exercise: ExerciseData): Promise<void> {
  try {
    const existing = await getCustomExercises();
    await AsyncStorage.setItem(CUSTOM_EXERCISES_KEY, JSON.stringify([...existing, exercise]));
  } catch (e) {
    console.error('Erro ao salvar exercício customizado:', e);
  }
}

export async function deleteCustomExercise(id: string): Promise<void> {
  try {
    const existing = await getCustomExercises();
    await AsyncStorage.setItem(
      CUSTOM_EXERCISES_KEY,
      JSON.stringify(existing.filter((e) => e.id !== id))
    );
  } catch (e) {
    console.error('Erro ao deletar exercício customizado:', e);
  }
}

export function createCustomExercise(name: string, muscleGroup: string): ExerciseData {
  return {
    id: `custom_${Date.now()}`,
    name,
    aliases: [],
    muscleGroup: muscleGroup as MuscleGroup,
    equipment: 'custom' as Equipment,
    imageUrl: '',
    gifUrl: 'gryt://placeholder',
    bodyPart: muscleGroup,
    bodyPartLabel: muscleGroup,
    target: muscleGroup,
    targetLabel: muscleGroup,
    equipmentLabel: 'Personalizado',
    difficultyLabel: null,
    categoryLabel: null,
    secondaryMuscles: [],
    instructions: [],
    description: '',
    isCustom: true,
  };
}

// ── Busca ────────────────────────────────────────────────────────────────────

export function searchExercises(query: string, customExercises: ExerciseData[] = []): ExerciseData[] {
  const all = [...EXERCISES, ...customExercises];
  if (!query || query.trim() === '') return all;

  const words = query.toLowerCase().trim().split(/\s+/);
  return all.filter((ex) => {
    const haystack = [
      ex.name,
      ex.target,
      ex.targetLabel,
      ex.bodyPartLabel,
      ex.equipmentLabel,
      ex.equipment,
    ]
      .join(' ')
      .toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

export function getExercisesByMuscle(muscle: string, customExercises: ExerciseData[] = []): ExerciseData[] {
  const all = [...EXERCISES, ...customExercises];
  if (muscle === 'Todos') return all;
  return all.filter((ex) => ex.targetLabel === muscle);
}

export function getExerciseById(id: string, customExercises: ExerciseData[] = []): ExerciseData | undefined {
  return [...EXERCISES, ...customExercises].find((ex) => ex.id === id);
}

export const MUSCLE_GROUPS: string[] = [
  'Todos',
  ...Array.from(new Set(EXERCISES.map((ex) => ex.targetLabel))).sort(),
];