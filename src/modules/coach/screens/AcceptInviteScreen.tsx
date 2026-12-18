import { useEffect, useState } from 'react';
import { track } from '../../../core/analytics';
import { Alert, Pressable, Text, View } from 'react-native';
import { Spinner } from '../../../core/components/Spinner';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, headings, spacing, labelTag } from '../../../core/theme';
import { BackButton } from '../../../core/components/BackButton';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import { acceptInvite, fetchInvite, fetchMyCoach, type Person } from '../../../core/coach';
import { supabase } from '../../../core/supabase';
import Avatar from '../../../core/components/Avatar';
import { themedStyles } from '../../../core/theme/themedStyles';

// Aluno abriu o link de convite: quem é o treinador e o botão Aceitar.
export default function AcceptInviteScreen() {
  const insets = useSafeAreaInsets();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const navigation = useNavigation<any>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { code } = useRoute<any>().params as { code: string };
  const [coach, setCoach] = useState<Person | null>(null);
  const [already, setAlready] = useState(false);
  const [current, setCurrent] = useState<Person | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([fetchInvite(code), fetchMyCoach().catch(() => null), supabase.auth.getUser()])
      .then(([c, mine, me]) => {
        if (!c || c.id === me.data.user?.id) throw new Error('convite inválido');
        setCoach(c);
        setAlready(mine?.id === c.id);
        setCurrent(mine);
      })
      .catch((e) => {
        console.warn('fetchInvite falhou', e);
        Alert.alert('Não foi possível abrir o convite.');
        navigation.goBack();
      });
  }, [code, navigation]);

  useEffect(() => {
    track('invite_open');
  }, []);

  // Já tem outro treinador: confirma a troca antes.
  function onAccept() {
    if (!current || current.id === coach?.id) return void accept();
    Alert.alert('Trocar de treinador?', `Você sai do treinador ${current.name}.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Trocar', onPress: () => void accept() },
    ]);
  }

  async function accept() {
    setSaving(true);
    try {
      await acceptInvite(code);
      track('invite_accept', { switched: !!current });
      navigation.goBack();
    } catch (e) {
      console.warn('acceptInvite falhou', e);
      Alert.alert('Não foi possível aceitar o convite.');
      setSaving(false);
    }
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <BackButton onPress={() => navigation.goBack()} />
      {coach ? (
        <View style={styles.center}>
          <Avatar name={coach.name} url={coach.avatarUrl} size={96} />
          <Text style={styles.label}>TREINADOR</Text>
          <Text style={styles.name}>{coach.name.toUpperCase()}</Text>
        </View>
      ) : (
        <Spinner mark color={colors.primaryText} style={{ marginTop: spacing.xxxl }} />
      )}
      {coach ? (
        <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.md }]}>
          <Pressable
            style={({ pressed }) => [primaryButtonStyle, (saving || already) && { opacity: 0.35 }, pressed && { opacity: 0.7 }]}
            disabled={saving || already}
            onPress={onAccept}
          >
            {saving ? (
              <Spinner onFill color={colors.onPrimary} />
            ) : (
              <Text style={primaryButtonText}>{already ? '✓ Aceito' : 'Aceitar'}</Text>
            )}
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 120 },
  label: { fontFamily: 'DMMono_400Regular', fontSize: 13, letterSpacing: 3, color: colors.primaryText, marginTop: spacing.xl, ...labelTag, alignSelf: 'center', marginLeft: 0 },
  name: { ...headings.screenTitle, textAlign: 'center', marginTop: spacing.xs },
  bottom: { position: 'absolute', left: spacing.screenHorizontal, right: spacing.screenHorizontal, bottom: 0 },
}));
