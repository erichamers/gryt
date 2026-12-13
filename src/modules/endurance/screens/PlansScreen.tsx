import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors, darkColors, headings, spacing } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';
import { BackButton } from '../../../core/components/BackButton';
import { PLANS, planTotalSeconds, planWorkoutCount } from '../domain/plans';
import { Total } from './WorkoutBuilderScreen';
import type { EnduranceStackParamList } from '../navigation/types';

type Nav = NativeStackNavigationProp<EnduranceStackParamList, 'Plans'>;

// Foto de cada plano (recortes 900×386).
const IMAGES: Record<string, number> = {
  '0-5k': require('../../../../assets/plans/0-5k.jpg'),
  '5-10k': require('../../../../assets/plans/5-10k.jpg'),
};

// Planos prontos: o que são, e um card por plano com foto, nível, descrição, método e resumo.
export default function PlansScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <BackButton onPress={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxxl }} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>PLANOS PRONTOS</Text>
        <Text style={styles.intro}>
          Planos montados pelo Gryt com métodos conhecidos. Você escolhe os dias, o Gryt agenda todos os treinos no
          calendário e manda para o relógio.
        </Text>
        {PLANS.map((p) => (
          <Pressable
            key={p.id}
            onPress={() => navigation.navigate('Plan', { id: p.id })}
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}
          >
            <View style={styles.photo}>
              <Image source={IMAGES[p.id]} style={styles.photoImg} resizeMode="cover" />
              {/* A foto escurece embaixo, onde fica o nome (escuro nos dois temas; no claro o corpo do card começa em corte reto). */}
              <Svg style={styles.photoFade} width="100%" height="100%">
                <Defs>
                  <LinearGradient id={`fade-${p.id}`} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor="#000" stopOpacity={0.05} />
                    <Stop offset="0.5" stopColor="#000" stopOpacity={0.25} />
                    <Stop offset="1" stopColor={darkColors.surface} stopOpacity={1} />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="100%" height="100%" fill={`url(#fade-${p.id})`} />
              </Svg>
              <Text style={styles.level}>{p.level}</Text>
              <Text style={styles.name}>{p.name.toUpperCase()}</Text>
            </View>
            <View style={styles.body}>
              <Text style={styles.desc}>{p.description}</Text>
              <Text style={styles.method}>{p.method.toUpperCase()}</Text>
              <View style={styles.stats}>
                <Total label="SEMANAS" value={String(p.weeks.length)} />
                <Total label="TREINOS" value={String(planWorkoutCount(p))} />
                <Total label="TEMPO" value={`~${Math.round(planTotalSeconds(p) / 3600)} h`} />
              </View>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const mono = 'DMMono_400Regular';

const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  title: { ...headings.screenTitle, marginBottom: spacing.sm },
  intro: { fontFamily: 'DMSans_300Light', fontSize: 16, lineHeight: 23, color: colors.textMuted, marginBottom: spacing.lg },
  card: { backgroundColor: colors.surface, borderRadius: 14, overflow: 'hidden', marginBottom: spacing.md },
  photo: { height: 150, justifyContent: 'flex-end' },
  photoImg: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, width: '100%', height: '100%' },
  photoFade: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  // Sobre a foto: etiqueta neon e nome branco nos dois temas.
  level: {
    position: 'absolute',
    top: 14,
    left: spacing.lg,
    fontFamily: mono,
    fontSize: 11,
    letterSpacing: 2,
    color: darkColors.onPrimary,
    backgroundColor: darkColors.primary,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 4,
    overflow: 'hidden',
  },
  name: {
    fontFamily: 'BebasNeue_400Regular',
    fontSize: 46,
    lineHeight: 48,
    letterSpacing: 1,
    color: darkColors.text,
    paddingHorizontal: spacing.lg,
    paddingBottom: 4,
  },
  body: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, paddingTop: spacing.md },
  desc: { fontFamily: 'DMSans_400Regular', fontSize: 15, lineHeight: 21, color: colors.text },
  method: { fontFamily: mono, fontSize: 11, letterSpacing: 1.5, color: colors.textSubtle, marginTop: 10 },
  stats: {
    flexDirection: 'row',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
}));
