import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { themeNames } from './theme'

const css = readFileSync('src/look/themes.css', 'utf8')

const luminance = (hex: string) => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5]
    .map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi = 0, lo = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** What CSS makes of `color-mix(in srgb, a share, b)`. */
const mix = (a: string, b: string, share: number) =>
  `#${[1, 3, 5]
    .map((i) => {
      const [x = 0, y = 0] = [a, b].map((hex) => Number.parseInt(hex.slice(i, i + 2), 16))
      return Math.round(x * share + y * (1 - share))
        .toString(16)
        .padStart(2, '0')
    })
    .join('')}`
const added = /var\(--dw-good\) (\d+)%/.exec(readFileSync('src/code-block/code-block.css', 'utf8'))
const code = ['ink', 'quiet', 'keyword', 'string', 'function', 'number', 'type', 'comment']

function colors(theme: string, side: 'light' | 'dark') {
  const block = css.split(`[data-dw-theme="${theme}"]) {`)[1]?.split('}')[0] ?? ''
  const found = [...block.matchAll(/--dw-(\w+): light-dark\((#\w{6}), (#\w{6})\)/g)]
  return new Map(
    found.map(([, key = '', light = '', dark = '']) => [key, side === 'light' ? light : dark]),
  )
}

describe('themes', () => {
  it.each(themeNames.flatMap((name) => [[name, 'light'] as const, [name, 'dark'] as const]))(
    '%s %s has every colour, and its text can be read',
    (name, side) => {
      const palette = colors(name, side)
      expect(palette.size).toBe(16)
      for (const [key, color] of palette) {
        if (['ground', 'raised', 'line', 'faint'].includes(key)) continue
        const surface = (name: string) => palette.get(name) ?? ''
        const under = new Map([
          ['the page', surface('ground')],
          ['what floats', surface('raised')],
        ])
        if (key === 'ink') under.set('what is hovered', surface('line'))
        if (code.includes(key)) {
          under.set(
            'an added line',
            mix(surface('good'), surface('ground'), Number(added?.[1]) / 100),
          )
        }
        for (const [name, behind] of under) {
          expect(contrast(color, behind), `${key} on ${name}`).toBeGreaterThanOrEqual(4.5)
        }
      }
    },
  )
})
