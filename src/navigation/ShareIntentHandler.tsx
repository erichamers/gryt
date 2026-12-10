import { useEffect } from 'react';
import { Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useShareIntent, type ShareIntent } from 'expo-share-intent';
import type { SharedImport } from '../modules/endurance';

// Compartilhar → Gryt: texto, foto/print ou PDF vindo de outro app (WhatsApp etc.)
// abre a tela Importar da aba Treinos, que já começa a ler.
// Em builds sem o módulo nativo o hook não faz nada.
export default function ShareIntentHandler() {
  const navigation = useNavigation<any>();
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntent();

  useEffect(() => {
    if (!hasShareIntent) return;
    const shared = toSharedImport(shareIntent);
    resetShareIntent();
    if (!shared) {
      Alert.alert('Não foi possível abrir o arquivo.');
      return;
    }
    navigation.navigate('Tabs', {
      screen: 'PlannerTab',
      params: { screen: 'Import', params: { shared }, initial: false },
    });
  }, [hasShareIntent]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}

function toSharedImport(intent: ShareIntent): SharedImport | null {
  const id = Date.now().toString(36);
  const file = intent.files?.[0];
  if (file?.path) {
    const mime = file.mimeType ?? '';
    if (mime.startsWith('image/')) return { id, kind: 'image', uri: file.path };
    if (mime === 'application/pdf' || /\.pdf$/i.test(file.fileName ?? file.path))
      return { id, kind: 'pdf', uri: file.path, name: file.fileName ?? 'PDF', size: file.size ?? null };
    return null;
  }
  const text = intent.text?.trim();
  return text ? { id, kind: 'text', text } : null;
}
