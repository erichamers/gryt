import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Animated, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Updates from 'expo-updates';
import { supabase } from '../supabase';
import { deleteAccount, signOut } from '../auth/auth';
import { colors, headings, spacing, typography } from '../theme';
import BugReportRow from '../feedback/BugReportRow';
import TourRow from '../tour/TourRow';
import AppearanceCard from './AppearanceCard';
import { useTourScroll } from '../tour/tour';
import { onBugReported } from '../feedback/bugReport';
import { holdSchemeFade, isSchemeSwitching } from '../theme/switcher';
import { themedStyles } from '../theme/themedStyles';
import { DangerButton } from '../components/DangerButton';
import { NameSheet } from '../components/NameSheet';
import { Ionicons } from '@expo/vector-icons';

// Posição da rolagem do Perfil, para a troca de tema não jogar de volta ao topo.
let lastOffset = 0;

// Perfil comum a todos os módulos: conta e botão de sair.
// Cada módulo injeta suas seções via children (ver src/navigation/ProfileTab.tsx).
export default function ProfileScreen({ children }: { children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [account, setAccount] = useState<Account | null>(null);
  const [editingName, setEditingName] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const u = data.user;
      if (!u) return;
      // Login com Google: nome e foto vêm do user_metadata. O nome editado fica em display_name
      // (o Google regrava full_name a cada login).
      const meta = u.user_metadata ?? {};
      setAccount({
        email: u.email ?? null,
        name: meta.display_name?.trim() || meta.full_name || meta.name || null,
        avatarUrl: meta.avatar_url ?? meta.picture ?? null,
      });
    });
  }, []);

  const sentToast = useSentToast();
  // O tour rola até os cards de relógio.
  const tourScroll = useTourScroll('profile');
  // Só restaura a rolagem quando a tela remonta por troca de tema.
  const restored = useRef(!isSchemeSwitching() || lastOffset <= 0);
  const viewH = useRef(0);
  const release = useRef<(() => void) | null>(null);
  const finishRestore = () => {
    restored.current = true;
    release.current?.();
    release.current = null;
  };
  useEffect(() => {
    if (restored.current) return;
    release.current = holdSchemeFade();
    const t = setTimeout(finishRestore, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <KeyboardAvoidingView style={[styles.container, { paddingTop: insets.top }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        {...tourScroll}
        onScroll={(e) => {
          tourScroll.onScroll(e);
          // Enquanto volta à posição depois da troca de tema, o iOS limita a rolagem: não grava esse valor.
          if (restored.current) lastOffset = e.nativeEvent.contentOffset.y;
        }}
        // A troca de tema remonta a tela: volta para onde estava (o card Aparência fica no meio).
        onContentSizeChange={(_w, h) => {
          if (restored.current) return;
          tourScroll.ref.current?.scrollTo({ y: lastOffset, animated: false });
          // Os cards carregam aos poucos: tenta de novo até caber a posição antiga.
          if (h - viewH.current >= lastOffset - 1) finishRestore();
        }}
        onLayout={(e) => {
          viewH.current = e.nativeEvent.layout.height;
        }}
        contentContainerStyle={{ paddingTop: spacing.lg, paddingBottom: spacing.xxxl }}
        keyboardShouldPersistTaps="handled"
      >
      <Text style={styles.title}>Perfil</Text>

      <View style={styles.header}>
        <Avatar name={account?.name ?? account?.email ?? null} url={account?.avatarUrl ?? null} />
        <View style={styles.headerText}>
          <Pressable
            style={({ pressed }) => [styles.nameRow, pressed && { opacity: 0.7 }]}
            onPress={() => setEditingName(true)}
            disabled={!account}
            hitSlop={8}
            accessibilityLabel="Editar nome"
          >
            {account?.name ? (
              <Text style={styles.name} numberOfLines={1}>
                {account.name}
              </Text>
            ) : null}
            <Ionicons name="pencil" size={15} color={colors.textMuted} style={styles.pencil} />
          </Pressable>
          <Text style={styles.email} numberOfLines={1}>{account?.email ?? '—'}</Text>
        </View>
      </View>

      {children}

      <AppearanceCard />
      <TourRow />
      <BugReportRow />

      <Pressable style={({ pressed }) => [styles.signOutButton, pressed && { opacity: 0.7 }]} onPress={signOut} hitSlop={8}>
        <Text style={styles.signOutText}>Sair</Text>
      </Pressable>

      {/* Excluir: botão vermelho de contorno no fim da página, com confirmação (padrão do app). */}
      <DangerButton label="Excluir conta" onPress={confirmDeleteAccount} />

      <Text style={styles.version}>{versionLabel()}</Text>
      </ScrollView>
      {sentToast}
      <NameSheet
        visible={editingName}
        label="NOME"
        value={account?.name ?? ''}
        onClose={() => setEditingName(false)}
        onSave={async (name) => {
          const { error } = await supabase.auth.updateUser({ data: { display_name: name } });
          if (error) {
            Alert.alert('Não foi possível salvar o nome.');
            throw error;
          }
          setAccount((a) => (a ? { ...a, name } : a));
        }}
      />
    </KeyboardAvoidingView>
  );
}

// "Problema enviado" por alguns segundos depois que a tela de reportar fecha.
function useSentToast() {
  const [visible, setVisible] = useState(false);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = onBugReported(() => {
      if (timer) clearTimeout(timer);
      setVisible(true);
      opacity.setValue(0);
      Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
      timer = setTimeout(() => {
        Animated.timing(opacity, { toValue: 0, duration: 150, useNativeDriver: true }).start(() => setVisible(false));
      }, 3000);
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, [opacity]);

  if (!visible) return null;
  return (
    <Animated.View style={[styles.toast, { opacity }]} pointerEvents="none">
      <Text style={styles.toastText}>Problema enviado</Text>
      <Text style={styles.toastCheck}>✓</Text>
    </Animated.View>
  );
}

function confirmDeleteAccount() {
  Alert.alert(
    'Excluir conta?',
    'Suas corridas, treinos e perfil serão apagados e os relógios e apps serão desconectados. Não dá para desfazer.',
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

const styles = themedStyles(() => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.screenHorizontal,
  },
  title: { ...headings.tabTitle, marginBottom: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.xxl },
  headerText: { flex: 1, marginLeft: spacing.lg },
  nameRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%', marginBottom: 2 },
  name: { ...typography.sectionTitle, color: colors.text, flexShrink: 1 },
  pencil: { marginLeft: spacing.sm },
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
  avatarInitials: { fontFamily: 'BebasNeue_400Regular', fontSize: 32, color: colors.primaryText, letterSpacing: 1 },
  signOutButton: { alignSelf: 'center', paddingVertical: spacing.md, marginTop: spacing.sm },
  signOutText: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.text },
  toast: {
    position: 'absolute',
    left: spacing.screenHorizontal,
    right: spacing.screenHorizontal,
    bottom: spacing.lg,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
  },
  toastText: { flex: 1, fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.text },
  toastCheck: { fontSize: 16, color: colors.primaryText },
  version: {
    fontFamily: 'DMMono_400Regular',
    fontSize: 11,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.lg,
  },
}));
