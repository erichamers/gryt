import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Alert, Platform, Image, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import * as AppleAuthentication from 'expo-apple-authentication';
import { isAppleCanceled, signInWithApple, signInWithGoogle } from './auth';
import { colors, spacing, typography } from '../theme';
import { Logo } from '../components/Logo';

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  // Tamanho explícito da tela: com % ou só insets o iOS desenhava a foto estreita ou no tamanho natural.
  const { width, height } = useWindowDimensions();
  const [loading, setLoading] = useState(false);
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    AppleAuthentication.isAvailableAsync().then(setAppleAvailable).catch(() => {});
  }, []);

  async function handleAppleSignIn() {
    try {
      setLoading(true);
      await signInWithApple();
    } catch (e) {
      if (!isAppleCanceled(e)) Alert.alert('Erro', 'Não foi possível fazer login. Tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignIn() {
    try {
      setLoading(true);
      await signInWithGoogle();
    } catch (e) {
      Alert.alert('Erro', 'Não foi possível fazer login. Tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.lg }]}>
      <View style={[styles.backdrop, { width, height }]} pointerEvents="none">
        <Image source={require('../../../assets/login-bg.jpg')} style={[styles.background, { width, height }]} resizeMode="cover" />
        <Svg style={styles.backdrop} width={width} height={height}>
          <Defs>
            <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#000" stopOpacity={1} />
              <Stop offset="0.35" stopColor="#000" stopOpacity={0.2} />
              <Stop offset="0.6" stopColor="#000" stopOpacity={0.35} />
              <Stop offset="0.88" stopColor="#000" stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={width} height={height} fill="url(#fade)" />
        </Svg>
      </View>
      <View style={styles.header}>
        <Logo size={120} />
        <Text style={styles.tagline}>Treine com propósito</Text>
      </View>

      <View style={styles.footer}>
        {appleAvailable && (
          <TouchableOpacity
            style={[styles.button, styles.appleButton]}
            onPress={handleAppleSignIn}
            disabled={loading}
            accessibilityRole="button"
          >
            <AppleLogo />
            <Text style={[styles.buttonText, styles.appleButtonText]}>Continuar com a Apple</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.button, styles.googleButton]}
          onPress={handleGoogleSignIn}
          disabled={loading}
          accessibilityRole="button"
        >
          {loading ? (
            <ActivityIndicator color={colors.text} />
          ) : (
            <>
              <GoogleLogo />
              <Text style={[styles.buttonText, styles.googleButtonText]}>Continuar com o Google</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.screenHorizontal,
    justifyContent: 'space-between',
    paddingBottom: 60,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  background: {
    position: 'absolute',
    top: 0,
    left: 0,
    opacity: 0.45,
  },
  header: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagline: {
    fontFamily: 'DMMono_400Regular',
    fontSize: 12,
    color: '#cccccc',
    marginTop: spacing.md,
    letterSpacing: 3,
    textTransform: 'uppercase',
  },
  footer: {
    gap: spacing.md,
  },
  button: {
    height: 54,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  appleButton: {
    backgroundColor: '#ffffff',
  },
  googleButton: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  buttonText: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 16,
    fontWeight: '600',
  },
  appleButtonText: {
    color: '#000000',
  },
  googleButtonText: {
    color: colors.text,
  },
});

// Logos oficiais (Apple e "G" do Google) para os botões de login.
function AppleLogo() {
  return (
    <Svg width={17} height={20} viewBox="0 0 170 200">
      <Path
        fill="#000"
        d="M150 170c-8 12-17 24-31 24s-18-8-34-8-21 8-34 8-23-13-32-25C2 145-12 98 8 66c10-16 26-26 44-26 14 0 27 9 35 9s24-11 41-10c7 0 27 3 40 22-1 1-24 14-24 42 0 33 29 44 29 44s-7 13-23 23zM119 0c2 16-5 32-14 42-10 11-24 19-38 18-2-15 5-31 14-41 10-11 26-19 38-19z"
      />
    </Svg>
  );
}

function GoogleLogo() {
  return (
    <Svg width={18} height={18} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
      <Path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6.1z" />
      <Path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.2-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
    </Svg>
  );
}
