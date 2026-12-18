import AthleteProfileCard from './AthleteProfileCard';
import DeletedActivitiesCard from './DeletedActivitiesCard';
import IntegrationsRow from './IntegrationsRow';
import RecordsCard from './RecordsCard';

// Seções do módulo de endurance que aparecem na tela de Perfil (montada em src/navigation).
export default function EnduranceProfileSections() {
  return (
    <>
      {/* Último passo do tour: limiares. */}
      <AthleteProfileCard tourId="profile-thresholds" />
      <RecordsCard />
      <IntegrationsRow />
      <DeletedActivitiesCard />
    </>
  );
}
