import { useEffect, useState } from 'react';
import {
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
import { Spinner } from '../../../core/components/Spinner';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { colors, headings, spacing } from '../../../core/theme';
import { todayKey } from '../domain/calendar';
import { track } from '../../../core/analytics';
import { importWorkouts, setDoneDraft, setDrafts, type ImportInput, type SharedImport } from '../data/workoutImport';
import { setStrengthDrafts } from '../../../core/importedStrength';
import { useModuleSlots } from '../../../core/moduleSlots';
import type { EnduranceStackParamList } from '../navigation/types';
import { BackButton } from '../../../core/components/BackButton';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import { themedStyles } from '../../../core/theme/themedStyles';

type Nav = NativeStackNavigationProp<EnduranceStackParamList, 'Import'>;

const IMAGE_OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], base64: true, quality: 0.6 };

/** O que está sendo lido: a imagem aparece no lugar do texto; o PDF, pelo nome. */
type Preview = { kind: 'image'; uri: string } | { kind: 'pdf'; name: string } | null;

// Importar treinos: cola o texto, fotografa, escolhe uma foto/print ou um PDF, e a IA monta os treinos.
export default function ImportScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const params = useRoute<RouteProp<EnduranceStackParamList, 'Import'>>().params;
  const shared = params?.shared;
  // Treinador importando para um aluno: a revisão agenda no calendário dele.
  const student = params?.student;
  const { importer } = useModuleSlots();
  const [text, setText] = useState('');
  const [reading, setReading] = useState(false);
  const [preview, setPreview] = useState<Preview>(null);

  useEffect(() => {
    track('import_open', { shared: shared?.kind ?? null, student: !!student });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function paste() {
    const s = await Clipboard.getStringAsync();
    track('import_source', { source: 'paste', empty: !s });
    if (s) {
      setPreview(null);
      setText(s);
    }
  }

  async function read(input: ImportInput) {
    if (reading) return;
    Keyboard.dismiss();
    setReading(true);
    track('import_sent', { kind: input.kind });
    try {
      const { runs, strength, keys, done } = await importWorkouts(input, todayKey(), !!importer);
      track('import_result', {
        kind: input.kind,
        result: done.length ? 'done_run' : !keys.length ? 'nothing' : 'workouts',
        runs: runs.length,
        strength: strength.length,
      });
      // Print de corrida já feita: abre a prévia para conferir e salvar a corrida (só na própria conta).
      if (done.length && !student) {
        setDoneDraft(done[0]);
        navigation.replace('ImportRun');
        return;
      }
      if (!keys.length || (student && !runs.length && !strength.length)) {
        Alert.alert('Nenhum treino encontrado.');
        setPreview(null);
        return;
      }
      setDrafts(runs);
      setStrengthDrafts(strength);
      // Um treino de corrida sem dia abre direto no editor, pronto para salvar na biblioteca.
      // Para o aluno vai sempre para a revisão, que pede o dia.
      if (student) (navigation as any).replace('StudentImportReview', { keys, student }); // eslint-disable-line @typescript-eslint/no-explicit-any
      else if (keys.length === 1 && runs.length === 1 && !runs[0].day)
        navigation.replace('WorkoutBuilder', { draft: runs[0].key });
      else navigation.replace('ImportReview', { keys });
    } catch (e) {
      console.warn('importWorkouts falhou', e);
      track('import_result', { kind: input.kind, result: 'error' });
      Alert.alert(e instanceof Error && e.message ? e.message : 'Não foi possível ler o treino.');
      setPreview(null);
    } finally {
      setReading(false);
    }
  }

  async function readImage(result: ImagePicker.ImagePickerResult) {
    const asset = result.canceled ? null : result.assets[0];
    if (!asset?.base64) {
      track('import_pick_cancel', { kind: 'image' });
      return;
    }
    setPreview({ kind: 'image', uri: asset.uri });
    // Print de iPhone vem em PNG; a função também confere o tipo pelo conteúdo.
    await read({ kind: 'image', data: asset.base64, mediaType: asset.mimeType ?? 'image/jpeg', uri: asset.uri });
  }

  async function camera() {
    track('import_source', { source: 'camera' });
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
    track('import_source', { source: 'photo' });
    try {
      await readImage(await ImagePicker.launchImageLibraryAsync(IMAGE_OPTIONS));
    } catch (e) {
      console.warn('launchImageLibraryAsync falhou', e);
      Alert.alert('Não foi possível abrir as fotos.');
    }
  }

  async function pdf() {
    track('import_source', { source: 'pdf' });
    const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) track('import_pick_cancel', { kind: 'pdf' });
    if (asset) await readPdf(asset.uri, asset.name, asset.size ?? null);
  }

  async function readPdf(uri: string, name: string, size: number | null) {
    if ((size ?? 0) > 5 * 1024 * 1024) {
      Alert.alert('PDF grande demais.');
      return;
    }
    setPreview({ kind: 'pdf', name });
    try {
      const data = await new File(uri).base64();
      await read({ kind: 'pdf', data });
    } catch (e) {
      console.warn('ler PDF falhou', e);
      Alert.alert('Não foi possível abrir o PDF.');
      setPreview(null);
    }
  }

  // Foto compartilhada de outro app: pode vir em HEIC e grande; vira JPEG de até 1568 px (o que a IA usa).
  async function readSharedImage(uri: string) {
    setPreview({ kind: 'image', uri });
    let image: { base64: string; uri: string };
    try {
      // Import tardio: o módulo nativo só existe a partir do build que trouxe o Compartilhar.
      const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
      const ctx = ImageManipulator.manipulate(uri);
      let ref = await ctx.renderAsync();
      if (Math.max(ref.width, ref.height) > 1568) {
        ctx.resize(ref.width >= ref.height ? { width: 1568 } : { height: 1568 });
        ref = await ctx.renderAsync();
      }
      const saved = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
      if (!saved.base64) throw new Error('sem base64');
      image = { base64: saved.base64, uri: saved.uri };
    } catch (e) {
      console.warn('abrir imagem compartilhada falhou', e);
      Alert.alert('Não foi possível abrir a imagem.');
      setPreview(null);
      return;
    }
    setPreview({ kind: 'image', uri: image.uri });
    await read({ kind: 'image', data: image.base64, mediaType: 'image/jpeg', uri: image.uri });
  }

  async function readShared(s: SharedImport) {
    if (s.kind === 'text') {
      setPreview(null);
      setText(s.text);
      await read({ kind: 'text', text: s.text });
    } else if (s.kind === 'image') await readSharedImage(s.uri);
    else await readPdf(s.uri, s.name, s.size);
  }

  // Conteúdo vindo do Compartilhar de outro app: já começa a ler.
  useEffect(() => {
    if (shared) readShared(shared);
  }, [shared?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const canRead = !!text.trim() && !reading && !preview;

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <BackButton onPress={() => navigation.goBack()} />
      {student ? <Text style={styles.forLine}>PARA {student.name.toUpperCase()}</Text> : null}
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
          selectionColor={colors.primaryText}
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
        {reading ? <Spinner onFill color={colors.onPrimary} /> : <Text style={styles.ctaText}>Ler treinos</Text>}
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
      style={({ pressed }) => [styles.source, disabled && { opacity: 0.35 }, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name={icon} size={22} color={colors.text} />
      <Text style={styles.sourceText}>{label}</Text>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  forLine: headings.dayLine,
  title: headings.screenTitle,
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
  cta: { ...primaryButtonStyle, marginTop: spacing.lg },
  ctaText: primaryButtonText,
}));
