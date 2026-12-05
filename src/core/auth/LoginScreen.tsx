import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { signInWithGoogle } from './auth';
import { colors, spacing, typography } from '../theme';
import { Logo } from '../components/Logo';

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(false);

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
        <Logo width={200} />
        <Text style={styles.tagline}>Treine com propósito</Text>
      </View>

      <View style={styles.footer}>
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
  googleButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: spacing.lg,
    alignItems: 'center',
  },
  googleButtonText: {
    ...typography.label,
    color: '#000',
    fontWeight: '700',
  },
});
