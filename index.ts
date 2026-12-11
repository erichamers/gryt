import 'react-native-gesture-handler';
import { registerRootComponent } from 'expo';

import ThemeBoot from './src/core/theme/ThemeBoot';

// O tema (claro/escuro) é escolhido no ThemeBoot antes de carregar o App.
registerRootComponent(ThemeBoot);
