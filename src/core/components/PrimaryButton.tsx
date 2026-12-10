import { colors } from '../theme';

// Botão verde largo do app (Iniciar, Agendar, Enviar, Salvar, Concluir). Mesmo tamanho, canto e fonte
// em todo módulo: espalhe estes estilos no Pressable e some só margens.
export const PRIMARY_BUTTON_HEIGHT = 52;

export const primaryButtonStyle = {
  height: PRIMARY_BUTTON_HEIGHT,
  borderRadius: 14,
  backgroundColor: colors.primary,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
};

export const primaryButtonText = { fontFamily: 'DMSans_500Medium', fontSize: 17, color: colors.background };
