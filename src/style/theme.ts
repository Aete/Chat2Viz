// Carbon Design System v11 — Gray 100 (dark) theme tokens.
// Token names follow Carbon (https://carbondesignsystem.com/elements/color/tokens/).
// Use these via styled-components `theme` instead of hard-coded values.

const color = {
  background: "#161616",
  backgroundHover: "rgba(141, 141, 141, 0.16)",

  layer01: "#262626",
  layer02: "#393939",
  layer03: "#525252",
  layerHover01: "#333333",
  layerHover02: "#474747",

  field01: "#262626",
  fieldHover01: "#333333",

  borderSubtle01: "#393939",
  borderStrong01: "#6f6f6f",
  borderInteractive: "#4589ff",

  textPrimary: "#f4f4f4",
  textSecondary: "#c6c6c6",
  textHelper: "#a8a8a8",
  textPlaceholder: "#6f6f6f",
  textOnColor: "#ffffff",
  textDisabled: "rgba(244, 244, 244, 0.25)",

  iconPrimary: "#f4f4f4",
  iconSecondary: "#c6c6c6",
  iconOnColor: "#ffffff",

  linkPrimary: "#78a9ff",
  interactive: "#4589ff",
  buttonPrimary: "#0f62fe",
  buttonPrimaryHover: "#0050e6",
  buttonPrimaryActive: "#002d9c",
  buttonDisabled: "#525252",

  focus: "#ffffff",

  supportError: "#fa4d56",
  supportSuccess: "#42be65",
  supportWarning: "#f1c21b",
  supportInfo: "#4589ff",
} as const;

// Carbon spacing scale: spacing-01 … spacing-10
const spacing = {
  s01: "2px",
  s02: "4px",
  s03: "8px",
  s04: "12px",
  s05: "16px",
  s06: "24px",
  s07: "32px",
  s08: "40px",
  s09: "48px",
  s10: "64px",
} as const;

const fontFamily = {
  // Latin glyphs from IBM Plex Sans (Carbon); Hangul has no Plex glyphs,
  // so the browser falls back per-character to Noto Sans KR.
  sans: `"IBM Plex Sans", "Noto Sans KR", system-ui, -apple-system, sans-serif`,
  mono: `"IBM Plex Mono", ui-monospace, Menlo, monospace`,
} as const;

// Carbon type tokens (productive set + one expressive display for Landing).
const typeStyle = (
  size: number,
  lineHeight: number,
  weight: 300 | 400 | 600,
  letterSpacing = 0
) => `
  font-size: ${size}px;
  line-height: ${lineHeight}px;
  font-weight: ${weight};
  letter-spacing: ${letterSpacing}px;
`;

const type = {
  label01: typeStyle(12, 16, 400, 0.32),
  helperText01: typeStyle(12, 16, 400, 0.32),
  bodyCompact01: typeStyle(14, 18, 400, 0.16),
  body01: typeStyle(14, 20, 400, 0.16),
  bodyCompact02: typeStyle(16, 22, 400),
  body02: typeStyle(16, 24, 400),
  headingCompact01: typeStyle(14, 18, 600, 0.16),
  headingCompact02: typeStyle(16, 22, 600),
  heading03: typeStyle(20, 28, 400),
  heading04: typeStyle(28, 36, 400),
  heading05: typeStyle(32, 40, 400),
  display04: typeStyle(96, 104, 300, -0.64),
} as const;

const motion = {
  durationFast01: "70ms",
  durationFast02: "110ms",
  durationModerate01: "150ms",
  durationModerate02: "240ms",
  easeStandardProductive: "cubic-bezier(0.2, 0, 0.38, 0.9)",
  easeEntranceProductive: "cubic-bezier(0, 0, 0.38, 0.9)",
} as const;

const layout = {
  chatWidth: "400px",
  controlHeightMd: "40px",
  controlHeightLg: "48px",
  breakpointMd: "1056px",
} as const;

export const theme = { color, spacing, fontFamily, type, motion, layout };
export type AppTheme = typeof theme;
