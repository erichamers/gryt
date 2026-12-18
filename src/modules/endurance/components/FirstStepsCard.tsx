import { Text, View } from 'react-native';
import { colors, spacing, labelTag } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';
import { openFirstSteps, type FirstSteps } from '../data/firstSteps';
import FirstStepRow from './FirstStepRow';

// Card do topo da Home até os primeiros passos estarem feitos (dados em data/firstSteps).
export default function FirstStepsCard({ steps }: { steps: FirstSteps }) {
  const profileDone = !!steps.watch && steps.profile;
  // Relógio conectado e nenhuma corrida ainda: o passo 2 diz que está esperando.
  const waiting = !!steps.watch && !steps.hasRun;
  const profileSub = waiting
    ? `${steps.watch} conectado. Esperando sua primeira corrida`
    : steps.watch
      ? 'Falta sua FC e seu pace'
      : steps.profile
        ? 'Falta conectar seu relógio'
        : null;
  return (
    <View style={styles.card}>
      <Text style={styles.label}>PRIMEIROS PASSOS</Text>
      <FirstStepRow
        n={1}
        title="Agende sua primeira corrida"
        done={steps.scheduled}
        onCard
        onPress={() => openFirstSteps('schedule')}
      />
      <FirstStepRow
        n={2}
        title="Complete seu perfil"
        subtitle={profileSub}
        waiting={waiting}
        done={profileDone}
        onCard
        onPress={() => openFirstSteps('profile')}
      />
    </View>
  );
}

const styles = themedStyles(() => ({
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, paddingTop: 16, marginBottom: spacing.md },
  label: { fontFamily: 'DMMono_400Regular', fontSize: 13, letterSpacing: 2, color: colors.primaryText, ...labelTag, marginBottom: 4 },
}));
