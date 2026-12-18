import type { TextStyle } from 'react-native';

export type Scheme = 'dark' | 'light';

/** Tema escuro (padrão da marca). Também usado nas imagens de compartilhar e no login, que são sempre escuros. */
export const darkColors = {
  background: '#000000',
  surface: '#111111',
  surfaceAlt: '#1a1a1a',
  border: '#333333',
  borderStrong: '#555555',
  text: '#ffffff',
  textMuted: '#aaaaaa',
  textSubtle: '#555555',
  textHint: '#333333',
  /** Verde da marca como preenchimento (botão largo, dia selecionado, chip ativo). Texto em cima: onPrimary. */
  primary: '#3DFF5C',
  /** Texto e ícone sobre o verde. */
  onPrimary: '#000000',
  /** Verde como texto (rótulos, Salvar, status). No claro vira preto: o neon não tem contraste no branco. */
  primaryText: '#3DFF5C',
  /** Barras e linhas de gráfico, faixa de etapa. No claro vira preto. */
  primaryGraphic: '#3DFF5C',
  /** Contorno de estado ativo. */
  primaryBorder: '#3DFF5C',
  /** Segunda série de gráfico (força nas barras da semana, abaixo da corrida). */
  secondaryGraphic: '#1E8A30',
  primaryDim: '#0a1f0a',
  /** Destaque secundário: só para recordes e melhores marcas (ex.: km mais rápido). Preenchimento. */
  highlight: '#FE8B29',
  /** Recorde como texto. */
  highlightText: '#FE8B29',
  danger: '#ef4444',
  dangerDim: '#1a0a0a',
  dangerBorder: '#7f1d1d',
  /** Fundo escuro atrás de folha de baixo. */
  overlay: 'rgba(0,0,0,0.6)',
};

export type Colors = typeof darkColors;

/** Tema claro (proposta aprovada em 10/12/2026, v4): neon só como preenchimento, gráficos em preto. */
export const lightColors: Colors = {
  background: '#FFFFFF',
  surface: '#F2F2F2',
  surfaceAlt: '#E4E4E4',
  border: '#DADADA',
  borderStrong: '#8A8A8A',
  text: '#000000',
  textMuted: '#555555',
  textSubtle: '#6B6B6B',
  textHint: '#BDBDBD',
  primary: '#3DFF5C',
  onPrimary: '#000000',
  primaryText: '#000000',
  primaryGraphic: '#000000',
  primaryBorder: '#000000',
  secondaryGraphic: '#9E9E9E',
  primaryDim: '#E3FBE7',
  highlight: '#FE8B29',
  highlightText: '#B54E00',
  danger: '#C8281C',
  dangerDim: '#FDECEA',
  dangerBorder: '#F0B4AE',
  overlay: 'rgba(0,0,0,0.35)',
};

/**
 * Cores do tema em uso. O tema salvo é aplicado antes de o app carregar (src/core/theme/ThemeBoot.tsx).
 * Trocar de tema muda este objeto no lugar (applyScheme) e os estilos de themedStyles se refazem.
 */
export const colors: Colors = { ...darkColors };

/** Etiqueta dos rótulos de card (CARGA, SEMANA...). No escuro é só texto verde; no claro, etiqueta neon. */
export const labelTag: TextStyle = {};

/** Ação de texto no topo (Salvar). No claro: texto preto com sublinhado neon. */
export const actionText: TextStyle = {};

export let scheme: Scheme = 'dark';
let version = 0;
/** Muda a cada troca de tema; os estilos de themedStyles se refazem quando muda. */
export const themeVersion = () => version;

export function applyScheme(s: Scheme) {
  scheme = s;
  version += 1;
  Object.assign(colors, s === 'light' ? lightColors : darkColors);
  for (const k of Object.keys(labelTag)) delete (labelTag as Record<string, unknown>)[k];
  // Mesmo respiro vertical nos dois temas: trocar de tema não muda a altura de nada.
  Object.assign(labelTag, { paddingTop: 3, paddingBottom: 2 } satisfies TextStyle);
  if (s === 'light') {
    Object.assign(labelTag, {
      color: lightColors.onPrimary,
      backgroundColor: lightColors.primary,
      alignSelf: 'flex-start',
      // A etiqueta avança 6 à esquerda: o texto fica no mesmo lugar do tema escuro.
      paddingHorizontal: 6,
      marginLeft: -6,
      borderRadius: 4,
      overflow: 'hidden',
    } satisfies TextStyle);
  }
  for (const k of Object.keys(actionText)) delete (actionText as Record<string, unknown>)[k];
  if (s === 'light') {
    Object.assign(actionText, { textDecorationLine: 'underline', textDecorationColor: lightColors.primary } satisfies TextStyle);
  }
}

export const isLight = () => scheme === 'light';
