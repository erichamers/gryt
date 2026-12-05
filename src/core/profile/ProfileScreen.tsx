import { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../supabase';
import { signOut } from '../auth/auth';
import { colors, spacing, typography } from '../theme';

// Perfil comum a todos os módulos. Por enquanto só mostra a conta e o botão de sair.
// Os dados do atleta (FC máxima, limiares) entram aqui depois.
export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.lg }]}>
      <Text style={styles.title}>Perfil</Text>

      <View style={styles.card}>
        <Text style={styles.label}>Conta</Text>
        <Text style={styles.value}>{email ?? '—'}</Text>
      </View>

      <TouchableOpacity style={styles.signOutButton} onPress={signOut}>
        <Text style={styles.signOutText}>Sair</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.screenHorizontal,
  },
  title: { ...typography.appTitle, color: colors.text, marginBottom: spacing.xl },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: spacing.lg,
    marginBottom: spacing.xl,
  },
  label: { ...typography.tiny, color: colors.textSubtle, marginBottom: spacing.xs },
  value: { ...typography.label, color: colors.text },
  signOutButton: {
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: 12,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  signOutText: { ...typography.label, color: colors.danger },
});
