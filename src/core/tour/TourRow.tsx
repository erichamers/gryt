import { ProfileRow } from '../components/ProfileRow';
import { spacing } from '../theme';
import { startTour } from './tour';

// Linha do Perfil que começa o tour de novo, pela Home. Fica junto da linha Reportar problema.
export default function TourRow() {
  return <ProfileRow label="VER TOUR" onPress={startTour} style={{ marginBottom: spacing.md }} />;
}
