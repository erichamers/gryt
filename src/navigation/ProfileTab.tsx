import ProfileScreen from '../core/profile/ProfileScreen';
import { EnduranceProfileSections } from '../modules/endurance';

// Perfil = base comum + seções dos módulos ativos.
export default function ProfileTab() {
  return (
    <ProfileScreen>
      <EnduranceProfileSections />
    </ProfileScreen>
  );
}
