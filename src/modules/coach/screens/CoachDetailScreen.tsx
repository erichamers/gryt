import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, spacing, labelTag } from '../../../core/theme';
import { BackButton } from '../../../core/components/BackButton';
import { fetchMyCoach, leaveCoach, type Person } from '../../../core/coach';
import { formatDayLine } from '../../../core/format/dayLine';
import Avatar from '../components/Avatar';
import { themedStyles } from '../../../core/theme/themedStyles';

// Treinador do aluno (aberto pelo Perfil): quem é, desde quando, e Sair do treinador no fim.
export default function CoachDetailScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [coach, setCoach] = useState<Person | null>(null);

  useEffect(() => {
    fetchMyCoach()
      .then((c) => (c ? setCoach(c) : navigation.goBack()))
      .catch(() => {
        Alert.alert('Não foi possível carregar.');
        navigation.goBack();
      });
  }, [navigation]);

  function leave() {
    Alert.alert('Sair do treinador?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair',
        style: 'destructive',
        onPress: async () => {
          try {
            await leaveCoach();
            navigation.goBack();
          } catch (e) {
            console.warn('leaveCoach falhou', e);
            Alert.alert('Não foi possível sair do treinador.');
          }
        },
      },
    ]);
  }

  const since = coach?.since ? formatDayLine(localDay(coach.since)).split(' · ')[0] : '';

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <BackButton onPress={() => navigation.goBack()} />
      {!coach ? (
        <ActivityIndicator color={colors.primaryText} style={{ marginTop: spacing.xxxl }} />
      ) : (
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + spacing.xl }}>
          <View style={styles.center}>
            <Avatar name={coach.name} url={coach.avatarUrl} size={96} />
            <Text style={styles.label}>TREINADOR{since ? ` DESDE ${since.replace(/^\S+,\s*/, '')}` : ''}</Text>
            <Text style={styles.name}>{coach.name.toUpperCase()}</Text>
          </View>
          <Pressable style={styles.deleteBtn} onPress={leave}>
            <Text style={styles.deleteText}>Sair do treinador</Text>
          </Pressable>
        </ScrollView>
      )}
    </View>
  );
}

function localDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xxxl },
  label: { fontFamily: 'DMMono_400Regular', fontSize: 13, letterSpacing: 3, color: colors.primaryText, marginTop: spacing.xl, ...labelTag },
  name: { ...headings.screenTitle, textAlign: 'center', marginTop: spacing.xs },
  deleteBtn: {
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  deleteText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.danger },
}));
