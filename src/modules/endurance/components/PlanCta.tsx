import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '../../../core/theme';
import { themedStyles } from '../../../core/theme/themedStyles';
import ActionToast, { type ToastMessage } from '../../../core/components/ActionToast';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import type { DayKey } from '../domain/calendar';
import type { Plan } from '../domain/plans';
import type { Context } from '../domain/workout';
import type { EnduranceStackParamList } from '../navigation/types';
import PlanStartSheet from './PlanStartSheet';

type Props = {
  plan: Plan;
  ctx: Context;
  /** Próximo treino do plano começado; null = plano não começado (a folha confere de novo antes de agendar). */
  nextDay: DayKey | null;
  /** Depois de agendar (para recarregar o progresso). */
  onScheduled: () => void;
};

// Botão fixo do plano pronto (página do plano e treino do plano). Plano já começado: "Ver no calendário"
// abre o próximo treino dele, e não dá para agendar o mesmo plano de novo.
export default function PlanCta({ plan, ctx, nextDay, onScheduled }: Props) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<EnduranceStackParamList>>();
  const [starting, setStarting] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const openCalendar = (day: DayKey) => {
    navigation.popToTop();
    navigation.getParent()?.navigate('CalendarTab', { screen: 'Calendar', params: { day } });
  };

  return (
    <>
      <View style={[styles.ctaWrap, { paddingBottom: insets.bottom + spacing.md }]}>
        <Pressable
          style={({ pressed }) => [styles.cta, pressed && { opacity: 0.7 }]}
          onPress={() => (nextDay ? openCalendar(nextDay) : setStarting(true))}
        >
          <Text style={styles.ctaText}>{nextDay ? 'Ver no calendário' : 'Começar plano'}</Text>
        </Pressable>
      </View>
      <ActionToast toast={toast} bottom={insets.bottom + 84} onHide={() => setToast(null)} />
      <PlanStartSheet
        plan={plan}
        ctx={ctx}
        visible={starting}
        onClose={() => setStarting(false)}
        onScheduled={(day, n) => {
          setStarting(false);
          onScheduled();
          setToast({ text: `Plano agendado: ${n} treinos`, action: 'Ver', onAction: () => openCalendar(day) });
        }}
      />
    </>
  );
}

const styles = themedStyles(() => ({
  ctaWrap: {
    position: 'absolute',
    left: spacing.screenHorizontal,
    right: spacing.screenHorizontal,
    bottom: 0,
    paddingTop: spacing.md,
    backgroundColor: colors.background,
  },
  cta: primaryButtonStyle,
  ctaText: primaryButtonText,
}));
