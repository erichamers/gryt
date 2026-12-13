import { Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, spacing } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';
import { BackButton } from '../../../core/components/BackButton';
import { Total } from './WorkoutBuilderScreen';
import { PLANS, planTotalSeconds, planWorkoutCount } from '../domain/plans';
import type { EnduranceStackParamList } from '../navigation/types';

type Nav = NativeStackNavigationProp<EnduranceStackParamList, 'Plans'>;

// Planos prontos: lista dos planos que o Gryt oferece.
export default function PlansScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <BackButton onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxxl }} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>PLANOS PRONTOS</Text>
        {PLANS.map((p) => (
          <Pressable
            key={p.id}
            onPress={() => navigation.navigate('Plan', { id: p.id })}
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}
          >
            <Text style={styles.name}>{p.name.toUpperCase()}</Text>
            <View style={styles.stats}>
              <Total label="SEMANAS" value={String(p.weeks.length)} />
              <Total label="TREINOS" value={`${planWorkoutCount(p)}`} />
              <Total label="TEMPO" value={`~${Math.round(planTotalSeconds(p) / 3600)} h`} />
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  title: { ...headings.screenTitle, marginBottom: spacing.lg },
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, marginBottom: spacing.md },
  name: { fontFamily: 'BebasNeue_400Regular', fontSize: 34, letterSpacing: 1, color: colors.text, lineHeight: 36 },
  stats: { flexDirection: 'row', marginTop: spacing.md },
}));
