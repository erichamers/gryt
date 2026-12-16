import { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import { claimDeferredInvite, onInvite } from '../../../core/coach';

// Link de convite (gryt.com.br/c/?CODIGO abre com.erichamers.gryt://convite/CODIGO) abre a tela de aceitar.
// O link pode ter chegado com o app no login (captureInviteLinks guarda) ou antes de instalar o app
// (a página registrou o convite; claimDeferredInvite busca uma vez depois de entrar).
export default function InviteLinkHandler() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const navigation = useNavigation<any>();
  useEffect(() => {
    let gotLink = false;
    const stop = onInvite((code) => {
      gotLink = true;
      navigation.navigate('CoachInvite', { code });
    });
    claimDeferredInvite()
      .then((code) => {
        if (code && !gotLink) navigation.navigate('CoachInvite', { code });
      })
      .catch((e) => console.warn('claimDeferredInvite falhou', e));
    return stop;
  }, [navigation]);
  return null;
}
