import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import * as AppleAuthentication from 'expo-apple-authentication';
import { supabase } from '../supabase';

WebBrowser.maybeCompleteAuthSession();

const REDIRECT_URL = 'com.erichamers.gryt://auth/callback';

export async function signInWithGoogle() {
  console.log('iniciando google sign in');
  
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: REDIRECT_URL,
      skipBrowserRedirect: true,
    },
  });

  console.log('oauth result:', JSON.stringify({ url: data?.url, error }));

  if (error || !data?.url) throw error;

  const result = await WebBrowser.openAuthSessionAsync(data.url, REDIRECT_URL);
  
  console.log('browser result:', JSON.stringify(result));

  if (result.type === 'success') {
  const url = result.url;
  
  // tokens no hash (implicit flow)
  if (url.includes('access_token')) {
    const params = new URLSearchParams(url.split('#')[1]);
    const access_token = params.get('access_token');
    const refresh_token = params.get('refresh_token');
    if (access_token && refresh_token) {
      await supabase.auth.setSession({ access_token, refresh_token });
    }
  } else {
    // code flow
    const code = new URL(url).searchParams.get('code');
    if (code) {
      await supabase.auth.exchangeCodeForSession(code);
    }
  }
}

  return result;
}

// Sign in with Apple nativo (só iPhone). A Apple só manda o nome no primeiro login: guardamos no perfil.
export async function signInWithApple() {
  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
  });
  if (!credential.identityToken) throw new Error('Apple sem identityToken');
  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'apple',
    token: credential.identityToken,
  });
  if (error) throw error;
  const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ');
  if (name) await supabase.auth.updateUser({ data: { full_name: name } });
}

export function isAppleCanceled(e: unknown): boolean {
  return (e as { code?: string })?.code === 'ERR_REQUEST_CANCELED';
}

// Exclui a conta: revoga a Garmin e a Polar e apaga os arquivos delas, depois apaga o usuário (cascade no banco)
// e limpa os dados locais.
export async function deleteAccount() {
  const { error: garminError } = await supabase.functions.invoke('garmin-disconnect', {
    body: { delete_data: true },
  });
  if (garminError) console.warn('garmin-disconnect', garminError);
  const { error: polarError } = await supabase.functions.invoke('polar-disconnect', {
    body: { delete_data: true },
  });
  if (polarError) console.warn('polar-disconnect', polarError);
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  await supabase.auth.signOut({ scope: 'local' });
  await AsyncStorage.clear();
}

export async function signOut() {
  await supabase.auth.signOut();
  const keys = await AsyncStorage.getAllKeys();
  const supabaseKeys = keys.filter(k => k.includes('supabase'));
  await AsyncStorage.multiRemove(supabaseKeys);
}

export async function getSession() {
  const { data } = await supabase.auth.getSession();
  return data.session;
}