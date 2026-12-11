import AppleWatchCard from './AppleWatchCard';
import HealthConnectCard from './HealthConnectCard';
import AthleteProfileCard from './AthleteProfileCard';
import DeletedActivitiesCard from './DeletedActivitiesCard';
import GarminConnectionCard from './GarminConnectionCard';
import { TourTarget } from '../../../core/tour/tour';

// Seções do módulo de endurance que aparecem na tela de Perfil (montada em src/navigation).
export default function EnduranceProfileSections() {
  return (
    <>
      {/* Últimos passos do tour: limiares e relógio. */}
      <TourTarget id="profile-thresholds">
        <AthleteProfileCard />
      </TourTarget>
      <TourTarget id="profile-watch">
        <GarminConnectionCard />
        <AppleWatchCard />
        <HealthConnectCard />
      </TourTarget>
      <DeletedActivitiesCard />
    </>
  );
}
