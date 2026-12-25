import { globSync, readFileSync } from 'node:fs'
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
const added = /var\(--dz-good\) (\d+)%/.exec(readFileSync('src/code-block/code-block.css', 'utf8'))
const code = ['ink', 'quiet', 'keyword', 'string', 'function', 'number', 'type', 'comment']

function colors(theme: string, side: 'light' | 'dark') {
  const block = css.split(`[data-dz-theme="${theme}"]) {`)[1]?.split('}')[0] ?? ''
  const found = [...block.matchAll(/--dz-(\w+): light-dark\((#\w{6}), (#\w{6})\)/g)]
  return new Map(
    found.map(([, key = '', light = '', dark = '']) => [key, side === 'light' ? light : dark]),
  )
}

const sides = themeNames.flatMap((name) => [[name, 'light'] as const, [name, 'dark'] as const])
/** How much of the first colour a `color-mix` in a style sheet takes. */
const share = (file: string, found: RegExp) =>
  Number(found.exec(readFileSync(file, 'utf8'))?.[1]) / 100

describe('themes', () => {
  it.each(sides)('%s %s has every colour, and its text can be read', (name, side) => {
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
  })

  it.each(sides)('%s %s can be read on its fills and in a terminal', (name, side) => {
    const palette = colors(name, side)
    const color = (key: string) => palette.get(key) ?? ''
    // What is chosen or highlighted writes in the page's own colour.
    for (const fill of ['accent', 'hot', 'strain']) {
      expect(contrast(color('ground'), color(fill)), `ground on ${fill}`).toBeGreaterThanOrEqual(
        4.5,
      )
    }
    // The terminal mixes in oklab. Between two colours that pass, every mix passes.
    for (const end of ['ink', 'quiet']) {
      expect(contrast(color(end), color('raised')), end).toBeGreaterThanOrEqual(4.5)
    }
  })

  it.each(sides)('%s %s shows its focus and the edge of an empty box', (name, side) => {
    const palette = colors(name, side)
    const color = (key: string) => palette.get(key) ?? ''
    const quiet = share(
      'src/one-time-code/one-time-code.css',
      /solid color-mix\(in srgb, var\(--dz-quiet\) (\d+)%/,
    )
    const edge = mix(color('quiet'), color('ground'), quiet)
    for (const behind of ['ground', 'raised']) {
      expect(contrast(color('accent'), color(behind)), `focus on ${behind}`).toBeGreaterThanOrEqual(
        3,
      )
      expect(contrast(edge, color(behind)), `edge on ${behind}`).toBeGreaterThanOrEqual(3)
    }
  })

  it('writes no placeholder in the colour of what is disabled', () => {
    const faint = globSync('src/*/*.css').filter((file) =>
      /::placeholder[^{}]*\{[^}]*--dz-faint/.test(readFileSync(file, 'utf8')),
    )
    expect(faint).toEqual([])
  })

  it('draws in the colours of the system when the system forces them', () => {
    const forced = readFileSync('src/look/tokens.css', 'utf8').split('(forced-colors: active)')[1]
    const painted = readFileSync('src/engine/palette.ts', 'utf8')
      .split('const VARIABLES')[1]
      ?.split('}')[0]
    const names = [...(painted ?? '').matchAll(/'(--dz-\w+)'/g)].map((found) => found[1])
    expect(names.length).toBeGreaterThan(5)
    for (const name of names) expect(forced, name).toContain(`${name}: `)
  })
})
