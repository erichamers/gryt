import { useEffect, useState } from 'react';
import { AppState, Linking, Platform, Pressable, Text } from 'react-native';
import { supabase } from '../supabase';
import { colors, spacing } from '../theme';
import { themedStyles } from '../theme/themedStyles';

// Versão mais nova de cada loja fica em public.app_versions (platform, latest).
// Atualizar a linha quando a versão for liberada na loja.
const STORE_URL = Platform.select({
  ios: 'itms-apps://apps.apple.com/app/id6773316020',
  android: 'market://details?id=com.erichamers.gryt',
});
const STORE_WEB = Platform.select({
  ios: 'https://apps.apple.com/br/app/id6773316020',
  android: 'https://play.google.com/store/apps/details?id=com.erichamers.gryt',
});

function installedVersion(): string | null {
  try {
    return require('expo-application').nativeApplicationVersion ?? null;
  } catch {
    return null;
  }
}

function isNewer(latest: string, current: string): boolean {
  const a = latest.split('.').map(Number);
  const b = current.split('.').map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x !== y) return x > y;
  }
  return false;
}

async function checkUpdate(): Promise<boolean> {
  const current = installedVersion();
  if (!current || (Platform.OS !== 'ios' && Platform.OS !== 'android')) return false;
  const { data } = await supabase.from('app_versions').select('latest').eq('platform', Platform.OS).maybeSingle();
  return !!data?.latest && isNewer(data.latest, current);
}

// Aviso no topo da Home quando a loja tem versão mais nova que a instalada.
export default function UpdateBanner() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const run = () => checkUpdate().then(setShow).catch(() => {});
    run();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && run());
    return () => sub.remove();
  }, []);

  if (!show) return null;

  const open = () => {
    if (!STORE_URL || !STORE_WEB) return;
    Linking.openURL(STORE_URL).catch(() => Linking.openURL(STORE_WEB).catch(() => {}));
  };

  return (
    <Pressable onPress={open} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
      <Text style={styles.text}>Nova versão disponível</Text>
      <Text style={styles.action}>Atualizar</Text>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  text: { flex: 1, fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.text },
  action: { fontFamily: 'DMSans_500Medium', fontSize: 15, color: colors.primaryText },
}));
