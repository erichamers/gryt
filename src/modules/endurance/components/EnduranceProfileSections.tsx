import AppleWatchCard from './AppleWatchCard';
import HealthConnectCard from './HealthConnectCard';
import AthleteProfileCard from './AthleteProfileCard';
import DeletedActivitiesCard from './DeletedActivitiesCard';
import GarminConnectionCard from './GarminConnectionCard';
import PolarConnectionCard from './PolarConnectionCard';
import { TourTarget } from '../../../core/tour/tour';
import { spacing } from '../../../core/theme';

// Seções do módulo de endurance que aparecem na tela de Perfil (montada em src/navigation).
export default function EnduranceProfileSections() {
  return (
    <>
      {/* Últimos passos do tour: limiares e relógio. */}
      <TourTarget id="profile-thresholds" trimBottom={spacing.xxxl}>
        <AthleteProfileCard />
      </TourTarget>
      <TourTarget id="profile-watch" trimBottom={spacing.xxxl}>
        <GarminConnectionCard />
        <PolarConnectionCard />
        <AppleWatchCard />
        <HealthConnectCard />
      </TourTarget>
      <DeletedActivitiesCard />
    </>
  );
}
