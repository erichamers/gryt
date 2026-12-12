import { useNavigation } from '@react-navigation/native';
import { ProfileRow } from '../components/ProfileRow';

// Linha do Perfil que abre a tela de reportar problema.
export default function BugReportRow() {
  const navigation = useNavigation<{ navigate: (name: 'BugReport') => void }>();
  return <ProfileRow label="REPORTAR PROBLEMA" onPress={() => navigation.navigate('BugReport')} />;
}
