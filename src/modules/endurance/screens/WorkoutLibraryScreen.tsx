import { useCallback, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../../../core/theme';
import WorkoutCard from '../components/WorkoutCard';
import { fetchWorkouts } from '../data/workouts';
import type { Workout } from '../domain/workout';
import { useTrainingContext } from '../hooks/useTrainingContext';
import type { EnduranceStackParamList } from '../navigation/types';

type Nav = NativeStackNavigationProp<EnduranceStackParamList, 'WorkoutLibrary'>;

// Aba Treinos: biblioteca de treinos salvos.
export default function WorkoutLibraryScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const ctx = useTrainingContext();
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      setWorkouts(await fetchWorkouts());
      setFailed(false);
    } catch (e) {
      console.warn('fetchWorkouts falhou', e);
      setFailed(true);
      setWorkouts((prev) => prev ?? []);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={{ paddingTop: spacing.lg, paddingBottom: spacing.xxxl }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}
      >
        <View style={styles.header}>
          <Text style={styles.title}>TREINOS</Text>
          <Pressable style={styles.plus} onPress={() => setAdding(true)} hitSlop={8}>
            <Ionicons name="add" size={26} color={colors.background} />
          </Pressable>
        </View>

        {workouts === null ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xxxl }} />
        ) : workouts.length === 0 ? (
          <Text style={styles.empty}>{failed ? 'Não foi possível carregar.' : 'Nenhum treino salvo.'}</Text>
        ) : (
          workouts.map((w) => (
            <View key={w.id} style={{ marginBottom: spacing.md }}>
              <WorkoutCard workout={w} ctx={ctx} onPress={() => navigation.navigate('WorkoutBuilder', { id: w.id })} />
            </View>
          ))
        )}
      </ScrollView>

      <Modal visible={adding} transparent animationType="slide" onRequestClose={() => setAdding(false)}>
        <View style={styles.fill}>
          <Pressable style={styles.backdrop} onPress={() => setAdding(false)} />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
            <View style={styles.handle} />
            <AddOption
              icon="add"
              label="Novo treino"
              onPress={() => {
                setAdding(false);
                navigation.navigate('WorkoutBuilder', {});
              }}
            />
            <View style={styles.divider} />
            <AddOption
              icon="download-outline"
              label="Importar"
              accent
              onPress={() => {
                setAdding(false);
                navigation.navigate('Import');
              }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

function AddOption({
  icon,
  label,
  accent,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  accent?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.option, pressed && { opacity: 0.6 }]}>
      <View style={styles.optionIcon}>
        <Ionicons name={icon} size={22} color={accent ? colors.primary : colors.text} />
      </View>
      <Text style={styles.optionText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.screenHorizontal,
    paddingTop: spacing.md,
  },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, alignSelf: 'center', marginBottom: spacing.md },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.lg },
  optionIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.background,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: { fontFamily: 'DMSans_400Regular', fontSize: 18, color: colors.text },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
  title: { fontFamily: 'BebasNeue_400Regular', fontSize: 44, letterSpacing: 1, color: colors.text },
  plus: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.textSubtle, marginTop: spacing.sm },
});
