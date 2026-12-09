import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../../../core/theme';
import { todayKey } from '../domain/calendar';
import { importWorkoutsFromText, setDrafts } from '../data/workoutImport';
import type { EnduranceStackParamList } from '../navigation/types';

type Nav = NativeStackNavigationProp<EnduranceStackParamList, 'Import'>;

// Importar treinos: cola o texto (WhatsApp, planilha, mensagem do treinador) e a IA monta os treinos.
export default function ImportScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const [text, setText] = useState('');
  const [reading, setReading] = useState(false);

  async function paste() {
    const s = await Clipboard.getStringAsync();
    if (s) setText(s);
  }

  async function read() {
    if (!text.trim() || reading) return;
    Keyboard.dismiss();
    setReading(true);
    try {
      const list = await importWorkoutsFromText(text, todayKey());
      if (!list.length) {
        Alert.alert('Nenhum treino de corrida encontrado.');
        return;
      }
      setDrafts(list);
      // Um treino sem dia abre direto no editor, pronto para salvar na biblioteca.
      if (list.length === 1 && !list[0].day) navigation.replace('WorkoutBuilder', { draft: list[0].key });
      else navigation.replace('ImportReview', { keys: list.map((w) => w.key) });
    } catch (e) {
      console.warn('importWorkoutsFromText falhou', e);
      Alert.alert(e instanceof Error && e.message ? e.message : 'Não foi possível ler o treino.');
    } finally {
      setReading(false);
    }
  }

  const canRead = !!text.trim() && !reading;

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.back}>
        <Text style={styles.backText}>‹</Text>
      </Pressable>
      <Text style={styles.title}>IMPORTAR</Text>

      <TextInput
        style={styles.input}
        value={text}
        onChangeText={setText}
        multiline
        textAlignVertical="top"
        placeholder="Cole aqui o treino"
        placeholderTextColor={colors.textSubtle}
        selectionColor={colors.primary}
        editable={!reading}
      />

      <View style={styles.sources}>
        <Pressable onPress={paste} style={({ pressed }) => [styles.source, pressed && { opacity: 0.6 }]}>
          <Ionicons name="clipboard-outline" size={22} color={colors.text} />
          <Text style={styles.sourceText}>Colar</Text>
        </Pressable>
      </View>

      <Pressable
        onPress={read}
        disabled={!canRead}
        style={[styles.cta, { marginBottom: insets.bottom + spacing.md }, !canRead && { opacity: 0.35 }]}
      >
        {reading ? <ActivityIndicator color={colors.background} /> : <Text style={styles.ctaText}>Ler treinos</Text>}
      </Pressable>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  back: { paddingTop: spacing.md, alignSelf: 'flex-start' },
  backText: { color: colors.textMuted, fontSize: 30, lineHeight: 34 },
  title: { fontFamily: 'BebasNeue_400Regular', fontSize: 44, letterSpacing: 1, color: colors.text, marginTop: spacing.xs },
  input: {
    flex: 1,
    marginTop: spacing.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: 16,
    padding: spacing.lg,
    paddingTop: spacing.lg,
    color: colors.text,
    fontFamily: 'DMSans_300Light',
    fontSize: 16,
    lineHeight: 23,
  },
  sources: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  source: {
    flex: 1,
    height: 72,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  sourceText: { fontFamily: 'DMSans_400Regular', fontSize: 13, color: colors.text },
  cta: {
    marginTop: spacing.lg,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: { fontFamily: 'DMSans_400Regular', fontSize: 18, color: colors.background },
});
