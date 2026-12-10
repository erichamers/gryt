import { useEffect } from 'react';
import { Linking } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { inviteCodeFrom } from '../../../core/coach';

// Link de convite (gryt.com.br/c/?CODIGO abre com.erichamers.gryt://convite/CODIGO) abre a tela de aceitar.
// O link que abriu o app vale uma vez só (o getInitialURL continua devolvendo o mesmo depois do login).
const handled = new Set<string>();

export default function InviteLinkHandler() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const navigation = useNavigation<any>();
  useEffect(() => {
    const open = (url: string | null) => {
      const code = inviteCodeFrom(url);
      if (!code || !url || handled.has(url)) return;
      handled.add(url);
      navigation.navigate('CoachInvite', { code });
    };
    Linking.getInitialURL().then(open).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => open(e.url));
    return () => sub.remove();
  }, [navigation]);
  return null;
}
