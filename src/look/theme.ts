import type { CSSProperties } from 'react'

/** Any CSS colour works, including `var(--my-color)`. */
export interface ThemeTokens {
  /** Page background. */
  ground: string
  /** Background of things that sit above the page. */
  raised: string
  ink: string
  /** Secondary text. */
  quiet: string
  /** Disabled text and faint marks. */
  faint: string
  /** Borders and dividers. */
  line: string
  /** Failure. Never decoration. */
  hot: string
  /** Working, but not well. */
  strain: string
}

export type ThemeName = 'night' | 'paper' | 'petrol'

/** A built-in name, a name your own CSS defines, or colours that override the default. */
export type Theme = ThemeName | (string & {}) | Partial<ThemeTokens>

export function themeStyle(theme: Theme): CSSProperties {
  if (typeof theme === 'string') return {}
  return Object.fromEntries(
    Object.entries(theme).map(([token, color]) => [`--ww-${token}`, color]),
  ) as CSSProperties
}
