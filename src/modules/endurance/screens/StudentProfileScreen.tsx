import { useCallback, useEffect, useRef } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, spacing } from '../../../core/theme';
import { BackButton } from '../../../core/components/BackButton';
import { themedStyles } from '../../../core/theme/themedStyles';
import AthleteProfileCard from '../components/AthleteProfileCard';
import type { EnduranceStackParamList } from '../navigation/types';

// Treinador: limiares e zonas do aluno, com os mesmos cards do Perfil do atleta.
export default function StudentProfileScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { student } = useRoute<RouteProp<EnduranceStackParamList, 'StudentProfile'>>().params;
  const dirty = useRef(false);
  const onDirtyChange = useCallback((d: boolean) => {
    dirty.current = d;
  }, []);

  // Sair com alterações não salvas pede confirmação (botão voltar, gesto e voltar do Android).
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (!dirty.current) return;
        e.preventDefault();
        Alert.alert('Descartar alterações?', undefined, [
          { text: 'Continuar editando', style: 'cancel' },
          { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
        ]);
      }),
    [navigation],
  );

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={{ paddingTop: spacing.lg, paddingBottom: spacing.xxxl }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <BackButton onPress={() => navigation.goBack()} />
        <Text style={styles.title} numberOfLines={2}>
          {student.name.toUpperCase()}
        </Text>
        <AthleteProfileCard studentId={student.id} onDirtyChange={onDirtyChange} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  title: { ...headings.screenTitle, marginBottom: spacing.lg },
}));
