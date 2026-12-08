// Tokens de design da interface (menus, janelas e textos). Os pads e o fader MASTER têm estilo próprio.
// Base: UI/UX Pro Max, estilo "Dark Mode (OLED)" + paleta "Music Creation & Beat Maker":
// fundo preto (palco escuro, economia em tela OLED), roxo do logo como destaque,
// texto com contraste >= 4.5:1 e alvos de toque >= 48 dp.

export const colors = {
  background: '#000000',
  surface: '#111114',       // janelas (modais)
  surfaceRaised: '#1C1C22', // cartões e linhas dentro das janelas
  surfacePressed: '#26262E',
  border: '#2E2E38',
  scrim: 'rgba(0,0,0,0.78)',

  text: '#F5F5F7',
  textSecondary: '#A1A1AA', // 8:1 sobre o preto
  textMuted: '#8A8A94',     // 5.9:1 sobre o preto

  primary: '#8B5CF6',       // roxo do logo
  primaryPressed: '#7C3AED',
  primarySoft: 'rgba(139,92,246,0.16)',
  onPrimary: '#FFFFFF',

  success: '#22C55E',
  successSoft: 'rgba(34,197,94,0.14)',
  warning: '#F59E0B',
  warningSoft: 'rgba(245,158,11,0.14)',
  danger: '#EF4444',
  dangerSoft: 'rgba(239,68,68,0.14)',
  onColor: '#FFFFFF',
  onWarning: '#111114',
};

// Ritmo de 4/8 dp
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };

// Alvo mínimo de toque no Android
export const TOUCH_MIN = 48;

export const type = {
  title: { fontSize: 20, fontWeight: '700', color: colors.text, letterSpacing: 0.2 },
  section: { fontSize: 12, fontWeight: '700', color: colors.textMuted, letterSpacing: 1.2 },
  label: { fontSize: 16, fontWeight: '600', color: colors.text },
  body: { fontSize: 15, color: colors.text, lineHeight: 21 },
  caption: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  mono: { fontFamily: 'monospace' },
};

export const ICON = { sm: 18, md: 22, lg: 26 };
