import AthleteProfileCard from './AthleteProfileCard';
import DeletedActivitiesCard from './DeletedActivitiesCard';
import IntegrationsRow from './IntegrationsRow';
import RecordsCard from './RecordsCard';
import { TourTarget } from '../../../core/tour/tour';
import { spacing } from '../../../core/theme';

// Seções do módulo de endurance que aparecem na tela de Perfil (montada em src/navigation).
export default function EnduranceProfileSections() {
  return (
    <>
      {/* Últimos passos do tour: limiares e relógios e apps. */}
      <TourTarget id="profile-thresholds" trimBottom={spacing.xxxl}>
        <AthleteProfileCard />
      </TourTarget>
      <RecordsCard />
      <TourTarget id="profile-watch" trimBottom={spacing.xxxl}>
        <IntegrationsRow />
      </TourTarget>
      <DeletedActivitiesCard />
    </>
  );
}
