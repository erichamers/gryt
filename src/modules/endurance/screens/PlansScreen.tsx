import { Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, labelTag, spacing } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';
import { BackButton } from '../../../core/components/BackButton';
import PlanBars from '../components/PlanBars';
import { PLANS, perWeek, weekVolumes } from '../domain/plans';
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
            <Text style={styles.meta}>
              {p.weeks.length} SEMANAS · {perWeek(p)} TREINOS POR SEMANA
            </Text>
            <Text style={styles.chartLabel}>MINUTOS CORRENDO POR SEMANA</Text>
            <View style={{ marginTop: spacing.sm }}>
              <PlanBars values={weekVolumes(p)} height={44} gap={5} />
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
  chartLabel: { fontFamily: 'DMMono_400Regular', fontSize: 11, letterSpacing: 2, color: colors.primaryText, marginTop: spacing.md, ...labelTag },
  meta: { fontFamily: 'DMMono_400Regular', fontSize: 12, letterSpacing: 1, color: colors.textSubtle, marginTop: 4 },
}));
