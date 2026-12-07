import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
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
          <Pressable style={styles.plus} onPress={() => navigation.navigate('WorkoutBuilder', {})} hitSlop={8}>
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
    </View>
  );
}

const styles = StyleSheet.create({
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
