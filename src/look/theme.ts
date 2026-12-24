import type { CSSProperties } from 'react'

/** Any CSS colour works, including `var(--my-color)` and `light-dark(a, b)`. */
export interface ThemeTokens {
  /** Page background. */
  ground: string
  /** Background of things that sit above the page. */
  raised: string
  /** Borders and dividers. */
  line: string
  ink: string
  /** Secondary text. */
  quiet: string
  /** Disabled text and faint marks. */
  faint: string
  /** What is chosen, lit or pressed. */
  accent: string
  /** Failure. Never decoration. */
  hot: string
  /** Working, but not well. */
  strain: string
  /** Added, or better than before. */
  good: string
  /** What works, what runs and what is finished. The same as `accent` until you set them. */
  live: string
  busy: string
  done: string
  /** Code. */
  keyword: string
  string: string
  function: string
  number: string
  type: string
  comment: string
}

/** Every one has a light and a dark side. The palettes live in `scripts/themes.mjs`. */
export const themeNames = [
  'ink',
  'petrol',
  'iris',
  'catppuccin',
  'tokyo-night',
  'rose-pine',
  'gruvbox',
  'dracula',
  'nord',
  'everforest',
  'kanagawa',
] as const

export type ThemeName = (typeof themeNames)[number]

/** `system` follows the visitor's setting, also when it changes. */
export type Mode = 'light' | 'dark' | 'system'

/** A built-in name, or one that your own CSS defines. */
export type Theme = ThemeName | (string & {})

export function colorStyle(colors: Partial<ThemeTokens>): CSSProperties {
  return Object.fromEntries(
    Object.entries(colors).map(([token, color]) => [`--dw-${token}`, color]),
  ) as CSSProperties
}
