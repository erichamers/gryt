import { useEffect, useState } from 'react';
import { track } from '../../../core/analytics';
import { Alert, Pressable, Share, Text, View } from 'react-native';
import { Spinner } from '../../../core/components/Spinner';
import { colors, spacing, labelTag } from '../../../core/theme';
import { fetchInviteLink } from '../../../core/coach';
import { primaryButtonStyle, primaryButtonText } from '../../../core/components/PrimaryButton';
import { themedStyles } from '../../../core/theme/themedStyles';
import { BottomSheet } from '../../../core/components/BottomSheet';

// Folha do + da aba Alunos: o link de convite e o botão para mandar (WhatsApp etc. pelo menu do celular).
export default function InviteSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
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
    <BottomSheet visible={visible} onClose={onClose}>
      <Text style={styles.label}>CONVIDAR ALUNO</Text>
      <View style={styles.link}>
        {link ? (
          <Text style={styles.linkText} selectable>
            {link.replace('https://', '')}
          </Text>
        ) : (
          <Spinner color={colors.primaryText} />
        )}
      </View>
      <Pressable
        style={({ pressed }) => [primaryButtonStyle, !link && { opacity: 0.35 }, pressed && { opacity: 0.7 }]}
        disabled={!link}
        onPress={() => {
          if (!link) return;
          track('invite_share');
          Share.share({ message: link }).catch(() => {});
        }}
      >
        <Text style={primaryButtonText}>Compartilhar link</Text>
      </Pressable>
    </BottomSheet>
  );
}

const styles = themedStyles(() => ({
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
