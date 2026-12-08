import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Updates from 'expo-updates';
import { supabase } from '../supabase';
import { deleteAccount, signOut } from '../auth/auth';
import { colors, spacing, typography } from '../theme';

// Perfil comum a todos os módulos: conta e botão de sair.
// Cada módulo injeta suas seções via children (ver src/navigation/ProfileTab.tsx).
export default function ProfileScreen({ children }: { children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [account, setAccount] = useState<Account | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const u = data.user;
      if (!u) return;
      // Login com Google: nome e foto vêm do user_metadata.
      const meta = u.user_metadata ?? {};
      setAccount({
        email: u.email ?? null,
        name: meta.full_name ?? meta.name ?? null,
        avatarUrl: meta.avatar_url ?? meta.picture ?? null,
      });
    });
  }, []);

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + spacing.lg, paddingBottom: spacing.xxxl }}
        keyboardShouldPersistTaps="handled"
      >
      <Text style={styles.title}>Perfil</Text>

      <View style={styles.header}>
        <Avatar name={account?.name ?? account?.email ?? null} url={account?.avatarUrl ?? null} />
        <View style={styles.headerText}>
          {account?.name && <Text style={styles.name} numberOfLines={1}>{account.name}</Text>}
          <Text style={styles.email} numberOfLines={1}>{account?.email ?? '—'}</Text>
        </View>
      </View>

      {children}

      <TouchableOpacity style={styles.signOutButton} onPress={signOut}>
        <Text style={styles.signOutText}>Sair</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.deleteButton} onPress={confirmDeleteAccount} hitSlop={8}>
        <Text style={styles.deleteText}>Excluir conta</Text>
      </TouchableOpacity>

      <Text style={styles.version}>{versionLabel()}</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function confirmDeleteAccount() {
  Alert.alert(
    'Excluir conta?',
    'Suas corridas, treinos e perfil serão apagados e a Garmin será desconectada. Não dá para desfazer.',
    [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: () => {
          deleteAccount().catch(() => Alert.alert('Não foi possível excluir a conta.'));
        },
      },
    ],
  );
}

// Versão do app + id curto da atualização pelo ar em uso (se houver).
function versionLabel(): string {
  const v = `v${Updates.runtimeVersion ?? '—'}`;
  if (Updates.isEmbeddedLaunch || !Updates.updateId) return v;
  return `${v} · ${Updates.updateId.slice(0, 8)}`;
}

type Account = { email: string | null; name: string | null; avatarUrl: string | null };

const AVATAR_SIZE = 72;

function initials(name: string | null): string {
  if (!name) return '?';
  const parts = name.split('@')[0].split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

function Avatar({ name, url }: { name: string | null; url: string | null }) {
  const [failed, setFailed] = useState(false);
  if (url && !failed) {
    return <Image source={{ uri: url }} style={styles.avatar} onError={() => setFailed(true)} />;
  }
  return (
    <View style={[styles.avatar, styles.avatarFallback]}>
      <Text style={styles.avatarInitials}>{initials(name)}</Text>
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
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.xxl },
  headerText: { flex: 1, marginLeft: spacing.lg },
  name: { ...typography.sectionTitle, color: colors.text, marginBottom: 2 },
  email: { ...typography.small, color: colors.textMuted },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarInitials: { fontFamily: 'BebasNeue_400Regular', fontSize: 32, color: colors.primary, letterSpacing: 1 },
  signOutButton: {
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: 12,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  signOutText: { ...typography.label, color: colors.danger },
  deleteButton: { alignSelf: 'center', marginTop: spacing.xl },
  deleteText: { ...typography.small, color: colors.textSubtle },
  version: {
    fontFamily: 'DMMono_400Regular',
    fontSize: 11,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.lg,
  },
});
