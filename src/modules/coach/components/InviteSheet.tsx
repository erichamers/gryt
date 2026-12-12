import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, labelTag } from '../../../core/theme';
import { fetchInviteLink } from '../../../core/coach';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import { themedStyles } from '../../../core/theme/themedStyles';

// Folha do + da aba Alunos: o link de convite e o botão para mandar (WhatsApp etc. pelo menu do celular).
export default function InviteSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [link, setLink] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || link) return;
    fetchInviteLink()
      .then(setLink)
      .catch((e) => {
        console.warn('fetchInviteLink falhou', e);
        onClose();
        Alert.alert('Não foi possível gerar o convite.');
      });
  }, [visible, link, onClose]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.fill}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.handle} />
          <Text style={styles.label}>CONVIDAR ALUNO</Text>
          <View style={styles.link}>
            {link ? (
              <Text style={styles.linkText} selectable>
                {link.replace('https://', '')}
              </Text>
            ) : (
              <ActivityIndicator color={colors.primaryText} />
            )}
          </View>
          <Pressable
            style={({ pressed }) => [primaryButtonStyle, !link && { opacity: 0.35 }, pressed && { opacity: 0.8 }]}
            disabled={!link}
            onPress={() => link && Share.share({ message: link }).catch(() => {})}
          >
            <Text style={primaryButtonText}>Compartilhar link</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.screenHorizontal,
    paddingTop: spacing.md,
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  label: { fontFamily: 'DMMono_400Regular', fontSize: 12, letterSpacing: 3, color: colors.primaryText, ...labelTag },
  link: {
    height: 52,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.lg,
  },
  linkText: { fontFamily: 'DMMono_400Regular', fontSize: 15, color: colors.text },
}));
