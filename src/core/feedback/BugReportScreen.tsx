import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Spinner } from '../components/Spinner';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { colors, darkColors, headings, spacing } from '../theme';
import { deviceMeta, metaLabel, notifyBugReported, sendBugReport, type BugImage } from './bugReport';
import { BackButton } from '../components/BackButton';
import { primaryButtonStyle, primaryButtonText } from '../components/PrimaryButton';
import { themedStyles } from '../theme/themedStyles';

const MAX_IMAGES = 3;
const IMAGE_OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], base64: true, quality: 0.5 };

// Reportar problema: texto + até 3 prints. Versão do app e aparelho vão junto.
export default function BugReportScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [text, setText] = useState('');
  const [images, setImages] = useState<BugImage[]>([]);
  const [sending, setSending] = useState(false);
  const meta = useMemo(() => metaLabel(deviceMeta()), []);
  const canSend = text.trim().length > 0 && !sending;
  const keyboard = useKeyboardVisible();
  const sent = useRef(false);
  const dirty = text.trim().length > 0 || images.length > 0;

  // Voltar com texto ou print pede confirmação (botão ‹ e gesto de voltar).
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (sent.current || !dirty) return;
        e.preventDefault();
        Alert.alert('Descartar relato?', undefined, [
          { text: 'Continuar', style: 'cancel' },
          { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
        ]);
      }),
    [navigation, dirty],
  );

  async function addImage() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        ...IMAGE_OPTIONS,
        allowsMultipleSelection: true,
        selectionLimit: MAX_IMAGES - images.length,
      });
      if (result.canceled) return;
      const picked = result.assets
        .filter((a) => a.base64)
        .map((a) => ({ uri: a.uri, data: a.base64!, mediaType: a.mimeType ?? 'image/jpeg' }));
      setImages((prev) => [...prev, ...picked].slice(0, MAX_IMAGES));
    } catch (e) {
      console.warn('launchImageLibraryAsync falhou', e);
      Alert.alert('Não foi possível abrir as fotos.');
    }
  }

  async function send() {
    if (!canSend) return;
    setSending(true);
    try {
      await sendBugReport(text.trim(), images);
      sent.current = true;
      notifyBugReported();
      navigation.goBack();
    } catch (e) {
      console.warn('sendBugReport falhou', e);
      Alert.alert('Não foi possível enviar.');
      setSending(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <BackButton onPress={() => navigation.goBack()} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: keyboard ? spacing.sm : spacing.xl }}>
        <Text style={styles.title}>Reportar problema</Text>

        <TextInput
          style={[styles.input, keyboard && styles.inputCompact]}
          value={text}
          onChangeText={setText}
          placeholder="O que aconteceu?"
          placeholderTextColor={colors.textSubtle}
          selectionColor={colors.primaryText}
          multiline
          textAlignVertical="top"
          autoFocus
          maxLength={4000}
        />

        <View style={styles.prints}>
          {images.map((img, i) => (
            <View key={img.uri + i} style={styles.thumb}>
              <Image source={{ uri: img.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              <Pressable
                hitSlop={10}
                style={styles.remove}
                onPress={() => setImages((prev) => prev.filter((_, j) => j !== i))}
              >
                <Text style={styles.removeText}>×</Text>
              </Pressable>
            </View>
          ))}
          {images.length < MAX_IMAGES && (
            <Pressable
              onPress={addImage}
              style={({ pressed }) => [styles.thumb, styles.add, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.addText}>+</Text>
            </Pressable>
          )}
        </View>

        <Text style={styles.meta}>{meta}</Text>
      </ScrollView>

      <Pressable
        onPress={send}
        disabled={!canSend}
        style={({ pressed }) => [
          styles.button,
          !canSend && !sending && styles.buttonOff,
          pressed && { opacity: 0.7 },
          { marginBottom: keyboard ? spacing.md : insets.bottom + spacing.md },
        ]}
      >
        {sending ? (
          <Spinner onFill color={colors.onPrimary} />
        ) : (
          <Text style={[styles.buttonText, !canSend && styles.buttonTextOff]}>Enviar</Text>
        )}
      </Pressable>
    </KeyboardAvoidingView>
  );
}

function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setVisible(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

const THUMB_W = 76;
const THUMB_H = 120;

const styles = themedStyles(() => ({
  container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screenHorizontal },
  title: { ...headings.screenTitle, marginBottom: spacing.lg },
  input: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: spacing.lg,
    paddingTop: spacing.lg,
    minHeight: 200,
    fontFamily: 'DMSans_300Light',
    fontSize: 17,
    lineHeight: 24,
    color: colors.text,
  },
  // Com teclado aberto o campo encolhe para prints, versão e Enviar caberem na tela.
  inputCompact: { minHeight: 0, height: 96 },
  prints: { flexDirection: 'row', gap: 10, marginTop: spacing.md },
  thumb: {
    width: THUMB_W,
    height: THUMB_H,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  add: {
    backgroundColor: 'transparent',
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { fontFamily: 'DMSans_300Light', fontSize: 30, color: colors.textMuted },
  remove: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Sempre sobre o círculo escuro: branco nos dois temas.
  removeText: { color: darkColors.text, fontSize: 15, lineHeight: 17 },
  meta: {
    fontFamily: 'DMMono_400Regular',
    fontSize: 12,
    letterSpacing: 0.5,
    color: colors.textSubtle,
    marginTop: spacing.lg,
  },
  button: primaryButtonStyle,
  buttonOff: { opacity: 0.35 },
  buttonText: primaryButtonText,
  buttonTextOff: {},
}));
