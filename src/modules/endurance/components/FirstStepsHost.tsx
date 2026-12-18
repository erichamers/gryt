import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { BottomSheet } from '../../../core/components/BottomSheet';
import { colors, headings, labelTag, spacing } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';
import { track } from '../../../core/analytics';
import { todayKey } from '../domain/calendar';
import {
  fetchFirstSteps,
  onOpenFirstSteps,
  requestProfileFocus,
  watchSubtitle,
  type FirstSteps,
  type FirstStepsSheet,
} from '../data/firstSteps';
import FirstStepRow from './FirstStepRow';

type Nav = { navigate: (name: string, params?: object) => void };

// Folhas dos primeiros passos: "Comece por aqui" (fim do tour), "Agende sua corrida" e "Complete seu perfil".
// Uma folha só, que troca de conteúdo; montada na navegação raiz (src/navigation/RootTabs).
export default function FirstStepsHost() {
  const navigation = useNavigation<Nav>();
  const [sheet, setSheet] = useState<FirstStepsSheet | null>(null);
  const [steps, setSteps] = useState<FirstSteps | null>(null);

  useEffect(
    () =>
      onOpenFirstSteps((s) => {
        track('first_steps_open', { sheet: s });
        setSheet(s);
        fetchFirstSteps()
          .then(setSteps)
          .catch(() => {});
      }),
    [],
  );

  // Fecha a folha e só depois troca de tela (a folha é um Modal).
  const go = (event: string, fn: () => void) => {
    track('first_steps_pick', { option: event });
    setSheet(null);
    setTimeout(fn, 300);
  };
  const tab = (tabName: string, screen: string, params?: object) =>
    navigation.navigate('Tabs', { screen: tabName, params: { screen, params, initial: false } });

  const goProfileFields = () =>
    go('profile_fields', () => {
      navigation.navigate('Tabs', { screen: 'ProfileTab', params: { screen: 'Profile' } });
      requestProfileFocus();
    });

  return (
    <BottomSheet visible={sheet !== null} onClose={() => setSheet(null)}>
      {sheet === 'start' && (
        <>
          <Text style={styles.label}>PRIMEIROS PASSOS</Text>
          <Text style={styles.title}>Comece por aqui</Text>
          <View style={{ marginTop: spacing.sm }}>
            <FirstStepRow
              n={1}
              title="Agende sua primeira corrida"
              subtitle="Treino seu, plano pronto ou importado"
              done={steps?.scheduled}
              onPress={() => setSheet('schedule')}
            />
            <FirstStepRow
              n={2}
              title="Complete seu perfil"
              subtitle="Relógio, FC e pace"
              done={!!steps?.watch && steps.profile}
              onPress={() => setSheet('profile')}
            />
          </View>
        </>
      )}
      {sheet === 'schedule' && (
        <>
          <Text style={styles.label}>PRIMEIRA CORRIDA</Text>
          <Text style={styles.title}>Agende sua corrida</Text>
          <View style={{ marginTop: spacing.sm }}>
            <Option
              title="Montar um treino"
              subtitle="Por etapas, com pace ou FC"
              onPress={() => go('build', () => tab('PlannerTab', 'WorkoutBuilder', { day: todayKey() }))}
            />
            <Option title="Plano pronto" subtitle="0 a 5K, 5 a 10K" onPress={() => go('plan', () => tab('PlannerTab', 'Plans'))} />
            <Option
              title="Importar treino"
              subtitle="Mensagem, foto ou PDF do treinador"
              onPress={() => go('import', () => tab('PlannerTab', 'Import'))}
              last
            />
          </View>
        </>
      )}
      {sheet === 'profile' && (
        <>
          <Text style={styles.label}>SEU PERFIL</Text>
          <Text style={styles.title}>Complete seu perfil</Text>
          <View style={{ marginTop: spacing.sm }}>
            <Option
              title="Conectar relógio ou app"
              subtitle={steps?.watch ? `${steps.watch} conectado` : watchSubtitle()}
              onPress={() => go('watch', () => tab('ProfileTab', 'Integrations'))}
            />
            <Option title="Sua FC e seu pace" subtitle="Para as zonas e a carga" onPress={goProfileFields} last />
          </View>
        </>
      )}
      <Pressable onPress={() => setSheet(null)} hitSlop={8} style={({ pressed }) => [styles.later, pressed && { opacity: 0.7 }]}>
        <Text style={styles.laterText}>Depois</Text>
      </Pressable>
    </BottomSheet>
  );
}

function Option({ title, subtitle, onPress, last }: { title: string; subtitle: string; onPress: () => void; last?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.option, !last && styles.optionBorder, pressed && { opacity: 0.7 }]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.optionSub}>{subtitle}</Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  label: { fontFamily: 'DMMono_400Regular', fontSize: 12, letterSpacing: 3, color: colors.primaryText, ...labelTag },
  title: { ...headings.screenTitle, marginTop: spacing.xs },
  option: { flexDirection: 'row', alignItems: 'center', paddingVertical: 15 },
  optionBorder: { borderBottomWidth: 0.5, borderBottomColor: colors.border },
  optionTitle: { fontFamily: 'DMSans_400Regular', fontSize: 17, color: colors.text },
  optionSub: { fontFamily: 'DMSans_300Light', fontSize: 14, color: colors.textMuted, marginTop: 2 },
  chevron: { fontSize: 22, color: colors.textSubtle, marginLeft: spacing.sm },
  later: { alignSelf: 'center', paddingVertical: spacing.md, marginTop: spacing.sm },
  laterText: { fontFamily: 'DMSans_400Regular', fontSize: 16, color: colors.textMuted },
}));
