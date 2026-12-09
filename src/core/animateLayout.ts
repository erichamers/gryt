import { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

// Abrir/fechar item de lista. LayoutAnimation do RN não anima na nova arquitetura,
// então usamos as transições do Reanimated:
// - listItemLayout: no item (e no itemLayoutAnimation da lista) para crescer/encolher e empurrar os de baixo;
// - expandIn/expandOut: no conteúdo que aparece quando o item abre.
const MS = 220;
export const listItemLayout = LinearTransition.duration(MS);
export const expandIn = FadeIn.duration(MS);
export const expandOut = FadeOut.duration(MS / 2);
