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
    // Logo depois do login a pilha ainda está montando e o navigate se perde: abre no próximo ciclo.
    const open = (code: string) => setTimeout(() => navigation.navigate('CoachInvite', { code }), 0);
    const stop = onInvite((code) => {
      gotLink = true;
      open(code);
    });
    claimDeferredInvite()
      .then((code) => {
        if (code && !gotLink) open(code);
      })
      .catch((e) => console.warn('claimDeferredInvite falhou', e));
    return stop;
  }, [navigation]);
  return null;
}
