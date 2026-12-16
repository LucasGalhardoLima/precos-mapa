// Capital Verde — design tokens for the MLP rebuild.
//
// Source of truth, in order (per mobile/CLAUDE.md): docs/poup-mlp-decisoes.md
// "Base visual" section, then the Claude Design artifact
// (https://claude.ai/artifact/2iTFp1CFYKN3kVAtMr6p8C). Every value below was
// either transcribed from the doc or confirmed against the artifact's
// rendered HTML (colors via literal hex/CSS-var matches, sizes/weights via
// inline styles on the actual mockup elements — not invented).
//
// Two things the doc names but doesn't give a hex for aren't included here:
// "vermelho" (error color) and the settings-icon-button's own 14px radius —
// neither is used by any Etapa 2 component, so no value was guessed for them.
//
// Known, deliberate divergence from the artifact's rendered pixels: the
// amber banner in the artifact renders text as #7A4A00, but the doc states
// #9A5B00 and doc wins on conflict per mobile/CLAUDE.md's source hierarchy —
// confirmed with the user 2026-09-17.

export const colors = {
  brand: '#12A08C',
  brandInk: '#0E7F6F', // green-text and filled-button background (contrast pick)
  brandTint: '#E4F3EF', // badge/seal background
  background: '#F2F5F4',
  ink: '#16201D',
  secondary: '#5B6965',
  absence: '#A3AEAA', // gray for missing/unavailable, never red or amber
  border: '#DCE3E0',
  borderDashed: '#C5CEC9', // dashed empty-state card border only, verified on the artifact
  amberText: '#9A5B00',
  amberBackground: '#FBF1DC',
  // Dark-surface accent (mobile/CLAUDE.md "Superfície escura só no scanner",
  // exception: the transient 5 s undo bar in Ajustes, which the artifact
  // draws dark and uses this color for "desfazer"). In the scanner it is the
  // laser-line color, given explicitly (spec 2026-09-23). The dark surface
  // itself isn't a new token: app/scan.tsx reuses `ink` as its background,
  // since the doc/artifact name no separate hex for it.
  laser: '#7FD9C8',
  skeleton: '#E3E9E6', // barras do esqueleto de carregamento
  red: '#B4231B', // só erro/bloqueio
  redBg: '#FBE5E3',
  backdrop: 'rgba(22,32,29,0.4)', // ink a 40%: fundo escurecido das folhas
} as const;

// Superfície escura do scanner (prancha 1c/9a). `laser` fica em colors.
export const dark = { bg: '#1C2422', text: '#C9D2CE' } as const;

// Dourado da moeda: só peças de marca (ícone, splash, loja), nunca dentro das telas.
export const brandCoin = { face: '#F0B020', outline: '#B4730A', highlight: '#F3CF4A', dollar: '#FFFFFF' } as const;

// RN ignores `fontWeight` on a custom-loaded font family (the weight is
// baked into the family name instead) — each Manrope weight is its own
// fontFamily, registered by useFonts() in app/_layout.tsx.
export const fontFamily = {
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extrabold: 'Manrope_800ExtraBold',
} as const;

// Apply to any Text showing a number (prices, counts, distances) so digits
// keep a fixed width and don't jiggle at line breaks.
// Not `as const`: RN's TextStyle.fontVariant wants a mutable FontVariant[],
// and `as const` would make this a readonly tuple TS then rejects on spread.
export const tabularNums: { fontVariant: ('tabular-nums' | 'lining-nums' | 'oldstyle-nums' | 'proportional-nums')[] } = {
  fontVariant: ['tabular-nums'],
};

export const typography = {
  title: { fontFamily: fontFamily.bold, fontSize: 26 },
  phrase: { fontFamily: fontFamily.semibold, fontSize: 20 },
  price: { fontFamily: fontFamily.extrabold, fontSize: 22 },
  body: { fontFamily: fontFamily.medium, fontSize: 16 },
  support: { fontFamily: fontFamily.medium, fontSize: 14 },
  label: {
    fontFamily: fontFamily.bold,
    fontSize: 13,
    letterSpacing: 1.04, // 0.08em @ 13px, verified on "ONDE"/"ITENS" block labels
    textTransform: 'uppercase' as const,
  },
  provenance: { fontFamily: fontFamily.medium, fontSize: 13 },
  // Not one of the doc's named scale steps, but verified directly on the
  // artifact's "ver todos os mercados ›" link text — its own distinct size.
  link: { fontFamily: fontFamily.semibold, fontSize: 15 },
  // Onboarding (artifact 7a–7c) sizes that the doc's scale above doesn't list.
  // Line heights are the artifact's ratios (1.1 / 1.45 / 1.4) in whole px.
  headline: { fontFamily: fontFamily.extrabold, fontSize: 30, lineHeight: 33, letterSpacing: -0.6 },
  headlineSm: { fontFamily: fontFamily.extrabold, fontSize: 28, lineHeight: 31, letterSpacing: -0.56 },
  lead: { fontFamily: fontFamily.medium, fontSize: 16, lineHeight: 23 },
  leadSm: { fontFamily: fontFamily.medium, fontSize: 15, lineHeight: 22 },
  note: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 18 },
  wordmark: { fontFamily: fontFamily.extrabold, fontSize: 24, letterSpacing: -0.48 },
} as const;

export const radii = {
  md: 16, // buttons, cards, inputs, the amber banner, the dashed empty-card
  lg: 20, // larger sheet/modal-level containers (not used before Etapa 3+)
} as const;

export const targets = {
  touch: 44, // minimum tappable area (chips, leading ✕, list-row icons)
  button: 52, // filled-button and search-field height
} as const;

export const borderWidth = 1.5; // every card/button/input border in the system

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 14,
  xl: 16,
} as const;
