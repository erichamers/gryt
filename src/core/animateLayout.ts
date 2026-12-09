import { LayoutAnimation } from 'react-native';

// Anima a próxima mudança de layout (abrir/fechar item de lista). Chamar logo antes do setState.
export function animateLayout() {
  LayoutAnimation.configureNext(
    LayoutAnimation.create(220, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity),
  );
}
