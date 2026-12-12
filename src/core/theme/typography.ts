import { colors } from './colors';

export const typography = {
  appTitle: { fontSize: 36, fontWeight: '900' as const, letterSpacing: 2, fontFamily: 'BebasNeue_400Regular' },
  title: { fontSize: 28, fontWeight: '700' as const, letterSpacing: -0.5, fontFamily: 'DMSans_400Regular' },
  sectionTitle: { fontSize: 20, fontWeight: '600' as const, fontFamily: 'DMSans_400Regular' },
  body: { fontSize: 17, fontWeight: '400' as const, fontFamily: 'DMSans_300Light' },
  label: { fontSize: 16, fontWeight: '500' as const, fontFamily: 'DMSans_400Regular' },
  small: { fontSize: 14, fontWeight: '400' as const, fontFamily: 'DMSans_400Regular' },
  tiny: { fontSize: 13, fontWeight: '400' as const, fontFamily: 'DMSans_400Regular' },
  mono: { fontSize: 18, fontWeight: '600' as const, letterSpacing: 0.5, fontFamily: 'DMMono_400Regular' },
};
/** Títulos e linha de data: iguais em todas as telas, de qualquer módulo. */
export const headings = {
  /** Título da aba (Treinos, Calendário, Perfil). */
  tabTitle: { fontFamily: 'BebasNeue_400Regular', fontSize: 44, letterSpacing: 1, get color() { return colors.text; } },
  /** Título de tela empilhada (corrida, treino, importar...). */
  screenTitle: { fontFamily: 'BebasNeue_400Regular', fontSize: 40, letterSpacing: 1, get color() { return colors.text; } },
  /** Linha de data acima do título (formatDayLine). */
  dayLine: { fontFamily: 'DMMono_400Regular', fontSize: 12, letterSpacing: 2, get color() { return colors.textMuted; }, marginBottom: 2 },
  /** Lista vazia ("Nenhum treino salvo."). */
  empty: { fontFamily: 'DMSans_400Regular', fontSize: 14, get color() { return colors.textSubtle; }, marginTop: 8 },
};
