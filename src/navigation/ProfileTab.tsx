import ProfileScreen from '../core/profile/ProfileScreen';
import { EnduranceProfileSections } from '../modules/endurance';
import { CoachProfileSection } from '../modules/coach';

// Perfil = base comum + seções dos módulos ativos.
export default function ProfileTab() {
  return (
    <ProfileScreen>
      <CoachProfileSection />
      <EnduranceProfileSections />
    </ProfileScreen>
  );
}
