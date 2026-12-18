import 'react-native-gesture-handler';
import { DarkTheme, DefaultTheme, NavigationContainer, createNavigationContainerRef, type NavigationState, type ParamListBase } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { Spinner } from './src/core/components/Spinner';
import { useFonts } from 'expo-font';
import { BebasNeue_400Regular } from '@expo-google-fonts/bebas-neue';
import { DMSans_300Light, DMSans_400Regular, DMSans_500Medium } from '@expo-google-fonts/dm-sans';
import { DMMono_400Regular, DMMono_500Medium } from '@expo-google-fonts/dm-mono';
import RootStack from './src/navigation/RootStack';
import { colors, isLight } from './src/core/theme';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useEffect, useRef, useState } from 'react';
import { SchemeTransition } from './src/core/theme/SchemeTransition';
import { supabase } from './src/core/supabase';
import { Session } from '@supabase/supabase-js';
import LoginScreen from './src/core/auth/LoginScreen';
import { captureInviteLinks } from './src/core/coach';
import { track, trackScreen } from './src/core/analytics';

const navRef = createNavigationContainerRef<ParamListBase>();

// Link de convite de treinador que chegar antes do login fica guardado até as abas abrirem.
captureInviteLinks();

export default function App() {
  const [fontsLoaded] = useFonts({
    BebasNeue_400Regular,
    DMSans_300Light,
    DMSans_400Regular,
    DMSans_500Medium,
    DMMono_400Regular,
    DMMono_500Medium,
  });

  const [session, setSession] = useState<Session | null>(null);
  // Guarda onde o usuário está para a troca de tema remontar a navegação no mesmo lugar.
  const navState = useRef<NavigationState | undefined>(undefined);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setAuthLoading(false);
      if (session) track('app_open', { cold: true });
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      if (event === 'SIGNED_IN') track('login');
    });

    return () => subscription.unsubscribe();
  }, []);

  if (!fontsLoaded || authLoading) {
    return (
      <View
        style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}
      >
        <Spinner color={colors.primaryText} />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SchemeTransition>
          {(themeKey, barScheme) => (
            <NavigationContainer
              key={themeKey}
              ref={navRef}
              onReady={() => trackScreen(navRef.getCurrentRoute()?.name)}
              theme={navTheme()}
              initialState={withoutNestedTargets(navState.current)}
              onStateChange={(st) => {
                navState.current = st;
                trackScreen(navRef.getCurrentRoute()?.name);
              }}
            >
              <StatusBar style={session && barScheme === 'light' ? 'dark' : 'light'} />
              {session ? <RootStack /> : <LoginScreen />}
            </NavigationContainer>
          )}
        </SchemeTransition>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function navTheme() {
  const base = isLight() ? DefaultTheme : DarkTheme;
  return {
    ...base,
    colors: { ...base.colors, background: colors.background, card: colors.background, text: colors.text, border: colors.border, primary: colors.primaryText },
  };
}

/**
 * Estado salvo sem os pedidos de tela aninhada (params.screen) dos navigate antigos: na remontagem,
 * o navegador filho reaplicaria esse pedido e pularia para a última aba aberta assim (ex.: pelo tour).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function withoutNestedTargets(state: any): any {
  if (!state?.routes) return state;
  return {
    ...state,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    routes: state.routes.map((r: any) => {
      let params = r.params;
      if (params && 'screen' in params) {
        const { screen: _s, params: _p, initial: _i, ...rest } = params;
        params = Object.keys(rest).length ? rest : undefined;
      }
      return { ...r, params, state: withoutNestedTargets(r.state) };
    }),
  };
}
