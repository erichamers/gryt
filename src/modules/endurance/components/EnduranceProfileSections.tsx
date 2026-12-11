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
      {/* Último passo do tour: limiares e relógio. */}
      <TourTarget id="profile-setup">
        <AthleteProfileCard />
        <GarminConnectionCard />
        <AppleWatchCard />
        <HealthConnectCard />
      </TourTarget>
      <DeletedActivitiesCard />
    </>
  );
}
