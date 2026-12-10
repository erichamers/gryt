import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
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
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../../../core/theme';
import { todayKey } from '../domain/calendar';
import { importWorkouts, setDrafts, type ImportInput } from '../data/workoutImport';
import { setStrengthDrafts } from '../../../core/importedStrength';
import { useModuleSlots } from '../../../core/moduleSlots';
import type { EnduranceStackParamList } from '../navigation/types';
import { BackButton } from '../../../core/components/BackButton';

type Nav = NativeStackNavigationProp<EnduranceStackParamList, 'Import'>;

const IMAGE_OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], base64: true, quality: 0.6 };

/** O que está sendo lido: a imagem aparece no lugar do texto; o PDF, pelo nome. */
type Preview = { kind: 'image'; uri: string } | { kind: 'pdf'; name: string } | null;

// Importar treinos: cola o texto, fotografa, escolhe uma foto/print ou um PDF, e a IA monta os treinos.
export default function ImportScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { importer } = useModuleSlots();
  const [text, setText] = useState('');
  const [reading, setReading] = useState(false);
  const [preview, setPreview] = useState<Preview>(null);

  async function paste() {
    const s = await Clipboard.getStringAsync();
    if (s) {
      setPreview(null);
      setText(s);
    }
  }

  async function read(input: ImportInput) {
    if (reading) return;
    Keyboard.dismiss();
    setReading(true);
    try {
      const { runs, strength, keys } = await importWorkouts(input, todayKey(), !!importer);
      if (!keys.length) {
        Alert.alert('Nenhum treino encontrado.');
        setPreview(null);
        return;
      }
      setDrafts(runs);
      setStrengthDrafts(strength);
      // Um treino de corrida sem dia abre direto no editor, pronto para salvar na biblioteca.
      if (keys.length === 1 && runs.length === 1 && !runs[0].day)
        navigation.replace('WorkoutBuilder', { draft: runs[0].key });
      else navigation.replace('ImportReview', { keys });
    } catch (e) {
      console.warn('importWorkouts falhou', e);
      Alert.alert(e instanceof Error && e.message ? e.message : 'Não foi possível ler o treino.');
      setPreview(null);
    } finally {
      setReading(false);
    }
  }

  async function readImage(result: ImagePicker.ImagePickerResult) {
    const asset = result.canceled ? null : result.assets[0];
    if (!asset?.base64) return;
    setPreview({ kind: 'image', uri: asset.uri });
    // Print de iPhone vem em PNG; a função também confere o tipo pelo conteúdo.
    await read({ kind: 'image', data: asset.base64, mediaType: asset.mimeType ?? 'image/jpeg', uri: asset.uri });
  }

  async function camera() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Sem acesso à câmera', undefined, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Ajustes', onPress: () => Linking.openSettings() },
      ]);
      return;
    }
    try {
      await readImage(await ImagePicker.launchCameraAsync(IMAGE_OPTIONS));
    } catch (e) {
      console.warn('launchCameraAsync falhou', e);
      Alert.alert('Não foi possível abrir a câmera.');
    }
  }

  async function photo() {
    try {
      await readImage(await ImagePicker.launchImageLibraryAsync(IMAGE_OPTIONS));
    } catch (e) {
      console.warn('launchImageLibraryAsync falhou', e);
      Alert.alert('Não foi possível abrir as fotos.');
    }
  }

  async function pdf() {
    const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    if ((asset.size ?? 0) > 5 * 1024 * 1024) {
      Alert.alert('PDF grande demais.');
      return;
    }
    setPreview({ kind: 'pdf', name: asset.name });
    try {
      const data = await new File(asset.uri).base64();
      await read({ kind: 'pdf', data });
    } catch (e) {
      console.warn('ler PDF falhou', e);
      Alert.alert('Não foi possível abrir o PDF.');
      setPreview(null);
    }
  }

  const canRead = !!text.trim() && !reading && !preview;

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <BackButton onPress={() => navigation.goBack()} />
      <Text style={styles.title}>IMPORTAR</Text>

      {preview ? (
        <View style={[styles.input, styles.previewBox]}>
          {preview.kind === 'image' ? (
            <Image source={{ uri: preview.uri }} style={StyleSheet.absoluteFill} resizeMode="contain" />
          ) : (
            <View style={styles.pdf}>
              <Ionicons name="document-text-outline" size={44} color={colors.text} />
              <Text style={styles.pdfName} numberOfLines={2}>
                {preview.name}
              </Text>
            </View>
          )}
        </View>
      ) : (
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
      )}

      <View style={styles.sources}>
        <Source icon="clipboard-outline" label="Colar" onPress={paste} disabled={reading} />
        <Source icon="camera-outline" label="Câmera" onPress={camera} disabled={reading} />
        <Source icon="image-outline" label="Foto" onPress={photo} disabled={reading} />
        <Source icon="document-outline" label="PDF" onPress={pdf} disabled={reading} />
      </View>

      <Pressable
        onPress={() => read({ kind: 'text', text })}
        disabled={!canRead}
        style={[styles.cta, { marginBottom: insets.bottom + spacing.md }, !canRead && !reading && { opacity: 0.35 }]}
      >
        {reading ? <ActivityIndicator color={colors.background} /> : <Text style={styles.ctaText}>Ler treinos</Text>}
      </Pressable>
    </KeyboardAvoidingView>
  );
}

function Source({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.source, (pressed || disabled) && { opacity: 0.5 }]}
    >
      <Ionicons name={icon} size={22} color={colors.text} />
      <Text style={styles.sourceText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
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
  previewBox: { overflow: 'hidden', padding: 0, paddingTop: 0 },
  pdf: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  pdfName: { fontFamily: 'DMMono_400Regular', fontSize: 13, color: colors.textMuted, textAlign: 'center' },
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
