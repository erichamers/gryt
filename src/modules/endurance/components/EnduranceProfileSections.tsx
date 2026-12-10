import AppleWatchCard from './AppleWatchCard';
import HealthConnectCard from './HealthConnectCard';
import AthleteProfileCard from './AthleteProfileCard';
import DeletedActivitiesCard from './DeletedActivitiesCard';
import GarminConnectionCard from './GarminConnectionCard';

// Seções do módulo de endurance que aparecem na tela de Perfil (montada em src/navigation).
export default function EnduranceProfileSections() {
  return (
    <>
      <AthleteProfileCard />
      <GarminConnectionCard />
      <AppleWatchCard />
      <HealthConnectCard />
      <DeletedActivitiesCard />
    </>
  );
}
