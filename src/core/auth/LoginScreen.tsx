import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Alert, Platform } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { isAppleCanceled, signInWithApple, signInWithGoogle } from './auth';
import { colors, spacing, typography } from '../theme';
import { Logo } from '../components/Logo';

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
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
      <View style={styles.header}>
        <Logo size={64} />
        <Text style={styles.tagline}>Treine com propósito</Text>
      </View>

      <View style={styles.footer}>
        {appleAvailable && (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
            cornerRadius={12}
            style={styles.appleButton}
            onPress={handleAppleSignIn}
          />
        )}
        <TouchableOpacity
          style={styles.googleButton}
          onPress={handleGoogleSignIn}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#000" />
          ) : (
            <Text style={styles.googleButtonText}>Entrar com Google</Text>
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
  header: {
    alignItems: 'flex-start',
  },
  tagline: {
    ...typography.small,
    color: colors.textSubtle,
    marginTop: spacing.sm,
    letterSpacing: 0.5,
  },
  footer: {
    gap: spacing.md,
  },
  appleButton: {
    height: 54,
  },
  googleButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleButtonText: {
    ...typography.label,
    color: '#000',
    fontWeight: '700',
  },
});
