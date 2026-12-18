import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, Text, TextInput } from 'react-native';
import { Spinner } from './Spinner';
import { colors, spacing, labelTag } from '../theme';
import { primaryButtonStyle, primaryButtonText } from './PrimaryButton';
import { themedStyles } from '../theme/themedStyles';
import { BottomSheet } from './BottomSheet';

const NAME_MAX = 40;

// Folha com um campo de nome e Salvar (nome no Perfil, apelido do aluno).
// allowEmpty: salvar vazio vale (o apelido vazio volta ao nome da conta, mostrado no placeholder).
export function NameSheet({
  visible,
  label,
  value,
  placeholder,
  allowEmpty,
  onClose,
  onSave,
}: {
  visible: boolean;
  label: string;
  value: string;
  placeholder?: string;
  allowEmpty?: boolean;
  onClose: () => void;
  /** Lança erro se não conseguiu salvar; a folha fica aberta. */
  onSave: (name: string) => Promise<void>;
}) {
  const [text, setText] = useState(value);
  const [busy, setBusy] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const input = useRef<TextInput>(null);

  useEffect(() => {
    if (visible) setText(value);
  }, [visible, value]);

  // autoFocus não abre o teclado no Android enquanto a folha anima: foca depois que ela sobe.
  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => input.current?.focus(), 320);
    return () => clearTimeout(t);
  }, [visible]);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const name = text.trim().replace(/\s+/g, ' ');
  const canSave = (allowEmpty || !!name) && !busy;

  const save = async () => {
    if (!canSave) return;
    setBusy(true);
    try {
      await onSave(name);
      onClose();
    } catch {
      // Quem chama mostra o erro.
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} avoidKeyboard style={keyboard && { paddingBottom: spacing.md }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        ref={input}
        style={styles.input}
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        maxLength={NAME_MAX}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={save}
        selectionColor={colors.primaryText}
      />
      <Pressable
        style={({ pressed }) => [styles.btn, !canSave && { opacity: 0.35 }, pressed && { opacity: 0.7 }]}
        disabled={!canSave}
        onPress={save}
      >
        {busy ? <Spinner onFill color={colors.onPrimary} /> : <Text style={styles.btnText}>Salvar</Text>}
      </Pressable>
    </BottomSheet>
  );
}

const styles = themedStyles(() => ({
  label: {
    fontFamily: 'DMMono_400Regular',
    fontSize: 12,
    letterSpacing: 3,
    color: colors.primaryText,
    marginBottom: spacing.sm,
    ...labelTag,
  },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    fontFamily: 'DMSans_400Regular',
    fontSize: 18,
    color: colors.text,
  },
  btn: { ...primaryButtonStyle, marginTop: spacing.lg },
  btnText: primaryButtonText,
}));
