import 'react-native-gesture-handler';
import { DarkTheme, DefaultTheme, NavigationContainer, type NavigationState } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator } from 'react-native';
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
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  if (!fontsLoaded || authLoading) {
    return (
      <View
        style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}
      >
        <ActivityIndicator color={colors.primaryText} />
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
              theme={navTheme()}
              initialState={navState.current}
              onStateChange={(st) => {
                navState.current = st;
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
