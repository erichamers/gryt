// API pública do módulo de treinador. O resto do app só importa daqui.
// Liberado por conta (beta_features 'coach'); o aluno usa a parte de aceitar convite e o card do Perfil.
export { makeCoachStack } from './navigation/CoachStack';
export type { StudentCardType } from './screens/StudentsScreen';
export { default as AcceptInviteScreen } from './screens/AcceptInviteScreen';
export { default as CoachDetailScreen } from './screens/CoachDetailScreen';
export { default as CoachProfileSection } from './components/CoachProfileSection';
export { default as InviteLinkHandler } from './components/InviteLinkHandler';
